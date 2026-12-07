import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import { config } from "../config/env";
import { db, tx, type Params } from "../database/pool";
import { has, stringMap } from "../http/body";
import { Res, type Ctx } from "../http/context";
import { HttpError, badRequest, fieldErrors } from "../http/errors";
import { multipart } from "../http/multipart";
import type { Router } from "../http/router";
import { audit, notify } from "../services/audit";
import * as catalogue from "../services/catalogue/store";
import { InvalidRepoUrl, htmlUrl, inspect, parseRepoUrl, type RepoUrl } from "../services/github";
import { normaliseMobile, text, validEmail, validName } from "../services/leads";
import { newInterest } from "../services/notifier";
import { buildSummary } from "../services/requirementSummary";
import { deleteQuietly, inside, isRegularFile, newKey, storageRoot, writeNew } from "../services/storage";
import { check as checkUpload, safeName, type Accepted } from "../services/uploadPolicy";
import { csvCell, instant, javaString, parseLocalDate, parseObject, strip } from "../utils/text";

/**
 * CustomRequestController: the 4-step project request form (one multipart POST) and its admin pages.
 * Attachments are checked by extension, declared type and file signature, stored privately under random names outside
 * any web root, recorded in custom_request_files, and only ever served to an admin through the download route. If
 * anything fails, files written by the request are deleted and the transaction rolls back.
 */

type Obj = Record<string, unknown>;

const DELIVERABLES = new Set(["Source code", "Project report", "PPT presentation", "Circuit diagram", "Hardware kit", "Research paper", "Setup support",
  "Viva preparation", "Demo video"]);
export const CATEGORIES = ["Final-year project", "Mini project", "Major project", "Research / IEEE paper", "Internship project", "Hackathon or competition",
  "Personal or startup idea", "Other"];
export const STATUSES = ["NEW", "UNDER_REVIEW", "CLARIFICATION", "IN_PROGRESS", "COMPLETED", "REJECTED"];
const SUBMISSION_KEY = /^[A-Za-z0-9-]{16,64}$/;
const STORAGE_KEY = /^[0-9a-f-]{36}\.(pdf|png|jpg|webp|docx|doc|pptx|ppt)$/;

