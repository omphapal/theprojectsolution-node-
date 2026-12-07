import { config } from "../config/env";
import { db, num, pool, tx, type Params, type Row } from "../database/pool";
import { history } from "../database/migrate";
import { Res, type Ctx } from "../http/context";
import { HttpError, TypeMismatch, badRequest, notFound } from "../http/errors";
import type { Router } from "../http/router";
import { rateLimitSummary, recentEvents } from "../middleware/rateLimit";
import { audit } from "../services/audit";
import { googleConfigured } from "../services/google";
import * as ops from "../services/ops";
import * as analytics from "../services/analytics";
import { storageCheck } from "../services/storage";
import { formatTimestamp, instant, offsetMinutes, todayAt, addDays } from "../utils/text";

/**
 * The admin package: AdminNotesController, AdminNotifications (feed), DatabaseExplorerController, DeveloperController,
 * OverviewController, AuditController and SecurityOverviewController. Access rules live in middleware/security.ts
 * (/admin/developer/** → ADMIN or DEVELOPER; the rest of /admin/** → ADMIN).
 */

// ------------------------------------------------------------------------------------------------------------- notes

const SUBJECTS: Record<string, string> = { CUSTOM_REQUEST: "custom_requests", ENQUIRY: "enquiries", PROJECT_INTEREST: "project_interests" };
const NOTE_COLUMNS = "SELECT id, body, author_username AS author, created_at AS createdAt FROM admin_notes";

function subjectTable(type: string | null): string {
  const t = type !== null && Object.hasOwn(SUBJECTS, type) ? SUBJECTS[type] : undefined;
  if (t === undefined) throw badRequest("Unknown note subject.");
  return t;
}

