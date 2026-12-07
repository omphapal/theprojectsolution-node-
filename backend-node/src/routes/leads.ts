import { db, tx, type Params } from "../database/pool";
import { has, stringMap } from "../http/body";
import { Res, type Ctx } from "../http/context";
import { HttpError, badRequest } from "../http/errors";
import type { Router } from "../http/router";
import { audit } from "../services/audit";
import * as leads from "../services/leads";
import { csvCell, isoDate, parseLocalDate, strip } from "../utils/text";

/** LeadController (public forms) and AdminLeadController (/admin/leads, ADMIN role). */

export const STATUSES = ["NEW", "CONTACTED", "PENDING", "COMPLETED", "CLOSED"];
const statusList = `[${STATUSES.join(", ")}]`;

type Filter = { where: string; args: Params };

function localDate(d: string): Date {
  const p = parseLocalDate(d);
  if (!p) throw badRequest("Dates must be YYYY-MM-DD");
  return new Date(Date.UTC(p.y, p.m - 1, p.d));
}

function filter(ctx: Ctx): Filter {
  const q = ctx.q("q"), domain = ctx.q("domain"), status = ctx.q("status"), kind = ctx.q("kind"), from = ctx.q("from"), to = ctx.q("to");
  let w = " WHERE 1=1";
  const a: Params = [];
  if (q !== null && q.trim() !== "") {
    const like = `%${q.trim().slice(0, 120)}%`;
    const digits = q.replace(/\D/g, "");
    w += " AND (l.full_name LIKE ? OR l.email LIKE ? OR i.project_title LIKE ? OR i.reference_id LIKE ?";
    a.push(like, like, like, like);
    if (digits.length >= 4) { w += " OR l.mobile LIKE ?"; a.push(`%${digits}%`); }
    w += ")";
  }
  if (domain !== null && domain.trim() !== "") { w += " AND i.domain = ?"; a.push(domain); }
  if (status !== null && status.trim() !== "") {
    if (!STATUSES.includes(status)) throw badRequest("Unknown status");
    w += " AND i.status = ?"; a.push(status);
  }
  if (kind !== null && kind.trim() !== "") { w += " AND i.kind = ?"; a.push(kind.toUpperCase()); }
  if (from !== null && from.trim() !== "") { w += " AND i.created_at >= ?"; a.push(localDate(from)); }
  if (to !== null && to.trim() !== "") { w += " AND i.created_at < ?"; a.push(new Date(localDate(to).getTime() + 86_400_000)); }
  return { where: w, args: a };
}

const count = async (sql: string, args: Params = []) => Number((await db().scalar(sql, args)) ?? 0);

