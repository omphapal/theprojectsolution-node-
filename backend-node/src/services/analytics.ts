import { db, isDuplicateKey, num, tx, type Db } from "../database/pool";
import { addDays, instant, isoDate, startOfDayAt, todayAt } from "../utils/text";

/**
 * Classifier + AnalyticsStore: consent-based, first-party visitor analytics with prepared statements only.
 * Raw user-agent strings, full referrer URLs and IP addresses are never stored. Timestamps are UTC; daily buckets are
 * reported in the business time zone (ANALYTICS_TZ_OFFSET, default +05:30).
 */

type Obj = Record<string, unknown>;

// ---------------------------------------------------------------------------------------------------- Classifier

const BOT = /bot|crawl|spider|slurp|scrape|headless|lighthouse|pagespeed|preview|monitor|uptime|curl\/|wget\/|python-|java\/|java-http|go-http|okhttp|axios\/|node-fetch|undici|httpclient|http-client|postman|insomnia|phantomjs|selenium|playwright|puppeteer|facebookexternalhit|whatsapp\//i;

export const isBot = (ua: string | null) => ua === null || ua.trim() === "" || ua.length < 20 || BOT.test(ua);

export type Agent = { device: string; browser: string; os: string };

export function agent(ua: string | null): Agent {
  const s = (ua ?? "").toLowerCase();
  const has = (x: string) => s.includes(x);
  const os = has("android") ? "Android" : has("iphone") || has("ipad") || has("ipod") ? "iOS" : has("cros") ? "ChromeOS" : has("windows") ? "Windows"
    : has("mac os x") || has("macintosh") ? "macOS" : has("linux") ? "Linux" : "Other";
  const browser = has("edg/") || has("edga/") || has("edgios/") ? "Edge" : has("opr/") || has("opera") ? "Opera" : has("samsungbrowser") ? "Samsung Internet"
    : has("ucbrowser") ? "UC Browser" : has("firefox/") || has("fxios/") ? "Firefox" : has("chrome/") || has("crios/") ? "Chrome" : has("safari/") ? "Safari" : "Other";
  const device = has("ipad") || has("tablet") || (has("android") && !has("mobile")) ? "tablet" : has("mobi") || has("iphone") || has("ipod") ? "mobile"
    : s === "" ? "unknown" : "desktop";
  return { device, browser, os };
}

const SEARCH = new Set(["google", "bing", "duckduckgo", "yahoo", "yandex", "baidu", "ecosia", "brave", "startpage"]);
const SOCIAL = new Set(["facebook", "instagram", "linkedin", "twitter", "x", "t", "youtube", "reddit", "whatsapp", "wa", "telegram", "pinterest", "quora", "threads", "lnkd"]);
const EMAIL = new Set(["mail", "outlook", "gmail"]);

/** Referrer host without "www.", or null when absent, malformed or the site itself. */
export function referrerHost(referrer: string | null, ownHost: string | null): string | null {
  if (referrer === null || referrer.trim() === "") return null;
  const r = referrer.trim();
  // java.net.URI.create refuses these; and a relative reference has no host.
  if (/[\s<>"{}|\\^`]/.test(r) || !/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(r)) return null;
  let host: string;
  try { host = new URL(r).hostname; } catch { return null; }
  if (host === "") return null;
  host = host.toLowerCase();
  if (host.startsWith("www.")) host = host.slice(4);
  if (ownHost !== null && (host === ownHost || host.endsWith("." + ownHost))) return null;
  return host.length > 255 ? host.slice(0, 255) : host;
}

export function source(refHost: string | null, utmSource: string | null, utmMedium: string | null): string {
  const medium = (utmMedium ?? "").toLowerCase();
  if (medium.includes("email") || medium.includes("newsletter")) return "email";
  if (utmSource !== null || medium !== "") {
    if (medium.includes("social")) return "social";
    if (medium.includes("organic")) return "search";
    return "campaign";
  }
  if (refHost === null) return "direct";
  for (const label of refHost.split(".")) {
    if (SEARCH.has(label)) return "search";
    if (SOCIAL.has(label)) return "social";
    if (EMAIL.has(label)) return "email";
  }
  return "referral";
}

/** Two-letter country from a trusted CDN/edge header; nothing is derived from IP addresses. */
export function country(header: string | null): string | null {
  if (header === null) return null;
  const c = header.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : null;
}

/** Normalises a client-supplied path: strips query/fragment, rejects anything that is not a site path. */
export function cleanPath(raw: string | null): string | null {
  if (raw === null) return null;
  let p = raw.replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, "");
  let cut = p.indexOf("?"); if (cut >= 0) p = p.slice(0, cut);
  cut = p.indexOf("#"); if (cut >= 0) p = p.slice(0, cut);
  if (!p.startsWith("/") || p.startsWith("//") || p.length > 512 || /[\x00-\x1F\x7F]/.test(p)) return null;
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
}

export function clip(value: string | null | undefined, max: number): string | null {
  if (value === null || value === undefined) return null;
  const v = value.replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, "").replace(/[\x00-\x1F\x7F]/g, "");
  if (v === "") return null;
  return v.length > max ? v.slice(0, max) : v;
}

