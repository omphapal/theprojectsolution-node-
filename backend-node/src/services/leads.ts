import { config } from "../config/env";
import { db, tx, type Db } from "../database/pool";
import { Res, type Ctx } from "../http/context";
import { HttpError, fieldErrors } from "../http/errors";
import { instant, javaString, javaTrim, newReference, parseObject, randomUrlToken, sha256Hex } from "../utils/text";
import * as catalogue from "./catalogue/store";
import { audit } from "./audit";
import { newInterest } from "./notifier";

/**
 * Leads, project interests and the access session that unlocks the catalogue (LeadService + LeadValidation).
 *
 * One successful submission (a catalogue unlock, a project enquiry or a customisation request) stores the lead in MySQL
 * and only then issues an HttpOnly cookie (tps_lead, 180 days, SHA-256 of the token stored). That session unlocks every
 * project list and every project's full details; nothing is unlocked if saving fails (one transaction).
 */

export const LEAD_COOKIE = "tps_lead";
const SESSION_TTL_MS = 180 * 86_400_000;
const REPEAT_WINDOW_MS = 24 * 3_600_000;
const CONSENT_NOTICE = "contact-about-this-enquiry/v1";

type Obj = Record<string, unknown>;
type Session = { id: number; leadId: number; prefill: Obj };
type Contact = { name: string; mobile: string; email: string | null; course: string; college: string | null; academicYear: string | null };

// ---------------------------------------------------------------------------------------------------- LeadValidation