async function stats() {
  const database = db();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const byStatus: Record<string, number> = {};
  for (const s of STATUSES) byStatus[s] = 0;
  for (const r of await database.query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM project_interests GROUP BY status")) byStatus[String(r.status)] = Number(r.n);
  return {
    totalLeads: await count("SELECT COUNT(*) FROM leads"),
    leadsLast7Days: await count("SELECT COUNT(*) FROM leads WHERE created_at > ?", [weekAgo]),
    totalEnquiries: await count("SELECT COUNT(*) FROM project_interests"),
    byStatus,
    iotEnquiries: await count("SELECT COUNT(*) FROM project_interests WHERE domain IN ('iot','embedded','robotics')"),
    customRequests: await count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CUSTOM'"),
    catalogueUnlocks: await count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CATALOGUE'"),
    projectEnquiries: await count("SELECT COUNT(*) FROM project_interests WHERE kind = 'PROJECT'"),
    unlocksLast7Days: await count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CATALOGUE' AND created_at > ?", [weekAgo]),
    leadsWhoViewed: await count("SELECT COUNT(DISTINCT lead_id) FROM project_views"),
    projectViews: await count("SELECT COALESCE(SUM(view_count), 0) FROM project_views"),
    topViewed: await database.query(`SELECT p.title, p.slug, p.primary_domain AS domain, COUNT(*) AS leads, SUM(v.view_count) AS views
      FROM project_views v JOIN projects p ON p.id = v.project_id
      GROUP BY p.id, p.title, p.slug, p.primary_domain ORDER BY leads DESC, views DESC, p.title LIMIT 10`),
    unlockSources: await database.query(`SELECT COALESCE(i.domain, 'any') AS domain, COALESCE(t.name, 'All domains') AS name, COUNT(*) AS n
      FROM project_interests i LEFT JOIN taxonomies t ON t.kind = 'DOMAIN' AND t.slug = i.domain
      WHERE i.kind = 'CATALOGUE' GROUP BY i.domain, t.name ORDER BY n DESC LIMIT 10`),
    topProjects: await database.query(`SELECT i.project_title AS title, p.slug, COUNT(*) AS n FROM project_interests i LEFT JOIN projects p ON p.id = i.project_id
      WHERE i.kind = 'PROJECT' GROUP BY i.project_title, p.slug ORDER BY n DESC, title LIMIT 10`),
    topDomains: await database.query(`SELECT COALESCE(i.domain,'(none)') AS domain, COALESCE(t.name, i.domain, 'Unspecified') AS name, COUNT(*) AS n
      FROM project_interests i LEFT JOIN taxonomies t ON t.kind = 'DOMAIN' AND t.slug = i.domain
      GROUP BY i.domain, t.name ORDER BY n DESC LIMIT 10`),
  };
}

async function list(ctx: Ctx) {
  const f = filter(ctx);
  const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 25);
  const size = Math.max(1, Math.min(pageSize, 100));
  const offset = (Math.max(page, 1) - 1) * size;
  const database = db();
  const total = Number(await database.scalar(`SELECT COUNT(DISTINCT l.id) FROM leads l JOIN project_interests i ON i.lead_id = l.id${f.where}`, f.args));
  const items = await database.query(`SELECT l.id, l.full_name AS name, l.mobile, l.email, l.course, l.college, l.academic_year AS academicYear,
      l.created_at AS createdAt, l.last_activity_at AS lastActivityAt, COUNT(i.id) AS interests,
      SUBSTRING_INDEX(GROUP_CONCAT(i.project_title ORDER BY i.created_at DESC SEPARATOR '\u001f'), '\u001f', 1) AS latestProject,
      SUBSTRING_INDEX(GROUP_CONCAT(i.status ORDER BY i.created_at DESC SEPARATOR ','), ',', 1) AS latestStatus,
      MAX(i.created_at) AS latestAt, DATE_FORMAT(MIN(i.follow_up_on), '%Y-%m-%d') AS nextFollowUp,
      SUBSTRING_INDEX(GROUP_CONCAT(COALESCE(i.source_path, '') ORDER BY i.created_at DESC SEPARATOR '\u001f'), '\u001f', 1) AS latestSource,
      GROUP_CONCAT(DISTINCT i.kind ORDER BY i.kind SEPARATOR ',') AS kinds,
      GROUP_CONCAT(DISTINCT i.domain ORDER BY i.domain SEPARATOR ',') AS domains,
      (SELECT COUNT(*) FROM project_views v WHERE v.lead_id = l.id) AS viewed
    FROM leads l JOIN project_interests i ON i.lead_id = l.id${f.where} GROUP BY l.id ORDER BY latestAt DESC, l.id DESC LIMIT ? OFFSET ?`,
    [...f.args, size, offset]);
  await audit(database, ctx, "VIEW_LIST", "LEAD", null);
  return { items, total, page: Math.max(page, 1), pageSize: size };
}