// ---------------------------------------------------------------------------------------------------- store

const DEDUPE_WINDOW_MS = 4000;

export type HitContext = {
  visitorKey: string; sessionKey: string; path: string; source: string; referrerHost: string | null;
  utmSource: string | null; utmMedium: string | null; utmCampaign: string | null; agent: Agent; country: string | null;
};

async function ensureSession(database: Db, c: HitContext, now: Date): Promise<{ visitorId: number; sessionId: number }> {
  const existing = await database.one<{ id: number; visitor_id: number }>("SELECT id, visitor_id FROM visitor_sessions WHERE session_key = ?", [c.sessionKey]);
  if (existing) return { visitorId: Number(existing.visitor_id), sessionId: Number(existing.id) };
  await database.update(`INSERT INTO visitors (visitor_key, first_seen_at, last_seen_at, first_source, first_referrer_host, first_utm_campaign) VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE last_seen_at = VALUES(last_seen_at)`, [c.visitorKey, now, now, c.source, c.referrerHost, c.utmCampaign]);
  const visitor = (await database.one<{ id: number; session_count: number }>("SELECT id, session_count FROM visitors WHERE visitor_key = ?", [c.visitorKey]))!;
  const visitorId = Number(visitor.id);
  const returning = num(visitor.session_count) > 0;
  try {
    await database.update(`INSERT INTO visitor_sessions (session_key, visitor_id, started_at, last_seen_at, landing_path, exit_path, source, referrer_host, utm_source, utm_medium,
        utm_campaign, device_type, browser, os, country, is_returning) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [c.sessionKey, visitorId, now, now, c.path, c.path, c.source, c.referrerHost, c.utmSource, c.utmMedium, c.utmCampaign, c.agent.device, c.agent.browser, c.agent.os,
        c.country, returning]);
    await database.update("UPDATE visitors SET session_count = session_count + 1 WHERE id = ?", [visitorId]);
  } catch (e) {
    if (!isDuplicateKey(e)) throw e; // a parallel request created the same session first; use it
  }
  const s = (await database.one<{ id: number; visitor_id: number }>("SELECT id, visitor_id FROM visitor_sessions WHERE session_key = ?", [c.sessionKey]))!;
  return { visitorId: Number(s.visitor_id), sessionId: Number(s.id) };
}

export async function pageView(c: HitContext, now: Date) {
  await tx(async (database) => {
    const ids = await ensureSession(database, c, now);
    const last = await database.one<{ path: string; viewed_at: Date }>("SELECT path, viewed_at FROM page_views WHERE session_id = ? ORDER BY id DESC LIMIT 1", [ids.sessionId]);
    if (last && last.path === c.path && last.viewed_at instanceof Date && last.viewed_at.getTime() > now.getTime() - DEDUPE_WINDOW_MS) return;
    await database.update("INSERT INTO page_views (session_id, visitor_id, path, viewed_at) VALUES (?, ?, ?, ?)", [ids.sessionId, ids.visitorId, c.path, now]);
    await database.update("UPDATE visitor_sessions SET page_views = page_views + 1, exit_path = ?, last_seen_at = ? WHERE id = ?", [c.path, now, ids.sessionId]);
  });
}

export async function engagement(c: HitContext, seconds: number, now: Date) {
  await tx(async (database) => {
    const sessionId = await database.scalar<number>("SELECT id FROM visitor_sessions WHERE session_key = ?", [c.sessionKey]);
    if (sessionId === undefined) return; // engagement never creates a session on its own
    await database.update("UPDATE page_views SET engaged_seconds = LEAST(engaged_seconds + ?, 86400) WHERE session_id = ? AND path = ? ORDER BY id DESC LIMIT 1", [seconds, sessionId, c.path]);
    await database.update("UPDATE visitor_sessions SET engaged_seconds = LEAST(engaged_seconds + ?, 86400), last_seen_at = ? WHERE id = ?", [seconds, now, sessionId]);
  });
}

export async function event(c: HitContext, name: string, conversion: boolean, label: string | null, now: Date) {
  await tx(async (database) => {
    const ids = await ensureSession(database, c, now);
    await database.update("INSERT INTO visitor_events (session_id, visitor_id, event_name, is_conversion, path, label, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [ids.sessionId, ids.visitorId, name, conversion, c.path, label, now]);
    await database.update("UPDATE visitor_sessions SET event_count = event_count + 1, last_seen_at = ? WHERE id = ?", [now, ids.sessionId]);
  });
}

// ---------------------------------------------------------------------------------------------------- reporting

const round1 = (v: number) => Math.round(v * 10) / 10;
const javaRound = (v: number) => Math.floor(v + 0.5);

function formatOffset(min: number): string {
  if (min === 0) return "+00:00";
  const sign = min < 0 ? "-" : "+";
  const a = Math.abs(min);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

export async function summary(days: number, now: Date, offsetMin: number): Promise<Obj> {
  const database = db();
  // "Today" (days = 1) starts at midnight in the business time zone; other ranges are rolling.
  const since = days === 1 ? startOfDayAt(todayAt(offsetMin, now), offsetMin) : new Date(now.getTime() - days * 86_400_000);
  const offset = formatOffset(offsetMin);
  const out: Obj = { range: { days, from: instant(since), to: instant(now), timezoneOffset: offset } };

  const t = (await database.one<Obj>(`SELECT COUNT(*) sessions, COUNT(DISTINCT visitor_id) visitors, COALESCE(SUM(page_views), 0) page_views,
      COALESCE(AVG(GREATEST(engaged_seconds, TIMESTAMPDIFF(SECOND, started_at, last_seen_at))), 0) avg_seconds,
      COALESCE(SUM(page_views <= 1 AND event_count = 0), 0) bounces,
      COUNT(DISTINCT CASE WHEN is_returning THEN visitor_id END) returning_visitors
    FROM visitor_sessions WHERE started_at >= ?`, [since]))!;
  const sessions = num(t.sessions);
  const newVisitors = num(await database.scalar("SELECT COUNT(*) FROM visitors WHERE first_seen_at >= ?", [since]));
  const conv = (await database.one<Obj>("SELECT COUNT(*) total, COUNT(DISTINCT session_id) sessions FROM visitor_events WHERE is_conversion = TRUE AND occurred_at >= ?", [since]))!;
  out.totals = {
    visitors: num(t.visitors), newVisitors, returningVisitors: num(t.returning_visitors), sessions, pageViews: num(t.page_views),
    avgSessionSeconds: javaRound(num(t.avg_seconds)),
    pagesPerSession: sessions === 0 ? 0.0 : round1(num(t.page_views) / sessions),
    bounceRate: sessions === 0 ? 0.0 : round1((100 * num(t.bounces)) / sessions),
    conversions: num(conv.total), conversionRate: sessions === 0 ? 0.0 : round1((100 * num(conv.sessions)) / sessions),
  };

  const dayStart = startOfDayAt(todayAt(offsetMin, now), offsetMin);
  const p = (await database.one<Obj>(`SELECT COUNT(DISTINCT CASE WHEN last_seen_at >= ? THEN visitor_id END) today,
      COUNT(DISTINCT CASE WHEN last_seen_at >= ? THEN visitor_id END) week, COUNT(DISTINCT visitor_id) month
    FROM visitor_sessions WHERE last_seen_at >= ?`, [dayStart, new Date(now.getTime() - 7 * 86_400_000), new Date(now.getTime() - 30 * 86_400_000)]))!;
  out.periods = { today: num(p.today), last7Days: num(p.week), last30Days: num(p.month) };

  out.series = await series(database, days, since, now, offsetMin, offset);
  out.topPages = (await database.query<Obj>("SELECT path, COUNT(*) views, COUNT(DISTINCT visitor_id) visitors, ROUND(AVG(engaged_seconds)) avg_seconds FROM page_views WHERE viewed_at >= ? GROUP BY path ORDER BY views DESC, path LIMIT 12", [since]))
    .map((r) => ({ path: r.path, views: num(r.views), visitors: num(r.visitors), avgSeconds: num(r.avg_seconds) }));
  out.topProjects = (await database.query<Obj>("SELECT path, COUNT(*) views, COUNT(DISTINCT visitor_id) visitors FROM page_views WHERE viewed_at >= ? AND path LIKE '/projects/%' GROUP BY path ORDER BY views DESC, path LIMIT 8", [since]))
    .map((r) => ({ path: r.path, views: num(r.views), visitors: num(r.visitors) }));
  out.landingPages = await grouped(database, "landing_path", since, 8);
  out.sources = await grouped(database, "source", since, 8);
  out.referrers = (await database.query<Obj>("SELECT referrer_host, COUNT(*) c FROM visitor_sessions WHERE started_at >= ? AND referrer_host IS NOT NULL GROUP BY referrer_host ORDER BY c DESC, referrer_host LIMIT 10", [since]))
    .map((r) => ({ label: r.referrer_host, count: num(r.c) }));
  out.campaigns = (await database.query<Obj>("SELECT utm_campaign, MAX(utm_source) src, COUNT(*) c FROM visitor_sessions WHERE started_at >= ? AND utm_campaign IS NOT NULL GROUP BY utm_campaign ORDER BY c DESC, utm_campaign LIMIT 10", [since]))
    .map((r) => ({ label: r.utm_campaign, source: r.src, count: num(r.c) }));
  out.devices = await grouped(database, "device_type", since, 4);
  out.browsers = await grouped(database, "browser", since, 8);
  out.operatingSystems = await grouped(database, "os", since, 8);
  out.countries = (await database.query<Obj>("SELECT country, COUNT(*) c FROM visitor_sessions WHERE started_at >= ? AND country IS NOT NULL GROUP BY country ORDER BY c DESC, country LIMIT 12", [since]))
    .map((r) => ({ label: r.country, count: num(r.c) }));
  out.conversions = await events(database, true, since);
  out.interactions = await events(database, false, since);
  out.categories = (await database.query<Obj>("SELECT label, COUNT(DISTINCT session_id) c FROM visitor_events WHERE event_name = 'category_view' AND label IS NOT NULL AND occurred_at >= ? GROUP BY label ORDER BY c DESC LIMIT 12", [since]))
    .map((r) => ({ label: r.label, count: num(r.c) }));
  const funnel: Record<string, number> = { request_form_open: 0, request_form_start: 0, custom_request_submit: 0 };
  for (const r of await database.query<Obj>("SELECT event_name, COUNT(DISTINCT session_id) n FROM visitor_events WHERE event_name IN ('request_form_open','request_form_start','custom_request_submit') AND occurred_at >= ? GROUP BY event_name", [since]))
    funnel[String(r.event_name)] = num(r.n);
  out.funnel = funnel;
  return out;
}

async function series(database: Db, days: number, since: Date, now: Date, offsetMin: number, offset: string): Promise<Obj[]> {
  const monthly = days > 120;
  const fmt = monthly ? "%Y-%m" : "%Y-%m-%d";
  const buckets = new Map<string, Obj>();
  const start = isoDate(new Date(since.getTime() + offsetMin * 60_000)), end = isoDate(new Date(now.getTime() + offsetMin * 60_000));
  for (let d = start; d <= end; d = monthly ? `${addDays(`${d.slice(0, 7)}-01`, 32).slice(0, 7)}-01` : addDays(d, 1)) {
    const key = monthly ? d.slice(0, 7) : d;
    buckets.set(key, { bucket: key, visitors: 0, sessions: 0, pageViews: 0 });
  }
  for (const r of await database.query<Obj>(`SELECT DATE_FORMAT(CONVERT_TZ(started_at, '+00:00', ?), ?) b, COUNT(DISTINCT visitor_id) v, COUNT(*) s, COALESCE(SUM(page_views), 0) p
      FROM visitor_sessions WHERE started_at >= ? GROUP BY b ORDER BY b`, [offset, fmt, since])) {
    const bucket = buckets.get(String(r.b));
    if (bucket) { bucket.visitors = num(r.v); bucket.sessions = num(r.s); bucket.pageViews = num(r.p); }
  }
  return [...buckets.values()];
}

const GROUP_COLUMNS = new Set(["landing_path", "source", "device_type", "browser", "os"]);

/** column is always one of a fixed set of literals, never user input. */
async function grouped(database: Db, column: string, since: Date, limit: number): Promise<Obj[]> {
  if (!GROUP_COLUMNS.has(column)) throw new Error("unexpected column");
  return (await database.query<Obj>(`SELECT ${column} AS label, COUNT(*) c FROM visitor_sessions WHERE started_at >= ? GROUP BY ${column} ORDER BY c DESC, ${column} LIMIT ${Number(limit)}`, [since]))
    .map((r) => ({ label: r.label, count: num(r.c) }));
}

async function events(database: Db, conversion: boolean, since: Date): Promise<Obj[]> {
  return (await database.query<Obj>("SELECT event_name, COUNT(*) c, COUNT(DISTINCT session_id) s FROM visitor_events WHERE is_conversion = ? AND occurred_at >= ? GROUP BY event_name ORDER BY c DESC, event_name", [conversion, since]))
    .map((r) => ({ label: r.event_name, count: num(r.c), sessions: num(r.s) }));
}

export async function live(now: Date): Promise<Obj> {
  const since = new Date(now.getTime() - 5 * 60_000);
  const database = db();
  const sessions = (await database.query<Obj>("SELECT exit_path, landing_path, device_type, browser, country, source, page_views, started_at, last_seen_at FROM visitor_sessions WHERE last_seen_at >= ? ORDER BY last_seen_at DESC LIMIT 50", [since]))
    .map((r) => ({ currentPage: r.exit_path, landingPage: r.landing_path, device: r.device_type, browser: r.browser, country: r.country ?? "", source: r.source,
      pageViews: num(r.page_views), startedAt: instant(r.started_at as Date), lastSeenAt: instant(r.last_seen_at as Date) }));
  const active = num(await database.scalar("SELECT COUNT(*) FROM visitor_sessions WHERE last_seen_at >= ?", [since]));
  return { activeSessions: active, windowMinutes: 5, sessions };
}

/** Deletes analytics older than the cutoff in batches, stopping early when the time budget is used. */
export async function purgeOlderThan(cutoff: Date, deadline = Number.POSITIVE_INFINITY): Promise<number> {
  let total = 0;
  for (const sql of ["DELETE FROM visitor_events WHERE occurred_at < ? LIMIT 5000", "DELETE FROM page_views WHERE viewed_at < ? LIMIT 5000",
    "DELETE FROM visitor_sessions WHERE last_seen_at < ? LIMIT 5000", "DELETE FROM visitors WHERE last_seen_at < ? LIMIT 5000"]) {
    let n: number;
    do {
      if (Date.now() > deadline) return total;
      n = (await db().update(sql, [cutoff])).affectedRows;
      total += n;
    } while (n === 5000);
  }
  return total;
}
