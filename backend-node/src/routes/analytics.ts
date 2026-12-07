import { randomBytes } from "node:crypto";
import { config } from "../config/env";
import { db, type Params } from "../database/pool";
import { Res, type Ctx } from "../http/context";
import { HttpError, Unreadable, ValidationError, badRequest } from "../http/errors";
import type { Router } from "../http/router";
import * as a from "../services/analytics";
import { addDays, hmacHex, offsetMinutes, parseLocalDate, startOfDayAt, todayAt } from "../utils/text";

/**
 * AnalyticsController + VisitorSessionsController. The browser only sends events after the visitor accepts analytics
 * cookies. Visitor and session IDs are random UUIDs created in the browser; the server stores keyed HMAC digests of
 * them (ANALYTICS_SALT), never the IDs themselves, IP addresses or user-agent strings.
 */

const ID = /^[A-Za-z0-9-]{16,64}$/;
const EVENTS: Record<string, boolean> = {
  whatsapp_click: true, call_click: true, email_click: true, enquiry_submit: true, custom_request_submit: true,
  finder_complete: false, project_save: false, project_compare: false, search: false, outbound_click: false,
  request_form_open: false, request_form_start: false, category_view: false,
};
const COUNTRY_HEADERS = ["cf-ipcountry", "cloudfront-viewer-country", "x-vercel-ip-country", "x-country-code"];

const KEY = Symbol.for("tps.backend.analytics.salt");
type G = typeof globalThis & { [KEY]?: Buffer };
function salt(): Buffer {
  const g = globalThis as G;
  if (!g[KEY]) {
    const s = config().analytics.salt;
    if (s.length < 16) {
      g[KEY] = randomBytes(32);
      console.warn("[analytics] ANALYTICS_SALT is not set (or shorter than 16 characters); using a random per-process salt. Returning-visitor counts reset when a process restarts, and differ between processes.");
    } else g[KEY] = Buffer.from(s, "utf8");
  }
  return g[KEY]!;
}

function ownHost(): string | null {
  try { const h = new URL(config().frontendUrl).hostname; return h === "" ? null : h.replace(/^www\./, ""); } catch { return null; }
}

type Hit = { type: string; path: string; visitorId: string | null; sessionId: string | null; referrer: string | null; utmSource: string | null;
  utmMedium: string | null; utmCampaign: string | null; name: string | null; label: string | null; seconds: number | null };

/** @Valid Hit with the Bean Validation messages. */
function validHit(body: Record<string, unknown>): Hit {
  const fields: Record<string, string> = {};
  const str = (k: string): string | null => {
    const v = body[k];
    if (v === null || v === undefined) return null;
    if (typeof v === "string") return v;
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    throw new Unreadable();
  };
  const put = (k: string, m: string) => { if (!(k in fields)) fields[k] = m; };
  const size = (k: string, v: string | null, max: number) => { if (v !== null && v.length > max) put(k, `size must be between 0 and ${max}`); };
  const type = str("type"), path = str("path");
  if (type === null || type.trim() === "") put("type", "must not be blank"); else if (!/^(?:page_view|engagement|event)$/.test(type)) put("type", 'must match "page_view|engagement|event"');
  if (path === null || path.trim() === "") put("path", "must not be blank"); else size("path", path, 1024);
  const visitorId = str("visitorId"), sessionId = str("sessionId");
  if (visitorId !== null && !ID.test(visitorId)) put("visitorId", `must match "[A-Za-z0-9-]{16,64}"`);
  if (sessionId !== null && !ID.test(sessionId)) put("sessionId", `must match "[A-Za-z0-9-]{16,64}"`);
  const referrer = str("referrer"); size("referrer", referrer, 2048);
  const utmSource = str("utmSource"), utmMedium = str("utmMedium"), utmCampaign = str("utmCampaign");
  size("utmSource", utmSource, 300); size("utmMedium", utmMedium, 300); size("utmCampaign", utmCampaign, 300);
  const name = str("name");
  if (name !== null && !/^[a-z_]{2,48}$/.test(name)) put("name", 'must match "[a-z_]{2,48}"');
  const label = str("label"); size("label", label, 300);
  let seconds: number | null = null;
  const rawSeconds = body.seconds;
  if (rawSeconds !== null && rawSeconds !== undefined) {
    // Jackson accepts a number or a numeric string for Integer (fractions truncated).
    const n = typeof rawSeconds === "number" ? rawSeconds : typeof rawSeconds === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(rawSeconds) ? Number(rawSeconds) : NaN;
    if (!Number.isFinite(n) || Math.abs(n) > 2_147_483_647) throw new Unreadable();
    seconds = Math.trunc(n);
    if (seconds < 1) put("seconds", "must be greater than or equal to 1");
    else if (seconds > 1800) put("seconds", "must be less than or equal to 1800");
  }
  if (Object.keys(fields).length > 0) throw new ValidationError(fields);
  return { type: type!, path: path!, visitorId, sessionId, referrer, utmSource, utmMedium, utmCampaign, name, label, seconds };
}