export function validWebsite(s: string): boolean {
  if (/[\s<>"{}|\\^`]/.test(s)) return false;
  try {
    const u = new URL(s);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") && u.username === "" && u.password === "";
  } catch { return false; }
}

function advanced(raw: unknown): Obj {
  const out: Obj = {};
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return out;
  const m = raw as Obj;
  for (const key of ["budget", "difficulty", "academicLevel", "hardware", "deadline"]) {
    const v = text(m[key], 80);
    if (v !== null && v.trim() !== "") out[key] = v;
  }
  if (Array.isArray(m.deliverables)) {
    const d = [...new Set(m.deliverables.map((x) => text(x, 40)).filter((x): x is string => x !== null && DELIVERABLES.has(x)))];
    if (d.length > 0) out.deliverables = d;
  }
  return out;
}

async function fileRows(requestId: number, withDownload: boolean): Promise<Obj[]> {
  const rows = await db().query<Obj>("SELECT id, kind, original_name, media_type, size_bytes FROM custom_request_files WHERE custom_request_id = ? ORDER BY id", [requestId]);
  return rows.map((f) => {
    const m: Obj = { name: f.original_name, kind: f.kind, mediaType: f.media_type, sizeBytes: f.size_bytes };
    if (withDownload) m.download = `/admin/custom-requests/${requestId}/files/${f.id}`;
    return m;
  });
}

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

async function create(ctx: Ctx) {
  const parts = await multipart(ctx);
  const payloadPart = parts.find((p) => p.name === "payload");
  if (!payloadPart) throw new HttpError(400, "Bad Request"); // MissingServletRequestPartException
  let payload: Obj;
  try {
    const v = JSON.parse(await payloadPart.text());
    if (v === null || typeof v !== "object" || Array.isArray(v)) throw new Error("not an object");
    payload = v;
  } catch { throw badRequest("The request payload must be valid JSON."); }

  // Honeypot: a field people never see. ("website" is a real, optional field of the form.)
  const trap = payload.fax;
  if (trap !== null && trap !== undefined && javaString(trap).trim() !== "") throw badRequest("Submission rejected.");
  if (typeof payload.elapsedMs === "number" && Math.trunc(payload.elapsedMs) >= 0 && Math.trunc(payload.elapsedMs) < 1500) throw badRequest("Submission rejected. Please try again.");

  let submissionKey = text(payload.submissionKey, 64);
  if (submissionKey !== null && !SUBMISSION_KEY.test(submissionKey)) submissionKey = null;
  if (submissionKey !== null) {
    const previous = await db().one<{ id: number; reference_id: string; summary_json: string | null }>(
      "SELECT id, reference_id, summary_json FROM custom_requests WHERE submission_key = ?", [submissionKey]);
    if (previous) return { referenceId: previous.reference_id, duplicate: true, summary: parseObject(previous.summary_json), files: await fileRows(previous.id, false) };
  }

  const errors: Record<string, string> = {};
  let projectName = text(payload.projectName, 200);
  if (projectName !== null && projectName.trim() === "") projectName = null;
  if (projectName === null || projectName.length < 3) errors.projectName = "Give your project a name (at least 3 characters).";
  const idea = text(payload.idea, 4000);
  if (idea === null || idea.length < 20) errors.idea = "Describe your project idea in at least 20 characters.";
  let category = text(payload.category, 60);
  if (category !== null && (category.trim() === "" || !CATEGORIES.includes(category))) category = null;
  let startingPoint = text(payload.startingPoint, 16);
  if (startingPoint !== "scratch" && startingPoint !== "existing") startingPoint = null;
  let website = text(payload.websiteUrl, 300);
  if (website !== null && website.trim() === "") website = null;
  if (website !== null && !validWebsite(website)) errors.websiteUrl = "Enter a full web address starting with https:// or leave it empty.";
  const domain = text(payload.domain, 32);
  if (domain === null || !(catalogue.isDomain(domain) || domain === "other")) errors.domain = "Choose a project domain.";
  const technologies: string[] = [];
  if (Array.isArray(payload.technologies))
    for (const t of payload.technologies) { const s = text(t, 60); if (s !== null && s.trim() !== "" && !technologies.includes(s) && technologies.length < 20) technologies.push(s); }
  let githubUrl: string | null = null;
  let repo: RepoUrl | null = null;
  const rawRepo = text(payload.githubUrl, 300);
  if (rawRepo !== null && rawRepo.trim() !== "") {
    try { repo = parseRepoUrl(rawRepo); githubUrl = htmlUrl(repo); } catch (e) { if (e instanceof InvalidRepoUrl) errors.githubUrl = e.message; else throw e; }
  }
  const requirements = text(payload.requirements, 4000);
  const name = text(payload.name, 160);
  if (!validName(name)) errors.name = "Enter your full name (letters only, at least 2 characters).";
  const mobile = normaliseMobile(text(payload.mobile, 32));
  if (mobile === null) errors.mobile = "Enter a valid 10-digit WhatsApp number (or include the country code).";
  let email = text(payload.email, 254);
  if (email !== null && email.trim() === "") email = null;
  if (email !== null && !validEmail(email)) errors.email = "Enter a valid email address or leave it empty.";
  if (payload.consent !== true && payload.consentGiven !== true) errors.consent = "Please agree so we can contact you about this request.";
  const adv = advanced(payload.advanced);
  if (Array.isArray(payload.services)) {
    const merged: string[] = Array.isArray(adv.deliverables) ? (adv.deliverables as unknown[]).map(String) : [];
    for (const x of payload.services) { const v = text(x, 40); if (v !== null && DELIVERABLES.has(v) && !merged.includes(v)) merged.push(v); }
    if (merged.length > 0) adv.deliverables = merged;
  }
  const baseSlug = text(payload.baseProject, 180);
  const base = baseSlug === null || baseSlug.trim() === "" ? null : await catalogue.bySlug(baseSlug);

  const maxFiles = Math.max(0, config().uploads.maxFiles);
  const maxFileBytes = Math.max(1, config().uploads.maxFileMb) * 1024 * 1024;
  const files = parts.filter((p) => p.name === "files" && p.filename !== null && p.size > 0);
  if (files.length > maxFiles) errors.files = `Attach at most ${maxFiles} files.`;
  const checked: { name: string | null; type: Accepted; bytes: Uint8Array }[] = [];
  if (!("files" in errors)) {
    for (const f of files) {
      const label = safeName(f.filename);
      if (f.size > maxFileBytes) { errors.files = `${label} is larger than ${Math.floor(maxFileBytes / 1024 / 1024)} MB.`; break; }
      const bytes = await f.bytes();
      const type = checkUpload(f.filename, f.contentType, bytes);
      if ("reason" in type) { errors.files = `${label}: ${type.reason}`; break; }
      checked.push({ name: f.filename, type, bytes });
    }
  }
  if (Object.keys(errors).length > 0) throw fieldErrors(errors);

  // Repository check: advisory; never blocks the request.
  const inspection = repo === null ? null : await inspect(repo);

  const root = storageRoot();
  const saved: string[] = [];
  try {
    const metadata: Obj[] = [];
    for (const c of checked) {
      const key = newKey(c.type.extension);
      try { saved.push(await writeNew(root, key, c.bytes)); }
      catch (e) { console.error("[requests] could not store an attachment:", (e as Error).message); throw new HttpError(503, "Your files could not be stored right now. Nothing was saved; please try again."); }
      metadata.push({ name: safeName(c.name), sizeBytes: c.bytes.length, mediaType: c.type.mediaType, kind: c.type.kind, storageKey: key, sha256: sha256(c.bytes) });
    }
    const images = metadata.filter((m) => m.kind === "IMAGE").length;
    const domainLabel = domain === "other" ? "Other / not sure" : await catalogue.domainName(domain!);
    const summary = buildSummary({ domain: domain!, domainLabel, idea: `"${projectName}": ${idea}`, technologies, requirements, githubUrl, repository: inspection,
      advanced: adv, baseProjectTitle: base === null ? null : base.title, images, documents: metadata.length - images });

    const stored: Obj = { form: "request-v3", projectName, idea };
    if (category !== null) stored.category = category;
    if (startingPoint !== null) stored.startingPoint = startingPoint;
    if (website !== null) stored.websiteUrl = website;
    stored.domain = domain; stored.technologies = technologies;
    if (requirements !== null && requirements.trim() !== "") stored.requirements = requirements;
    if (githubUrl !== null) stored.githubUrl = githubUrl;
    if (Object.keys(adv).length > 0) stored.advanced = adv;
    if (base !== null) stored.baseProject = base.slug;
    stored.consent = { given: true, at: instant(new Date()), notice: "contact-about-this-request/v1" };

    const ref = "TPS-" + newKey("").replace(/-/g, "").slice(0, 10).toUpperCase();
    const legacyFiles = metadata.map((m) => ({ name: m.name, sizeBytes: m.sizeBytes, mediaType: m.mediaType, storageKey: m.storageKey }));
    return await tx(async (database) => {
      const r = await database.update(`INSERT INTO custom_requests (reference_id, name, email, mobile, status, payload_json, files_json, submission_key, github_url,
          repository_json, summary_json, project_name, domain) VALUES (?, ?, ?, ?, 'NEW', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [ref, name, email === null ? null : email.toLowerCase(), mobile, JSON.stringify(stored), JSON.stringify(legacyFiles), submissionKey, githubUrl,
          inspection === null ? null : JSON.stringify(inspection), JSON.stringify(summary), projectName, domain]);
      for (const m of metadata)
        await database.update("INSERT INTO custom_request_files (custom_request_id, kind, original_name, media_type, size_bytes, sha256, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [r.insertId, m.kind, m.name, m.mediaType, m.sizeBytes, m.sha256, m.storageKey]);
      await database.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, actor_username) VALUES ('CUSTOM_REQUEST', ?, NULL, 'NEW', 'public')", [r.insertId]);
      await audit(database, ctx, "SUBMIT", "CUSTOM_REQUEST", ref);
      await newInterest(database, ctx, ref, "CUSTOMIZE", projectName!, domainLabel);
      const body: Obj = { referenceId: ref, summary, files: metadata.map((m) => ({ name: m.name, kind: m.kind, sizeBytes: m.sizeBytes })) };
      if (inspection !== null) body.repository = { status: inspection.status, message: inspection.message };
      return Res.created(body);
    });
  } catch (e) {
    await deleteQuietly(saved);
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------------- admin

type Filter = { where: string; args: Params };

function filter(ctx: Ctx): Filter {
  const status = ctx.q("status"), domain = ctx.q("domain"), q = ctx.q("q"), from = ctx.q("from"), to = ctx.q("to");
  const followUpDue = ctx.bool("followUpDue", false);
  let w = " WHERE 1 = 1";
  const a: Params = [];
  if (status !== null && status.trim() !== "") { w += " AND r.status = ?"; a.push(status); }
  if (domain !== null && domain.trim() !== "") { w += " AND r.domain = ?"; a.push(domain); }
  if (q !== null && q.trim() !== "") {
    const like = `%${strip(q).replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
    w += " AND (r.reference_id LIKE ? OR r.name LIKE ? OR r.project_name LIKE ? OR r.mobile LIKE ? OR r.email LIKE ?)";
    for (let i = 0; i < 5; i++) a.push(like);
  }
  const date = (s: string, plusDays: number) => {
    const p = parseLocalDate(s);
    if (!p) throw badRequest("Dates must look like 2026-12-31.");
    return new Date(Date.UTC(p.y, p.m - 1, p.d + plusDays)).toISOString().slice(0, 10);
  };
  if (from !== null && from.trim() !== "") { w += " AND r.created_at >= ?"; a.push(date(from, 0)); }
  if (to !== null && to.trim() !== "") { w += " AND r.created_at < ?"; a.push(date(to, 1)); }
  if (followUpDue) w += " AND r.follow_up_on IS NOT NULL AND r.follow_up_on <= CURRENT_DATE AND r.status NOT IN ('COMPLETED','REJECTED','CLOSED')";
  return { where: w, args: a };
}

const LIST_COLUMNS = `SELECT r.id, r.reference_id AS referenceId, r.name, r.mobile, r.email, r.status, r.domain, r.created_at AS createdAt, DATE_FORMAT(r.follow_up_on, '%Y-%m-%d') AS followUpOn,
       COALESCE(r.project_name, LEFT(JSON_UNQUOTE(JSON_EXTRACT(r.payload_json, '$.idea')), 90)) AS projectName,
       (SELECT COUNT(*) FROM custom_request_files f WHERE f.custom_request_id = r.id) AS files,
       (SELECT COUNT(*) FROM admin_notes n WHERE n.subject_type = 'CUSTOM_REQUEST' AND n.subject_id = r.id) AS notes
  FROM custom_requests r`;

async function list(ctx: Ctx) {
  const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 20);
  const size = Math.min(Math.max(pageSize, 1), 100);
  const offset = (Math.max(page, 1) - 1) * size;
  const f = filter(ctx);
  const database = db();
  const total = Number(await database.scalar(`SELECT COUNT(*) FROM custom_requests r${f.where}`, f.args));
  const items = await database.query(`${LIST_COLUMNS}${f.where} ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`, [...f.args, size, offset]);
  const byStatus: Record<string, number> = {};
  for (const s of STATUSES) byStatus[s] = 0;
  for (const r of await database.query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM custom_requests GROUP BY status")) byStatus[String(r.status)] = Number(r.n);
  const due = Number(await database.scalar("SELECT COUNT(*) FROM custom_requests WHERE follow_up_on IS NOT NULL AND follow_up_on <= CURRENT_DATE AND status NOT IN ('COMPLETED','REJECTED','CLOSED')"));
  return { items, total, page: Math.max(page, 1), pageSize: size, byStatus, followUpsDue: due, statuses: STATUSES };
}

type RequestRow = { id: number; reference_id: string; name: string; email: string | null; mobile: string; status: string; payload_json: string; github_url: string | null;
  repository_json: string | null; summary_json: string | null; project_name: string | null; created_at: Date | null };
const ROW_COLUMNS = "id, reference_id, name, email, mobile, status, payload_json, github_url, repository_json, summary_json, project_name, created_at";

async function row(r: RequestRow): Promise<Obj> {
  const out: Obj = {};
  // Older submissions stored the whole form; keep showing their fields.
  for (const [k, v] of Object.entries(parseObject(r.payload_json))) if (k !== "consent" && k !== "consentGiven") out[k] = v;
  out.id = r.id; out.referenceId = r.reference_id; out.name = r.name;
  if (r.project_name !== null) out.projectName = r.project_name;
  out.email = r.email; out.mobile = r.mobile; out.status = r.status;
  if (r.github_url !== null) out.githubUrl = r.github_url;
  const repository = parseObject(r.repository_json);
  if (Object.keys(repository).length > 0) out.repository = repository;
  const summary = parseObject(r.summary_json);
  if (Object.keys(summary).length > 0) out.summary = summary;
  out.files = await fileRows(r.id, true);
  if (r.created_at) out.createdAt = instant(r.created_at);
  return out;
}

async function findRequest(id: number): Promise<RequestRow> {
  const r = await db().one<RequestRow>(`SELECT ${ROW_COLUMNS} FROM custom_requests WHERE id = ?`, [id]);
  if (!r) throw new HttpError(404, "Custom request not found");
  return r;
}

async function one(ctx: Ctx) {
  const id = ctx.id();
  const out = await row(await findRequest(id));
  const database = db();
  out.followUpOn = (await database.scalar<string | null>("SELECT DATE_FORMAT(follow_up_on, '%Y-%m-%d') FROM custom_requests WHERE id = ?", [id])) ?? null;
  out.history = await database.query("SELECT from_status AS fromStatus, to_status AS toStatus, note, actor_username AS actor, created_at AS createdAt FROM enquiry_status_history WHERE subject_type = 'CUSTOM_REQUEST' AND subject_id = ? ORDER BY id", [id]);
  out.notes = await database.query("SELECT id, body, author_username AS author, created_at AS createdAt FROM admin_notes WHERE subject_type = 'CUSTOM_REQUEST' AND subject_id = ? ORDER BY created_at DESC, id DESC", [id]);
  out.statuses = STATUSES;
  await audit(database, ctx, "VIEW", "CUSTOM_REQUEST", id);
  return out;
}

export function statusLabel(status: string): string {
  switch (status) {
    case "NEW": return "New"; case "UNDER_REVIEW": return "Under review"; case "CLARIFICATION": return "Requirements clarification";
    case "IN_PROGRESS": return "In progress"; case "COMPLETED": return "Completed"; case "REJECTED": return "Rejected"; case "CLOSED": return "Closed";
    default: return status;
  }
}

async function status(ctx: Ctx) {
  const id = ctx.id();
  const body = stringMap(await ctx.json());
  return tx(async (database) => {
    const r = await database.one<RequestRow>(`SELECT ${ROW_COLUMNS} FROM custom_requests WHERE id = ? FOR UPDATE`, [id]);
    if (!r) throw new HttpError(404, "Custom request not found");
    const from = r.status;
    const next = body.status ?? null;
    if (next === null || !(STATUSES.includes(next) || next === "CLOSED")) throw badRequest("Choose one of the listed statuses.");
    if (from === next) return row(r);
    let note = body.note === null || body.note === undefined || body.note.trim() === "" ? null : strip(body.note);
    if (note !== null && note.length > 1000) note = note.slice(0, 1000);
    await database.update("UPDATE custom_requests SET status = ? WHERE id = ?", [next, id]);
    await database.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, note, actor_username) VALUES ('CUSTOM_REQUEST', ?, ?, ?, ?, ?)",
      [id, from, next, note, ctx.username()]);
    await audit(database, ctx, `STATUS_${next}`, "CUSTOM_REQUEST", id);
    await notify(database, "STATUS", `Request ${r.reference_id} is now ${statusLabel(next)}`, `Changed by ${ctx.username()}`, `/admin/requests?ref=${r.reference_id}`);
    return row({ ...r, status: next });
  });
}

async function followUp(ctx: Ctx) {
  const id = ctx.id();
  const body = stringMap(await ctx.json());
  if (!has(body, "followUpOn")) throw badRequest("Nothing to change.");
  const raw = body.followUpOn;
  let date: string | null = null;
  if (raw !== null && raw.trim() !== "") {
    if (!parseLocalDate(raw)) throw badRequest("Choose a valid date.");
    date = raw;
  }
  return tx(async (database) => {
    const r = await database.update("UPDATE custom_requests SET follow_up_on = ? WHERE id = ?", [date, id]);
    if (r.affectedRows === 0) throw new HttpError(404, "Custom request not found");
    await audit(database, ctx, date === null ? "FOLLOW_UP_CLEARED" : "FOLLOW_UP_SET", "CUSTOM_REQUEST", id);
    return { id, followUpOn: date ?? "" };
  });
}

async function exportCsv(ctx: Ctx) {
  const f = filter(ctx);
  let csv = "reference,submitted_utc,status,project,domain,name,whatsapp,email,github,files,follow_up\n";
  const rows = await db().query<Obj>(`${LIST_COLUMNS.replace("r.created_at AS createdAt", "r.created_at AS createdAt, r.github_url AS github")}${f.where} ORDER BY r.created_at DESC LIMIT 10000`, f.args);
  for (const r of rows) {
    csv += [r.referenceId, r.createdAt, statusLabel(String(r.status)), r.projectName, r.domain, r.name, r.mobile, r.email, r.github, r.files, r.followUpOn]
      .map((v) => csvCell(v)).join(",") + "\n";
  }
  await audit(db(), ctx, "EXPORT", "CUSTOM_REQUEST", "csv");
  return new Res(200, "\uFEFF" + csv, { "Content-Disposition": 'attachment; filename="project-requests.csv"', "Cache-Control": "no-store", "Content-Type": "text/csv;charset=utf-8" });
}

/** An attachment, to an admin only. Always a download, never rendered inline, with a sandboxing CSP and nosniff. */
async function download(ctx: Ctx) {
  const id = ctx.id(), fileId = ctx.id("fileId");
  const f = await db().one<{ original_name: string; media_type: string; storage_key: string }>(
    "SELECT original_name, media_type, storage_key FROM custom_request_files WHERE id = ? AND custom_request_id = ?", [fileId, id]);
  if (!f) throw new HttpError(404, "File not found");
  const key = String(f.storage_key);
  const file = STORAGE_KEY.test(key) ? inside(storageRoot(), key) : null;
  if (file === null || !(await isRegularFile(file))) throw new HttpError(404, "The stored file is missing.");
  const name = safeName(String(f.original_name));
  const media = String(f.media_type);
  const bytes = await fs.readFile(file);
  await audit(db(), ctx, "DOWNLOAD_FILE", "CUSTOM_REQUEST", id);
  return new Res(200, bytes, {
    "Content-Type": ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(media) ? media : "application/octet-stream",
    "Content-Disposition": `attachment; filename="${name.replace(/[^A-Za-z0-9._ ()-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name).replace(/[!'()~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())}`,
    "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'", "Cache-Control": "no-store",
    "Content-Length": String(bytes.length),
  });
}

export function register(r: Router) {
  r.post("/requests/custom", create);
  r.get("/admin/custom-requests", list);
  r.get("/admin/custom-requests/export.csv", exportCsv);
  r.get("/admin/custom-requests/:id", one);
  r.patch("/admin/custom-requests/:id/status", status);
  r.patch("/admin/custom-requests/:id", followUp);
  r.get("/admin/custom-requests/:id/files/:fileId", download);
}