async function detailOf(id: number) {
  const database = db();
  const lead = await database.one(`SELECT id, full_name AS name, mobile, email, course, college, academic_year AS academicYear, consent_at AS consentAt,
      share_activity AS shareActivity, share_activity_at AS shareActivityAt,
      created_at AS createdAt, last_activity_at AS lastActivityAt FROM leads WHERE id = ?`, [id]);
  if (!lead) throw new HttpError(404, "Lead not found");
  const interests = await database.query(`SELECT i.id, i.reference_id AS referenceId, i.kind, i.project_title AS projectTitle, p.slug AS projectSlug, i.domain, i.status,
      i.requirements, i.submission_json AS submission, i.internal_notes AS internalNotes, i.source_path AS sourcePath,
      DATE_FORMAT(i.follow_up_on, '%Y-%m-%d') AS followUpOn, i.created_at AS createdAt, i.updated_at AS updatedAt
    FROM project_interests i LEFT JOIN projects p ON p.id = i.project_id WHERE i.lead_id = ? ORDER BY i.created_at DESC`, [id]);
  for (const i of interests) i.history = await database.query(
    "SELECT from_status AS fromStatus, to_status AS toStatus, note, actor_username AS actor, created_at AS createdAt FROM enquiry_status_history WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ? ORDER BY id", [i.id]);
  const views = await database.query(`SELECT p.slug, p.title, p.primary_domain AS domain, p.catalogue_kind AS kind, v.view_count AS views,
      v.first_viewed_at AS firstViewedAt, v.last_viewed_at AS lastViewedAt
    FROM project_views v JOIN projects p ON p.id = v.project_id WHERE v.lead_id = ? ORDER BY v.last_viewed_at DESC LIMIT 200`, [id]);
  return { ...lead, interests, views };
}

async function detail(ctx: Ctx) {
  const id = ctx.id();
  const out = await detailOf(id);
  await audit(db(), ctx, "VIEW", "LEAD", id);
  return out;
}

async function updateInterest(ctx: Ctx) {
  const id = ctx.id();
  const body = stringMap(await ctx.json());
  return tx(async (database) => {
    const row = await database.one<{ status: string }>("SELECT status FROM project_interests WHERE id = ?", [id]);
    if (!row) throw new HttpError(404, "Enquiry not found");
    const current = String(row.status);
    const next = body.status ?? null;
    const rawNote = body.note ?? null;
    const note = rawNote === null || rawNote.trim() === "" ? null : rawNote.trim().slice(0, 2000);
    const notes = body.internalNotes ?? null;
    if (next !== null && !STATUSES.includes(next)) throw badRequest(`Status must be one of ${statusList}`);
    if (next !== null && next !== current) {
      await database.update("UPDATE project_interests SET status = ? WHERE id = ?", [next, id]);
      await database.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, note, actor_username) VALUES ('PROJECT_INTEREST', ?, ?, ?, ?, ?)",
        [id, current, next, note, ctx.username()]);
      await audit(database, ctx, `STATUS_${next}`, "PROJECT_INTEREST", id);
    } else if (note !== null) {
      await database.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, note, actor_username) VALUES ('PROJECT_INTEREST', ?, ?, ?, ?, ?)",
        [id, current, current, note, ctx.username()]);
      await audit(database, ctx, "NOTE", "PROJECT_INTEREST", id);
    }
    if (notes !== null) {
      await database.update("UPDATE project_interests SET internal_notes = ? WHERE id = ?", [notes.length > 5000 ? notes.slice(0, 5000) : notes, id]);
      await audit(database, ctx, "NOTES", "PROJECT_INTEREST", id);
    }
    if (has(body, "followUpOn")) {
      const raw = body.followUpOn;
      let date: string | null = null;
      if (raw !== null && raw.trim() !== "") {
        if (!parseLocalDate(raw)) throw badRequest("Choose a valid follow-up date.");
        date = raw;
      }
      await database.update("UPDATE project_interests SET follow_up_on = ? WHERE id = ?", [date, id]);
      await audit(database, ctx, date === null ? "FOLLOW_UP_CLEARED" : "FOLLOW_UP_SET", "PROJECT_INTEREST", id);
    }
    return database.one("SELECT id, status, internal_notes AS internalNotes, follow_up_on AS followUpOn, updated_at AS updatedAt FROM project_interests WHERE id = ?", [id]);
  });
}