async function collect(ctx: Ctx) {
  const body = validHit(await ctx.json());
  const path = a.cleanPath(body.path);
  if (path === null) throw badRequest("Invalid page path.");
  const accepted = (status: string) => new Res(202, { status });
  if (path.startsWith("/admin")) return accepted("ignored");
  const ua = ctx.header("user-agent");
  // Bots are acknowledged but not recorded, so they get no signal to adapt to.
  if (a.isBot(ua)) return accepted("accepted");
  if (body.visitorId === null || body.sessionId === null) throw badRequest("visitorId and sessionId are required.");

  const utmSource = a.clip(body.utmSource, 120), utmMedium = a.clip(body.utmMedium, 120), utmCampaign = a.clip(body.utmCampaign, 120);
  const refHost = a.referrerHost(body.referrer, ownHost());
  let country: string | null = null;
  for (const h of COUNTRY_HEADERS) { country = a.country(ctx.header(h)); if (country !== null) break; }
  const hitContext: a.HitContext = {
    visitorKey: hmacHex(salt(), `v:${body.visitorId}`), sessionKey: hmacHex(salt(), `s:${body.sessionId}`), path,
    source: a.source(refHost, utmSource, utmMedium), referrerHost: refHost, utmSource, utmMedium, utmCampaign, agent: a.agent(ua), country,
  };
  const now = new Date();
  switch (body.type) {
    case "page_view": await a.pageView(hitContext, now); break;
    case "engagement":
      if (body.seconds === null || body.seconds < 1) throw badRequest("seconds is required for engagement.");
      await a.engagement(hitContext, body.seconds, now);
      break;
    case "event": {
      const conversion = body.name === null || !Object.hasOwn(EVENTS, body.name) ? null : EVENTS[body.name];
      if (conversion === null) throw badRequest("Unsupported analytics event.");
      await a.event(hitContext, body.name!, conversion, a.clip(body.label, body.name === "search" ? 60 : 160), now);
      break;
    }
    default: throw badRequest("Unsupported analytics event.");
  }
  return accepted("accepted");
}

// ---------------------------------------------------------------------------------------------------- sessions explorer

const DEVICES = new Set(["desktop", "mobile", "tablet", "unknown"]);
const SOURCES = new Set(["direct", "search", "social", "referral", "campaign", "email", "internal"]);
const IST = 330;

function parseDate(s: string | null, fallback: string): string {
  if (s === null || s.trim() === "") return fallback;
  if (!parseLocalDate(s)) throw badRequest("dates must look like 2026-12-31");
  return s;
}