/** Long.parseLong(String.valueOf(o)): optional sign, digits only, within the long range. */
function parseLong(o: unknown): number | null {
  const s = o === null || o === undefined ? "null" : typeof o === "number" ? (Number.isInteger(o) ? String(o) : String(o) + "x") : String(o);
  if (!/^[+-]?\d{1,19}$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

async function listNotes(ctx: Ctx) {
  const type = ctx.required("subjectType");
  const raw = ctx.required("subjectId");
  if (!/^\s*[+-]?\d{1,18}\s*$/.test(raw)) throw new TypeMismatch();
  subjectTable(type);
  return db().query(`${NOTE_COLUMNS} WHERE subject_type = ? AND subject_id = ? ORDER BY created_at DESC, id DESC`, [type, Number(raw.trim())]);
}

async function addNote(ctx: Ctx) {
  const body = await ctx.json();
  const type = body.subjectType === null || body.subjectType === undefined ? null : String(body.subjectType);
  const table = subjectTable(type);
  const id = parseLong(body.subjectId);
  if (id === null) throw badRequest("Choose what the note is about.");
  const text = body.body === null || body.body === undefined ? "" : String(body.body).trim();
  if (text === "") throw badRequest("Write a note first.");
  if (text.length > 4000) throw badRequest("Notes can be up to 4,000 characters.");
  const note = await tx(async (d) => {
    if (num(await d.scalar(`SELECT COUNT(*) FROM ${table} WHERE id = ?`, [id])) === 0) throw notFound("That request no longer exists.");
    const res = await d.update("INSERT INTO admin_notes (subject_type, subject_id, body, author_username) VALUES (?, ?, ?, ?)", [type, id, text, ctx.username()]);
    await audit(d, ctx, "NOTE_ADDED", type!, id);
    return d.one(`${NOTE_COLUMNS} WHERE id = ?`, [res.insertId]);
  });
  return Res.created(note);
}

// ---------------------------------------------------------------------------------------------------- notifications

async function feed(ctx: Ctx) {
  const unreadOnly = ctx.bool("unreadOnly", false);
  const n = Math.min(Math.max(ctx.int("limit", 30), 1), 100);
  const d = db();
  const items = await d.query(`SELECT id, kind, title, message, link, read_at AS readAt, created_at AS createdAt FROM admin_notifications${unreadOnly ? " WHERE read_at IS NULL" : ""} ORDER BY created_at DESC, id DESC LIMIT ${n}`);
  const unread = num(await d.scalar("SELECT COUNT(*) FROM admin_notifications WHERE read_at IS NULL"));
  return { unread, items };
}

// ------------------------------------------------------------------------------------------------ database explorer

type Table = { columns: string[]; search: string[] };
const TABLES: Record<string, Table> = {
  admin_users: { columns: ["id", "username", "display_name", "enabled", "created_at", "updated_at"], search: ["username", "display_name"] },
  projects: { columns: ["id", "slug", "title", "abstract", "category", "branch", "degree", "project_type", "thumbnail_url", "featured", "status", "published", "display_order", "seo_title", "meta_description", "published_at", "created_at", "updated_at", "version"], search: ["slug", "title", "abstract", "category", "branch", "status"] },
  taxonomies: { columns: ["id", "kind", "slug", "name", "description", "image_url", "display_order", "active", "created_at", "updated_at"], search: ["kind", "slug", "name", "description"] },
  enquiries: { columns: ["id", "reference_id", "name", "email", "mobile", "branch", "domain", "project_type", "project_slug", "status", "consent_given", "created_at", "updated_at"], search: ["reference_id", "name", "email", "status"] },
  custom_requests: { columns: ["id", "reference_id", "name", "email", "mobile", "status", "created_at", "updated_at"], search: ["reference_id", "name", "email", "status"] },
  cms_records: { columns: ["id", "resource_type", "slug", "title", "status", "published", "created_at", "updated_at"], search: ["resource_type", "slug", "title", "status"] },
  analytics_events: { columns: ["id", "event_type", "page_path", "referrer_host", "viewport", "created_at"], search: ["event_type", "page_path", "referrer_host"] },
  // Analytics tables: hashed visitor/session keys are deliberately not exposed.
  visitors: { columns: ["id", "first_seen_at", "last_seen_at", "session_count", "first_source", "first_referrer_host", "first_utm_campaign"], search: ["first_source", "first_referrer_host", "first_utm_campaign"] },
  visitor_sessions: { columns: ["id", "visitor_id", "started_at", "last_seen_at", "landing_path", "exit_path", "source", "referrer_host", "utm_source", "utm_medium", "utm_campaign", "device_type", "browser", "os", "country", "page_views", "event_count", "engaged_seconds", "is_returning"], search: ["landing_path", "exit_path", "source", "referrer_host", "utm_campaign", "browser", "os", "country"] },
  page_views: { columns: ["id", "session_id", "visitor_id", "path", "viewed_at", "engaged_seconds"], search: ["path"] },
  visitor_events: { columns: ["id", "session_id", "visitor_id", "event_name", "is_conversion", "path", "label", "occurred_at"], search: ["event_name", "path", "label"] },
  audit_logs: { columns: ["id", "actor_username", "action", "resource_type", "resource_id", "request_id", "created_at"], search: ["actor_username", "action", "resource_type", "resource_id"] },
};
const EXPORT_LIMIT = 10_000;
const quote = (c: string) => "`" + c + "`";

function definition(table: string): Table {
  if (!Object.hasOwn(TABLES, table)) throw notFound("Table is not available in the read-only explorer.");
  return TABLES[table];
}
const blank = (q: string | null) => q === null || q.trim() === "";
function where(t: Table, q: string | null): string {
  if (blank(q) || t.search.length === 0) return "";
  return " WHERE " + t.search.map((c) => `LOWER(CAST(${quote(c)} AS CHAR)) LIKE ?`).join(" OR ");
}
function searchArgs(t: Table, q: string | null): Params {
  if (blank(q)) return [];
  const bounded = q!.trim().slice(0, 100).toLowerCase();
  return t.search.map(() => `%${bounded}%`);
}
function mask(row: Row): Row {
  const safe: Row = { ...row };
  for (const [k, value] of Object.entries(safe)) {
    if (value === null || value === undefined) continue;
    const key = k.toLowerCase();
    if (key === "email") { const s = String(value), at = s.indexOf("@"); safe[k] = at <= 0 ? "***" : s.slice(0, 1) + "***" + s.slice(at); }
    else if (key === "mobile") { const digits = String(value).replace(/\D/g, ""); safe[k] = digits.length < 4 ? "***" : "***" + digits.slice(-4); }
    else if (key === "name" && typeof value === "string") safe[k] = value.trim() === "" ? "" : value.slice(0, 1) + "***";
    else if (key === "request_id") safe[k] = "***";
  }
  return safe;
}
/** The explorer's own CSV cell (as in Java: newlines flattened, =+@- prefixed with '). */
function cell(v: unknown): string {
  let s = (v === null || v === undefined ? "null" : v instanceof Date ? formatTimestamp(v) : String(v)).replace(/\r/g, " ").replace(/\n/g, " ");
  if (/^[=+@-]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

async function tables() {
  return Object.keys(TABLES).sort().map((name) => ({ name }));
}

async function records(ctx: Ctx) {
  const table = ctx.params.table, t = definition(table);
  const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 25), q = ctx.q("q");
  const size = Math.min(Math.max(pageSize, 1), 100), pageNumber = Math.max(page, 1);
  const w = where(t, q), args = searchArgs(t, q), d = db();
  const total = num(await d.scalar(`SELECT COUNT(*) FROM ${quote(table)}${w}`, args));
  const rows = await d.query(`SELECT ${t.columns.map(quote).join(", ")} FROM ${quote(table)}${w} ORDER BY \`id\` DESC LIMIT ? OFFSET ?`, [...args, size, (pageNumber - 1) * size]);
  return { items: rows.map(mask), total, page: pageNumber, pageSize: size };
}

async function exportTable(ctx: Ctx) {
  const table = ctx.params.table, t = definition(table), q = ctx.q("q");
  const rows = await db().query(`SELECT ${t.columns.map(quote).join(", ")} FROM ${quote(table)}${where(t, q)} ORDER BY \`id\` DESC LIMIT ?`, [...searchArgs(t, q), EXPORT_LIMIT]);
  let csv = t.columns.map(cell).join(",") + "\r\n";
  for (const row of rows) {
    const safe = mask(row);
    csv += t.columns.map((c) => cell(c in safe ? safe[c] : "")).join(",") + "\r\n";
  }
  return new Res(200, csv, { "Content-Type": "text/csv;charset=UTF-8", "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="${table}.csv"` });
}

// -------------------------------------------------------------------------------------------------------- developer

async function developerStatus() {
  const body: Record<string, unknown> = { checkedAt: instant(new Date()) };
  const database: Record<string, unknown> = {};
  const started = process.hrtime.bigint();
  try {
    await db().scalar("SELECT 1");
    database.status = "UP";
    database.responseMs = Number((process.hrtime.bigint() - started) / 1_000_000n);
    database.migrations = (await history(pool())).map((m) => ({ ...m, version: m.version === null ? null : String(m.version), success: m.success === true || num(m.success) === 1 }));
  } catch (e) {
    database.status = "DOWN";
    database.problem = (e as { code?: string }).code ?? (e as Error).name; // no SQL, credentials or stack trace
  }
  body.database = database;
  const mem = process.memoryUsage();
  const heapLimit = (await import("node:v8")).getHeapStatistics().heap_size_limit;
  body.runtime = {
    node: process.versions.node,
    uptimeSeconds: Math.floor(process.uptime()),
    processors: (await import("node:os")).availableParallelism(),
    memoryUsedMb: Math.floor(mem.rss / 1024 ** 2),
    memoryMaxMb: Math.floor(heapLimit / 1024 ** 2),
  };
  const c = config();
  body.signIn = { googleConfigured: googleConfigured(), googleRedirectUri: c.google.redirectUri, ownerConfigured: c.admin.ownerEmail !== "", passwordLogin: c.admin.passwordLogin };
  body.backup = await ops.backup();
  body.disk = await ops.disk();
  body.storage = await storageCheck();
  // Counts only: client networks and account names stay on the owner/admin security page.
  const limits = await rateLimitSummary();
  body.rateLimits = { enabled: limits.enabled, refusedLastHour: limits.refusedLastHour, refused24h: limits.refused24h, byRule: limits.byRule };
  body.alerts = await ops.alerts(false);
  return body;
}

// ---------------------------------------------------------------------------------------------- dashboard & overview

async function dashboard() {
  const d = db();
  const n = async (sql: string) => num(await d.scalar(sql));
  const cards: Record<string, unknown> = {
    totalRequests: await n("SELECT COUNT(*) FROM custom_requests"),
    newRequests: await n("SELECT COUNT(*) FROM custom_requests WHERE status = 'NEW'"),
    pendingRequests: await n("SELECT COUNT(*) FROM custom_requests WHERE status IN ('UNDER_REVIEW','CLARIFICATION')"),
    inProgress: await n("SELECT COUNT(*) FROM custom_requests WHERE status = 'IN_PROGRESS'"),
    completed: await n("SELECT COUNT(*) FROM custom_requests WHERE status = 'COMPLETED'"),
    newEnquiries: await n("SELECT (SELECT COUNT(*) FROM enquiries WHERE status = 'NEW') + (SELECT COUNT(*) FROM project_interests WHERE status = 'NEW')"),
    newLeads: await n("SELECT COUNT(*) FROM leads WHERE created_at >= CURRENT_TIMESTAMP(6) - INTERVAL 7 DAY"),
    unreviewed: await n("SELECT (SELECT COUNT(*) FROM custom_requests WHERE status = 'NEW') + (SELECT COUNT(*) FROM enquiries WHERE status = 'NEW') + (SELECT COUNT(*) FROM project_interests WHERE status = 'NEW')"),
    followUpsDue: await n(`SELECT (SELECT COUNT(*) FROM custom_requests WHERE follow_up_on <= CURRENT_DATE AND status NOT IN ('COMPLETED','REJECTED','CLOSED'))
         + (SELECT COUNT(*) FROM project_interests WHERE follow_up_on <= CURRENT_DATE AND status NOT IN ('COMPLETED','CLOSED'))`),
    publishedProjects: await n("SELECT COUNT(*) FROM projects WHERE published = TRUE AND status = 'PUBLISHED'"),
    unreadNotifications: await n("SELECT COUNT(*) FROM admin_notifications WHERE read_at IS NULL"),
  };
  // CURRENT_DATE is evaluated in the connection's time zone (UTC), as it was with the Java datasource.
  const traffic = await analytics.summary(30, new Date(), offsetMinutes(config().analytics.timezoneOffset));
  cards.visitors30 = (traffic.totals as Record<string, unknown>).visitors;

  const out: Record<string, unknown> = { cards, alerts: await ops.alerts(true), visitorTrend: traffic.series };
  // Requests and enquiries per day (India time), last 30 days, zero-filled.
  const today = todayAt(330);
  const days = new Map<string, [number, number]>();
  for (let i = 29; i >= 0; i--) days.set(addDays(today, -i), [0, 0]);
  const perDay = async (table: string, slot: 0 | 1) => {
    const rows = await d.query<{ d: string; c: number }>(`SELECT DATE(created_at + INTERVAL 330 MINUTE) d, COUNT(*) c FROM ${table} WHERE created_at >= CURRENT_TIMESTAMP(6) - INTERVAL 31 DAY GROUP BY d`);
    for (const r of rows) { const v = days.get(String(r.d)); if (v) v[slot] = num(r.c); }
  };
  await perDay("custom_requests", 0);
  await perDay("project_interests", 1);
  out.requestTrend = [...days.entries()].map(([bucket, v]) => ({ bucket, requests: v[0], enquiries: v[1] }));
  out.popularDomains = (await d.query(`SELECT domain, SUM(n) AS count FROM (
      SELECT domain, COUNT(*) n FROM custom_requests WHERE domain IS NOT NULL AND created_at >= CURRENT_TIMESTAMP(6) - INTERVAL 90 DAY GROUP BY domain
      UNION ALL
      SELECT domain, COUNT(*) n FROM project_interests WHERE domain IS NOT NULL AND created_at >= CURRENT_TIMESTAMP(6) - INTERVAL 90 DAY GROUP BY domain
    ) x GROUP BY domain ORDER BY count DESC LIMIT 9`)).map((r) => ({ domain: r.domain, count: num(r.count) }));
  // Lead conversion: people who left details → were contacted → completed.
  out.conversion = {
    leads: await n("SELECT COUNT(*) FROM leads"),
    contacted: await n("SELECT COUNT(DISTINCT lead_id) FROM project_interests WHERE status IN ('CONTACTED','PENDING','COMPLETED')"),
    completed: await n("SELECT COUNT(DISTINCT lead_id) FROM project_interests WHERE status = 'COMPLETED'"),
    requests: cards.totalRequests, requestsCompleted: cards.completed,
  };
  out.recentRequests = await d.query(`SELECT id, reference_id AS referenceId, name, COALESCE(project_name, LEFT(JSON_UNQUOTE(JSON_EXTRACT(payload_json, '$.idea')), 80)) AS projectName,
      domain, status, created_at AS createdAt FROM custom_requests ORDER BY created_at DESC, id DESC LIMIT 5`);
  return out;
}

async function overview() {
  const d = db();
  const n = async (sql: string, args: Params = []) => num(await d.scalar(sql, args));
  const byStatus = (table: string, ...s: string[]) => n(`SELECT COUNT(*) FROM ${table} WHERE status IN (${s.map(() => "?").join(",")})`, s);
  const taxonomy = (kind: string) => n("SELECT COUNT(*) FROM taxonomies WHERE kind = ? AND active = TRUE", [kind]);
  const cms = (type: string) => n("SELECT COUNT(*) FROM cms_records WHERE resource_type = ? AND published = TRUE AND status = 'PUBLISHED'", [type]);
  return { totals: {
    projects: await n("SELECT COUNT(*) FROM projects"),
    publishedProjects: await n("SELECT COUNT(*) FROM projects WHERE published = TRUE AND status = 'PUBLISHED'"),
    draftProjects: await byStatus("projects", "DRAFT"),
    domains: await taxonomy("DOMAIN"), branches: await taxonomy("BRANCH"), technologies: await taxonomy("TECHNOLOGY"),
    enquiries: await n("SELECT COUNT(*) FROM enquiries"), openEnquiries: await byStatus("enquiries", "NEW", "IN_REVIEW"),
    customRequests: await n("SELECT COUNT(*) FROM custom_requests"), openCustomRequests: await byStatus("custom_requests", "NEW", "UNDER_REVIEW", "CLARIFICATION"),
    faqs: await cms("FAQ"), articles: await cms("ARTICLE"),
  } };
}

// ------------------------------------------------------------------------------------------------------------ audit

async function auditLogs(ctx: Ctx) {
  const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 20), q = ctx.q("q");
  const size = Math.min(Math.max(pageSize, 1), 100), p = Math.max(page - 1, 0);
  let w = "";
  const args: Params = [];
  if (!blank(q)) {
    // Spring Data "ContainingIgnoreCase": escaped LIKE on upper-cased values.
    const like = "%" + q!.replace(/[\\%_]/g, (m) => "\\" + m).toUpperCase() + "%";
    w = " WHERE UPPER(actor_username) LIKE ? OR UPPER(action) LIKE ? OR UPPER(resource_type) LIKE ?";
    args.push(like, like, like);
  }
  const d = db();
  const total = num(await d.scalar(`SELECT COUNT(*) FROM audit_logs${w}`, args));
  const rows = await d.query<{ id: number; actor_username: string; action: string; resource_type: string; resource_id: string | null; created_at: Date }>(
    `SELECT id, actor_username, action, resource_type, resource_id, created_at FROM audit_logs${w} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [...args, size, p * size]);
  return {
    items: rows.map((l) => ({ id: l.id, actor: l.actor_username, action: l.action, resource: l.resource_type, resourceId: l.resource_id ?? "", createdAt: instant(l.created_at) })),
    total, page: p + 1, pageSize: size,
  };
}

// --------------------------------------------------------------------------------------------------------- security

async function securityOverview() {
  const events = await recentEvents();
  return {
    checkedAt: instant(new Date()),
    rateLimits: await rateLimitSummary(),
    recentRefused: events.slice(0, 100),
    signIns: await ops.signIns(),
    signInActivity: await db().query(`SELECT created_at AS at, action, resource_id AS account, actor_username AS actor
        FROM audit_logs
       WHERE action IN ('LOGIN','LOGIN_GOOGLE','LOGIN_FAILED','LOGIN_DENIED','LOGIN_DENIED_GOOGLE_TOKEN','LOGOUT')
         AND created_at >= ?
       ORDER BY created_at DESC, id DESC LIMIT 50`, [new Date(Date.now() - 7 * 86_400_000)]),
    backup: await ops.backup(),
    alerts: await ops.alerts(true),
  };
}

export function register(r: Router) {
  r.get("/admin/notes", listNotes);
  r.post("/admin/notes", addNote);

  r.get("/admin/notifications/feed", feed);
  r.post("/admin/notifications/read-all", async () => ({ marked: (await db().update("UPDATE admin_notifications SET read_at = CURRENT_TIMESTAMP(6) WHERE read_at IS NULL")).affectedRows }));
  r.post("/admin/notifications/:id/read", async (ctx) => {
    const id = ctx.id();
    // mysql2 connects with CLIENT_FOUND_ROWS, so affectedRows counts matched rows (already-read ones too), like JDBC.
    const res = await db().update("UPDATE admin_notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP(6)) WHERE id = ?", [id]);
    if (res.affectedRows === 0) throw new HttpError(404, "Notification not found");
    return { id, read: true };
  });

  r.get("/admin/database/tables", tables);
  r.get("/admin/database/tables/:table/records", records);
  r.get("/admin/database/tables/:table/export.csv", exportTable);

  r.get("/admin/developer/status", developerStatus);
  r.get("/admin/dashboard", dashboard);
  r.get("/admin/overview", overview);
  r.get("/admin/audit-logs", auditLogs);
  r.get("/admin/security/overview", securityOverview);
}