/** Correct a person's contact details (name, email, college). The mobile number identifies them and is not changed here. */
async function correct(ctx: Ctx) {
  const id = ctx.id();
  const body = stringMap(await ctx.json());
  await tx(async (database) => {
    if (!(await database.one("SELECT id FROM leads WHERE id = ?", [id]))) throw new HttpError(404, "Lead not found");
    if (has(body, "name")) {
      const name = body.name === null ? "" : strip(body.name);
      if (!leads.validName(name)) throw badRequest("Enter the full name (letters only).");
      await database.update("UPDATE leads SET full_name = ? WHERE id = ?", [name, id]);
    }
    if (has(body, "email")) {
      const email = body.email === null || body.email.trim() === "" ? null : strip(body.email).toLowerCase();
      if (email !== null && !leads.validEmail(email)) throw badRequest("Enter a valid email or leave it empty.");
      await database.update("UPDATE leads SET email = ? WHERE id = ?", [email, id]);
    }
    if (has(body, "college")) {
      const college = body.college === null || body.college.trim() === "" ? null : strip(body.college);
      await database.update("UPDATE leads SET college = ? WHERE id = ?", [college === null ? null : college.slice(0, 200), id]);
    }
    await audit(database, ctx, "CORRECTED", "LEAD", id);
  });
  return detailOf(id);
}

/** Erase a person and everything they submitted through the lead forms. */
async function erase(ctx: Ctx) {
  const id = ctx.id();
  return tx(async (database) => {
    const interests = (await database.query<{ id: number }>("SELECT id FROM project_interests WHERE lead_id = ?", [id])).map((r) => r.id);
    if ((await database.update("DELETE FROM leads WHERE id = ?", [id])).affectedRows === 0) throw new HttpError(404, "Lead not found");
    for (const i of interests) {
      await database.update("DELETE FROM admin_notes WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", [i]);
      await database.update("DELETE FROM enquiry_status_history WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", [i]);
    }
    await audit(database, ctx, "ERASED", "LEAD", id);
    return { erased: true, enquiries: interests.length };
  });
}

/** One row per enquiry. Values a spreadsheet would execute (=, +, -, @) are prefixed with an apostrophe. */
async function exportCsv(ctx: Ctx) {
  const f = filter(ctx);
  const rows = await db().query(`SELECT i.reference_id, i.created_at, i.kind, i.status, i.project_title, i.domain, l.full_name, l.mobile, l.email, l.course, l.college, l.academic_year, i.requirements
    FROM leads l JOIN project_interests i ON i.lead_id = l.id${f.where} ORDER BY i.created_at DESC LIMIT 20000`, f.args);
  let csv = "reference,created_at_utc,kind,status,project,domain,name,mobile,email,course,college,academic_year,requirements\n";
  for (const r of rows) csv += Object.values(r).map((v) => csvCell(v, { allowPhone: true })).join(",") + "\n";
  await audit(db(), ctx, "EXPORT", "LEAD", rows.length);
  return new Res(200, Buffer.from("\ufeff" + csv, "utf8"), {
    "Content-Disposition": `attachment; filename="enquiries-${isoDate(new Date())}.csv"`, "Cache-Control": "no-store", "Content-Type": "text/csv;charset=UTF-8",
  });
}

export function register(r: Router) {
  r.post("/leads/interest", leads.submitInterest);
  r.post("/leads/catalogue", leads.submitCatalogue);
  r.post("/leads/custom", leads.submitCustom);
  r.get("/leads/me", leads.me);
  r.post("/leads/activity", leads.setActivitySharing);
  r.post("/leads/forget", leads.forget);
  r.get("/catalogue/projects/:slug/details", leads.details);

  r.get("/admin/leads/stats", stats);
  r.get("/admin/leads", list);
  r.get("/admin/leads/export.csv", exportCsv);
  r.get("/admin/leads/:id", detail);
  r.patch("/admin/leads/interests/:id", updateInterest);
  r.patch("/admin/leads/:id", correct);
  r.delete("/admin/leads/:id", erase);
}