async function sessions(ctx: Ctx) {
  const converted = ctx.bool("converted", false), page = ctx.int("page", 1);
  const today = todayAt(IST);
  const end = parseDate(ctx.q("to"), today), start = parseDate(ctx.q("from"), addDays(end, -6));
  if (start > end) throw badRequest("from must not be after to");
  if (start < addDays(end, -366)) throw badRequest("choose at most one year");
  let where = " WHERE s.started_at >= ? AND s.started_at < ?";
  const args: Params = [startOfDayAt(start, IST), startOfDayAt(addDays(end, 1), IST)];
  const device = ctx.q("device"), source = ctx.q("source"), country = ctx.q("country"), visitor = ctx.q("visitor");
  if (device !== null && device.trim() !== "") { if (!DEVICES.has(device)) throw badRequest("unknown device"); where += " AND s.device_type = ?"; args.push(device); }
  if (source !== null && source.trim() !== "") { if (!SOURCES.has(source)) throw badRequest("unknown source"); where += " AND s.source = ?"; args.push(source); }
  if (country !== null && country.trim() !== "") {
    if (!/^[A-Za-z]{2}$/.test(country)) throw badRequest("country must be a 2-letter code");
    where += " AND s.country = ?"; args.push(country.toUpperCase());
  }
  if (visitor === "new") where += " AND s.is_returning = FALSE";
  else if (visitor === "returning") where += " AND s.is_returning = TRUE";
  else if (visitor !== null && visitor.trim() !== "") throw badRequest("visitor must be new or returning");
  if (converted) where += " AND EXISTS (SELECT 1 FROM visitor_events e WHERE e.session_id = s.id AND e.is_conversion = TRUE)";
  const database = db();
  const total = Number(await database.scalar(`SELECT COUNT(*) FROM visitor_sessions s${where}`, args));
  const size = 50, p = Math.max(1, Math.min(page, 10_000));
  const items = await database.query(`SELECT s.id, LEFT(v.visitor_key, 8) AS visitor, s.started_at AS startedAt, s.last_seen_at AS lastSeenAt,
      s.landing_path AS landingPage, s.exit_path AS exitPage, s.source, s.referrer_host AS referrer,
      s.device_type AS device, s.browser, s.os, s.country, s.page_views AS pageViews,
      s.engaged_seconds AS engagedSeconds, s.is_returning AS \`returning\`,
      (SELECT COUNT(*) FROM visitor_events e WHERE e.session_id = s.id AND e.is_conversion = TRUE) AS conversions
    FROM visitor_sessions s JOIN visitors v ON v.id = s.visitor_id${where} ORDER BY s.started_at DESC, s.id DESC LIMIT ? OFFSET ?`, [...args, size, (p - 1) * size]);
  return { from: start, to: end, total, page: p, pageSize: size, items };
}

async function timeline(ctx: Ctx) {
  const id = ctx.id();
  const database = db();
  const head = await database.one(`SELECT s.id, LEFT(v.visitor_key, 8) AS visitor, v.session_count AS visitorSessions, v.first_seen_at AS firstSeenAt,
      s.started_at AS startedAt, s.last_seen_at AS lastSeenAt, s.source, s.referrer_host AS referrer,
      s.utm_source AS utmSource, s.utm_medium AS utmMedium, s.utm_campaign AS utmCampaign,
      s.device_type AS device, s.browser, s.os, s.country, s.page_views AS pageViews,
      s.engaged_seconds AS engagedSeconds, s.is_returning AS \`returning\`
    FROM visitor_sessions s JOIN visitors v ON v.id = s.visitor_id WHERE s.id = ?`, [id]);
  if (!head) throw new HttpError(404, "Visit not found (it may be past the retention period).");
  const steps = await database.query(`SELECT * FROM (
      SELECT viewed_at AS at, 'page' AS kind, path, NULL AS name, NULL AS label, FALSE AS conversion, engaged_seconds AS seconds FROM page_views WHERE session_id = ?
      UNION ALL
      SELECT occurred_at, 'event', path, event_name, label, is_conversion, NULL FROM visitor_events WHERE session_id = ?
    ) t ORDER BY at, kind DESC LIMIT 500`, [id, id]);
  return { ...head, steps };
}

export function register(r: Router) {
  r.post("/analytics/events", collect);
  r.get("/admin/analytics/summary", (ctx) => {
    const days = ctx.int("days", 30);
    if (![1, 7, 30, 90, 365].includes(days)) throw badRequest("days must be 1 (today), 7, 30, 90 or 365");
    return a.summary(days, new Date(), offsetMinutes(config().analytics.timezoneOffset));
  });
  r.get("/admin/analytics/live", () => a.live(new Date()));
  r.get("/admin/analytics/sessions", sessions);
  r.get("/admin/analytics/sessions/:id", timeline);
}