const NAME = /^\p{L}[\p{L}\p{M} .'-]{1,159}$/u;
const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

/** Text of a body value: control characters (except \n and \t) removed, trimmed, at most `max` characters. */
export function text(o: unknown, max: number): string | null {
  if (o === null || o === undefined) return null;
  const s = javaTrim(javaString(o).replace(/[\x00-\x08\x0B-\x1F\x7F]/g, ""));
  return s.length > max ? s.slice(0, max) : s;
}

/** +91XXXXXXXXXX for Indian mobiles (6-9 prefix); +<8-15 digits> when a country code is given explicitly. */
export function normaliseMobile(raw: string | null): string | null {
  if (raw === null) return null;
  let digits = javaTrim(raw).replace(/[\s()-]/g, "");
  const plus = digits.startsWith("+");
  digits = digits.replace(/\+/g, "");
  if (!/^\d+$/.test(digits)) return null;
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (/^[6-9]\d{9}$/.test(digits)) return "+91" + digits;
  if (/^91[6-9]\d{9}$/.test(digits)) return "+" + digits;
  if (plus && digits.length >= 8 && digits.length <= 15 && !digits.startsWith("0")) return "+" + digits;
  return null;
}

export const validName = (name: string | null) => name !== null && NAME.test(name);
export const validEmail = (email: string | null) => email !== null && email.length <= 254 && EMAIL.test(email);
const blank = (s: string | null) => s === null || s.trim() === "";

function contact(body: Obj, errors: Record<string, string>): Contact {
  const name = text(body.name, 160), mobileRaw = text(body.mobile, 32), email = text(body.email, 254);
  const course = text(body.course, 120), college = text(body.college, 200), year = text(body.academicYear, 40);
  if (name === null || !NAME.test(name)) errors.name = "Enter your full name (letters only, at least 2 characters).";
  const mobile = normaliseMobile(mobileRaw);
  if (mobile === null) errors.mobile = "Enter a valid 10-digit mobile/WhatsApp number (or include the country code).";
  if (course === null || course.length < 2) errors.course = "Tell us your course or degree, e.g. BE Computer, Diploma E&TC.";
  if (email !== null && email !== "" && !EMAIL.test(email)) errors.email = "Enter a valid email address or leave it empty.";
  if (body.consent !== true) errors.consent = "Please agree so we can contact you about this project.";
  return { name: name!, mobile: mobile!, email: blank(email) ? null : email!.toLowerCase(), course: course!, college: blank(college) ? null : college,
    academicYear: blank(year) ? null : year };
}

function prefill(c: Contact): Obj {
  const m: Obj = { name: c.name, mobile: c.mobile, course: c.course };
  if (c.email !== null) m.email = c.email;
  if (c.college !== null) m.college = c.college;
  if (c.academicYear !== null) m.academicYear = c.academicYear;
  return m;
}

// ---------------------------------------------------------------------------------------------------- session

function cookieOptions(maxAgeSeconds: number) {
  return { path: "/", httpOnly: true, sameSite: "Lax" as const, secure: config().session.secureCookie, maxAgeSeconds };
}

/** The live lead session of this browser, or null. */
export async function session(ctx: Ctx, database: Db = db()): Promise<Session | null> {
  const token = ctx.cookies.get(LEAD_COOKIE);
  if (!token || token.length < 20 || token.length > 100) return null;
  const r = await database.one<{ id: number; lead_id: number; prefill_json: string }>(
    "SELECT id, lead_id, prefill_json FROM lead_sessions WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP(6)", [sha256Hex(token)]);
  return r ? { id: Number(r.id), leadId: Number(r.lead_id), prefill: parseObject(r.prefill_json) } : null;
}

/** True once this browser has a live lead session. */
export async function hasAccess(ctx: Ctx): Promise<boolean> { return (await session(ctx)) !== null; }

async function bindSession(database: Db, ctx: Ctx, current: Session | null, leadId: number, pre: Obj) {
  const expires = new Date(Date.now() + SESSION_TTL_MS);
  if (current !== null && current.leadId === leadId) {
    await database.update("UPDATE lead_sessions SET prefill_json = ?, last_used_at = CURRENT_TIMESTAMP(6), expires_at = ? WHERE id = ?", [JSON.stringify(pre), expires, current.id]);
    return;
  }
  if (current !== null) await database.update("UPDATE lead_sessions SET revoked_at = CURRENT_TIMESTAMP(6) WHERE id = ?", [current.id]);
  const token = randomUrlToken(32);
  await database.update("INSERT INTO lead_sessions (lead_id, token_hash, prefill_json, expires_at) VALUES (?, ?, ?, ?)", [leadId, sha256Hex(token), JSON.stringify(pre), expires]);
  // Sent only with a successful answer, i.e. after the transaction committed.
  ctx.setCookieOnSuccess(LEAD_COOKIE, token, cookieOptions(SESSION_TTL_MS / 1000));
}

async function resolveLead(database: Db, c: Contact, s: Session | null): Promise<number> {
  const now = new Date();
  if (s !== null) {
    const sessionMobile = await database.scalar<string>("SELECT mobile FROM leads WHERE id = ?", [s.leadId]);
    if (c.mobile === sessionMobile) {
      await database.update("UPDATE leads SET full_name = ?, email = COALESCE(?, email), course = ?, college = COALESCE(?, college), academic_year = COALESCE(?, academic_year), last_activity_at = ? WHERE id = ?",
        [c.name, c.email, c.course, c.college, c.academicYear, now, s.leadId]);
      return s.leadId;
    }
  }
  const existing = await database.scalar<number>("SELECT id FROM leads WHERE mobile = ? LIMIT 1", [c.mobile]);
  if (existing !== undefined) {
    await database.update("UPDATE leads SET email = COALESCE(email, ?), college = COALESCE(college, ?), academic_year = COALESCE(academic_year, ?), last_activity_at = ? WHERE id = ?",
      [c.email, c.college, c.academicYear, now, existing]);
    return Number(existing);
  }
  const r = await database.update("INSERT INTO leads (full_name, mobile, email, course, college, academic_year, consent_at, last_activity_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [c.name, c.mobile, c.email, c.course, c.college, c.academicYear, now, now]);
  return r.insertId;
}

async function recordActivityChoice(database: Db, leadId: number, body: Obj) {
  if (body.shareActivity === true)
    await database.update("UPDATE leads SET share_activity = TRUE, share_activity_at = CURRENT_TIMESTAMP(6) WHERE id = ? AND share_activity = FALSE", [leadId]);
}

/** Honeypot field ("website") and an implausibly fast submission time are treated as automated spam. */
function rejectBots(body: Obj) {
  const trap = body.website;
  if (trap !== null && trap !== undefined && javaString(trap).trim() !== "") throw new HttpError(400, "Submission rejected.");
  const e = body.elapsedMs;
  if (typeof e === "number" && Math.trunc(e) >= 0 && Math.trunc(e) < 1200) throw new HttpError(400, "Submission rejected. Please try again.");
}

const consentRecord = () => ({ given: true, at: instant(new Date()), notice: CONSENT_NOTICE });
const blankToNull = (s: string | null) => (s === null || s.trim() === "" ? null : s);

function sanitise(input: Obj): Obj {
  const out: Obj = {};
  let n = 0;
  for (const [k, v] of Object.entries(input)) {
    if (n++ >= 30) break;
    const key = text(k, 40)!;
    if (Array.isArray(v)) {
      const items: string[] = [];
      for (const x of v) { if (items.length >= 25) break; const s = text(x, 80); if (s !== null && s.trim() !== "") items.push(s); }
      out[key] = items;
    } else if (typeof v === "boolean" || typeof v === "number") out[key] = v;
    else if (v !== null && v !== undefined) out[key] = text(v, key === "requirements" ? 2000 : 200);
  }
  return out;
}

async function historyNew(database: Db) {
  await database.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, actor_username) VALUES ('PROJECT_INTEREST', LAST_INSERT_ID(), NULL, 'NEW', 'public')");
}

const created = (body: Obj) => new Res(201, body, { "Cache-Control": "no-store" });

// ---------------------------------------------------------------------------------------------------- submissions

/** Project-page form: the lead plus an interest in this project, then the catalogue is unlocked for this browser. */
export async function submitInterest(ctx: Ctx) {
  const body = await ctx.json();
  rejectBots(body);
  const errors: Record<string, string> = {};
  const c = contact(body, errors);
  const slug = text(body.projectSlug, 180);
  const project = slug === null ? null : await catalogue.bySlug(slug);
  if (project === null) errors.projectSlug = "This project is not available. Please choose it again from the catalogue.";
  if (Object.keys(errors).length > 0) throw fieldErrors(errors);
  const requirements = text(body.requirements, 2000);
  return tx(async (database) => {
    const s = await session(ctx, database);
    const leadId = await resolveLead(database, c, s);
    await recordActivityChoice(database, leadId, body);
    // Bound before the interest is written: /leads/me lists only interests created at or after this session row.
    await bindSession(database, ctx, s, leadId, prefill(c));
    const submission: Obj = prefill(c);
    if (requirements !== null && requirements.trim() !== "") submission.requirements = requirements;
    submission.project = project!.title;
    submission.consent = consentRecord();
    let reference: string;
    const recent = await database.one<{ id: number; reference_id: string }>(
      "SELECT id, reference_id FROM project_interests WHERE lead_id = ? AND project_id = ? AND created_at > ? ORDER BY id DESC LIMIT 1",
      [leadId, project!.id, new Date(Date.now() - REPEAT_WINDOW_MS)]);
    if (recent) {
      reference = String(recent.reference_id);
      await database.update("UPDATE project_interests SET submission_json = ?, requirements = COALESCE(?, requirements) WHERE id = ?",
        [JSON.stringify(submission), blankToNull(requirements), recent.id]);
    } else {
      reference = newReference();
      await database.update(`INSERT INTO project_interests (reference_id, lead_id, project_id, kind, project_title, domain, requirements, submission_json, source_path)
        VALUES (?, ?, ?, 'PROJECT', ?, ?, ?, ?, ?)`,
        [reference, leadId, project!.id, project!.title, project!.domain, blankToNull(requirements), JSON.stringify(submission), text(body.sourcePath, 255)]);
      await historyNew(database);
      await newInterest(database, ctx, reference, "PROJECT", project!.title, project!.domain);
    }
    await audit(database, ctx, "INTEREST", "PROJECT_INTEREST", reference);
    return created({ referenceId: reference, unlocked: true, slug: project!.slug });
  });
}

/** The short form on project lists: records the domain of interest, then unlocks the whole catalogue. */
export async function submitCatalogue(ctx: Ctx) {
  const body = await ctx.json();
  rejectBots(body);
  const errors: Record<string, string> = {};
  const c = contact(body, errors);
  const domain = text(body.domain, 64);
  if (domain === null || domain.trim() === "") errors.domain = "Choose the domain you are interested in.";
  else if (domain !== "any" && !catalogue.isDomain(domain)) errors.domain = "Choose one of the listed domains.";
  if (Object.keys(errors).length > 0) throw fieldErrors(errors);
  const requirements = text(body.requirements, 2000);
  const sourcePath = text(body.sourcePath, 255);
  const domainName = domain === "any" ? "All domains" : await catalogue.domainName(domain!);
  const title = `Catalogue access: ${domainName}`;
  const total = (await catalogue.all()).length;
  return tx(async (database) => {
    const s = await session(ctx, database);
    const leadId = await resolveLead(database, c, s);
    await recordActivityChoice(database, leadId, body);
    await bindSession(database, ctx, s, leadId, prefill(c));
    const submission: Obj = prefill(c);
    submission.domain = domain;
    if (requirements !== null && requirements.trim() !== "") submission.requirements = requirements;
    if (sourcePath !== null) submission.unlockedFrom = sourcePath;
    submission.consent = consentRecord();
    let reference: string;
    const storedDomain = domain === "any" ? null : domain;
    const recent = await database.one<{ id: number; reference_id: string }>(
      "SELECT id, reference_id FROM project_interests WHERE lead_id = ? AND kind = 'CATALOGUE' AND (domain <=> ?) AND created_at > ? ORDER BY id DESC LIMIT 1",
      [leadId, storedDomain, new Date(Date.now() - REPEAT_WINDOW_MS)]);
    if (recent) {
      reference = String(recent.reference_id);
      await database.update("UPDATE project_interests SET submission_json = ?, requirements = COALESCE(?, requirements) WHERE id = ?",
        [JSON.stringify(submission), blankToNull(requirements), recent.id]);
    } else {
      reference = newReference();
      await database.update(`INSERT INTO project_interests (reference_id, lead_id, project_id, kind, project_title, domain, requirements, submission_json, source_path)
        VALUES (?, ?, NULL, 'CATALOGUE', ?, ?, ?, ?, ?)`,
        [reference, leadId, title, storedDomain, blankToNull(requirements), JSON.stringify(submission), sourcePath]);
      await historyNew(database);
      await newInterest(database, ctx, reference, "CATALOGUE", title, storedDomain);
    }
    await audit(database, ctx, "CATALOGUE_UNLOCK", "PROJECT_INTEREST", reference);
    return created({ referenceId: reference, unlocked: true, total });
  });
}

/** Customisation wizard: the full requirements as a CUSTOM interest (optionally tied to a chosen project). */
export async function submitCustom(ctx: Ctx) {
  const body = await ctx.json();
  rejectBots(body);
  const errors: Record<string, string> = {};
  const c = contact(body, errors);
  const raw = body.answers;
  const answers = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? sanitise(raw as Obj) : {};
  const domain = text(answers.domain, 64);
  if (domain === null || domain.trim() === "") errors.domain = "Choose a project domain.";
  const slug = text(body.projectSlug, 180);
  const chosen = slug === null || slug.trim() === "" ? null : await catalogue.bySlug(slug);
  if (slug !== null && slug.trim() !== "" && chosen === null) errors.projectSlug = "The selected project is no longer available.";
  if (Object.keys(errors).length > 0) throw fieldErrors(errors);
  return tx(async (database) => {
    const s = await session(ctx, database);
    const leadId = await resolveLead(database, c, s);
    await recordActivityChoice(database, leadId, body);
    await bindSession(database, ctx, s, leadId, prefill(c));
    const submission: Obj = prefill(c);
    submission.answers = answers;
    submission.consent = consentRecord();
    const requirements = text(answers.requirements, 2000);
    const title = chosen !== null ? chosen.title : `Custom project request (${domain})`;
    const reference = newReference();
    await database.update(`INSERT INTO project_interests (reference_id, lead_id, project_id, kind, project_title, domain, requirements, submission_json, source_path)
      VALUES (?, ?, ?, 'CUSTOM', ?, ?, ?, ?, '/finder')`,
      [reference, leadId, chosen === null ? null : chosen.id, title, domain, blankToNull(requirements), JSON.stringify(submission)]);
    await historyNew(database);
    await audit(database, ctx, "CUSTOM_REQUEST", "PROJECT_INTEREST", reference);
    await newInterest(database, ctx, reference, "CUSTOM", title, domain);
    const result: Obj = { referenceId: reference };
    if (chosen !== null) result.slug = chosen.slug;
    return created(result);
  });
}

// ---------------------------------------------------------------------------------------------------- reads

/** Full details: 403 INTEREST_REQUIRED unless this browser has a live lead session. Views are counted per lead. */
export async function details(ctx: Ctx) {
  const slug = ctx.params.slug;
  const t = await catalogue.bySlug(slug);
  if (t === null) throw new HttpError(404, "Project not found");
  return tx(async (database) => {
    const s = await session(ctx, database);
    if (s === null) throw new HttpError(403, "INTEREST_REQUIRED");
    // Linked to the person only with their separate permission (leads.share_activity).
    await database.update(`INSERT INTO project_views (lead_id, project_id)
      SELECT id, ? FROM leads WHERE id = ? AND share_activity = TRUE
      ON DUPLICATE KEY UPDATE view_count = view_count + 1, last_viewed_at = CURRENT_TIMESTAMP(6)`, [t.id, s.leadId]);
    await database.update("UPDATE leads SET last_activity_at = CURRENT_TIMESTAMP(6) WHERE id = ?", [s.leadId]);
    const row = await database.one<{ details_json: string; content_status: string }>("SELECT details_json, content_status FROM projects WHERE id = ?", [t.id]);
    const d = parseObject(row?.details_json);
    const out = catalogue.toMap(t);
    for (const [k, v] of Object.entries(d)) if (k !== "visual" && !(k in out)) out[k] = v;
    out.contentStatus = row?.content_status;
    out.sources = await database.query(
      "SELECT source_file AS file, source_page AS page, source_section AS section, original_number AS number, original_title AS originalTitle FROM project_sources WHERE project_id = ? ORDER BY id", [t.id]);
    if (t.kind === "topic") out.notice = "This is a project idea from our topic list. Detailed scope, features and deliverables are prepared for you on enquiry.";
    return new Res(200, out, { "Cache-Control": "no-store, private" });
  });
}

export async function me(ctx: Ctx) {
  const body = await tx(async (database) => {
    const s = await session(ctx, database);
    if (s === null) return { known: false };
    // Scoped to this session: only interests created at or after this session row.
    const enquired = (await database.query<{ slug: string }>(`SELECT DISTINCT p.slug FROM project_interests i JOIN projects p ON p.id = i.project_id
      WHERE i.lead_id = ? AND i.created_at >= (SELECT created_at FROM lead_sessions WHERE id = ?)`, [s.leadId, s.id])).map((r) => r.slug);
    const share = await database.scalar<boolean>("SELECT share_activity FROM leads WHERE id = ?", [s.leadId]);
    return { known: true, access: "catalogue", prefill: s.prefill, enquired, unlocked: enquired, shareActivity: share === true };
  });
  return new Res(200, body, { "Cache-Control": "no-store" });
}

export async function forget(ctx: Ctx) {
  const s = await session(ctx);
  if (s !== null) await db().update("UPDATE lead_sessions SET revoked_at = CURRENT_TIMESTAMP(6) WHERE id = ?", [s.id]);
  ctx.setCookie(LEAD_COOKIE, "", cookieOptions(0));
  return new Res(200, { forgotten: true }, { "Cache-Control": "no-store" });
}

/** The visitor turns the "use the projects I open" permission on or off; off also deletes the browsing already linked. */
export async function setActivitySharing(ctx: Ctx) {
  const body = await ctx.json();
  const share = body.share === true;
  return tx(async (database) => {
    const s = await session(ctx, database);
    if (s === null) throw new HttpError(403, "INTEREST_REQUIRED");
    await database.update("UPDATE leads SET share_activity = ?, share_activity_at = CURRENT_TIMESTAMP(6) WHERE id = ?", [share, s.leadId]);
    const removed = share ? 0 : (await database.update("DELETE FROM project_views WHERE lead_id = ?", [s.leadId])).affectedRows;
    return { shareActivity: share, removedViews: removed };
  });
}
