import { BlockList, isIP } from "node:net";
import { config } from "../config/env";
import { db, num } from "../database/pool";
import type { Ctx } from "../http/context";
import { BodyError } from "../http/errors";

/**
 * Fixed-window rate limits for the public write endpoints (RateLimitFilter), with the same rules and limits.
 *
 * Difference from the Java filter (documented in docs/NODE_BACKEND_ARCHITECTURE.md): counters and the 24-hour log of
 * refused requests live in MySQL (rate_limit_hits, security_events) instead of JVM memory, because Hostinger runs the
 * site as several short-lived processes. Windows are aligned to the clock (e.g. 00:00–00:05) rather than starting
 * at a client's first request. If the database cannot be reached the request is let through (and logged).
 */

export type Rule = { name: string; method: string; path: string; limit: number; windowSeconds: number };

export const RULES: Rule[] = [
  { name: "login", method: "POST", path: "/auth/login", limit: 10, windowSeconds: 300 },
  { name: "google-login", method: "GET", path: "/auth/google/callback", limit: 20, windowSeconds: 300 },
  { name: "enquiry", method: "POST", path: "/enquiries", limit: 8, windowSeconds: 3600 },
  { name: "custom", method: "POST", path: "/requests/custom", limit: 5, windowSeconds: 3600 },
  { name: "analytics", method: "POST", path: "/analytics/events", limit: 300, windowSeconds: 300 },
  { name: "interest", method: "POST", path: "/leads/interest", limit: 30, windowSeconds: 3600 },
  { name: "catalogue-unlock", method: "POST", path: "/leads/catalogue", limit: 20, windowSeconds: 3600 },
  { name: "custom-wizard", method: "POST", path: "/leads/custom", limit: 6, windowSeconds: 3600 },
  { name: "activity-choice", method: "POST", path: "/leads/activity", limit: 20, windowSeconds: 3600 },
  { name: "recommend", method: "POST", path: "/catalogue/recommend", limit: 60, windowSeconds: 300 },
  { name: "catalogue-list", method: "GET", path: "/catalogue/projects", limit: 240, windowSeconds: 300 },
  { name: "github", method: "POST", path: "/github/inspect", limit: 20, windowSeconds: 3600 },
];

/** "login=5/300,enquiry=4/3600". Unknown rule names are a configuration error (startup failed in Java). */
export function applyOverrides(overrides: string, rules = RULES): Rule[] {
  const custom = new Map<string, [number, number]>();
  for (const part of overrides.split(",")) {
    const p = part.trim();
    if (!p) continue;
    const kv = p.split("=");
    const lw = kv.length === 2 ? kv[1].split("/") : [];
    if (lw.length !== 2 || !/^\s*\d+\s*$/.test(lw[0]) || !/^\s*\d+\s*$/.test(lw[1])) throw new Error(`RATE_LIMIT_OVERRIDES: use rule=requests/seconds, got '${p}'`);
    custom.set(kv[0].trim(), [Number(lw[0]), Number(lw[1])]);
  }
  for (const name of custom.keys()) if (!rules.some((r) => r.name === name)) throw new Error(`RATE_LIMIT_OVERRIDES: unknown rule '${name}'`);
  return rules.map((r) => (custom.has(r.name) ? { ...r, limit: custom.get(r.name)![0], windowSeconds: custom.get(r.name)![1] } : r));
}

const KEY = Symbol.for("tps.backend.ratelimit");
type State = { rules: Rule[]; trusted: BlockList; lastSweep: number; startedAt: Date };
type G = typeof globalThis & { [KEY]?: State };

function state(): State {
  const g = globalThis as G;
  if (!g[KEY]) {
    const c = config().rateLimit;
    g[KEY] = { rules: applyOverrides(c.overrides), trusted: blockList(c.trustedProxies), lastSweep: 0, startedAt: new Date() };
  }
  return g[KEY]!;
}

export function resetRateLimitState() { (globalThis as G)[KEY] = undefined; }

function blockList(spec: string): BlockList {
  const list = new BlockList();
  for (const raw of spec.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [addr, bits] = raw.split("/");
    const literal = normalise(addr);
    const family = literal ? isIP(literal) : 0;
    if (!literal || !family) throw new Error(`TRUSTED_PROXIES: not an IP address or CIDR range: ${raw}`);
    const type = family === 6 ? "ipv6" : "ipv4";
    const prefix = bits === undefined ? (family === 6 ? 128 : 32) : Number(bits);
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > (family === 6 ? 128 : 32)) throw new Error(`TRUSTED_PROXIES: bad prefix length in ${raw}`);
    list.addSubnet(literal, prefix, type);
  }
  return list;
}

/** A literal IPv4/IPv6 address (brackets and zone removed), or null. Never resolves names. */
export function normalise(address: string | null | undefined): string | null {
  if (!address) return null;
  let a = address.trim();
  if (a.startsWith("[") && a.includes("]")) a = a.slice(1, a.indexOf("]"));
  const zone = a.indexOf("%");
  if (zone > 0) a = a.slice(0, zone);
  if (!/^[0-9A-Fa-f:.]{2,45}$/.test(a)) return null;
  if (isIP(a)) return a.toLowerCase();
  // "1.2.3.4:5678" (IPv4 with a port)
  const v4port = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(a);
  return v4port && isIP(v4port[1]) ? v4port[1] : null;
}

function trusted(address: string, list: BlockList): boolean {
  const family = isIP(address);
  if (!family) return false;
  if (list.check(address, family === 6 ? "ipv6" : "ipv4")) return true;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
  return !!mapped && list.check(mapped[1], "ipv4");
}

/**
 * The client address. Route handlers cannot see the TCP peer, which on Hostinger is always the platform's proxy, so
 * the address comes from X-Forwarded-For: the right-most entry that is not a trusted proxy. Left-most entries are
 * client-controlled and ignored. Anything that is not a literal IP falls back to X-Real-IP, then "unknown".
 */
export function clientAddress(headers: Headers, list = state().trusted): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const hops = xff.split(",");
    for (let i = hops.length - 1; i >= 0; i--) {
      const hop = hops[i].trim();
      if (!hop) continue;
      const ip = normalise(hop);
      if (!ip) break;
      if (trusted(ip, list)) continue;
      return ip;
    }
  }
  const real = normalise(headers.get("x-real-ip"));
  return real ?? "unknown";
}

/** IPv4 → a.b.c.0/24, IPv6 → first 48 bits; anything else → "unknown". */
export function network(address: string): string {
  const ip = normalise(address);
  if (!ip) return "unknown";
  if (isIP(ip) === 4) { const p = ip.split("."); return `${Number(p[0])}.${Number(p[1])}.${Number(p[2])}.0/24`; }
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return network(mapped[1]);
  const groups = expandV6(ip);
  return `${groups[0].toString(16)}:${groups[1].toString(16)}:${groups[2].toString(16)}::/48`;
}

function expandV6(ip: string): number[] {
  const [head, tail] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined && tail !== "" ? tail.split(":") : [];
  const fill = new Array(Math.max(0, 8 - h.length - t.length)).fill("0");
  return [...h, ...(ip.includes("::") ? fill : []), ...t].slice(0, 8).map((x) => parseInt(x || "0", 16));
}

export function matchRule(method: string, path: string): Rule | null {
  return state().rules.find((r) => r.method === method && r.path === path) ?? null;
}

/** Throws a 429 when the client is over the rule's limit. */
export async function enforceRateLimit(ctx: Ctx): Promise<void> {
  if (!config().rateLimit.enabled) return;
  const rule = matchRule(ctx.method, ctx.path);
  if (!rule) return;
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % rule.windowSeconds);
  let hits: number;
  try {
    await sweep(now);
    const r = await db().update(
      "INSERT INTO rate_limit_hits (rule, client, window_start, hits) VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE hits = LAST_INSERT_ID(hits + 1)",
      [rule.name, ctx.clientIp.slice(0, 64), windowStart]);
    hits = r.insertId > 0 ? r.insertId : 1;
  } catch (e) {
    console.warn("[rate-limit] counter unavailable, request allowed:", (e as Error).message);
    return;
  }
  if (hits <= rule.limit) return;
  try {
    await db().update("INSERT INTO security_events (rule, path, network) VALUES (?, ?, ?)", [rule.name, rule.path, network(ctx.clientIp)]);
  } catch { /* the refusal itself still applies */ }
  const retry = Math.max(1, windowStart + rule.windowSeconds - now);
  throw new BodyError(429, {
    status: 429, error: "Too Many Requests",
    message: `Too many requests. Please wait ${retry >= 120 ? `${Math.floor(retry / 60)} minutes` : `${retry} seconds`} and try again.`,
  }, { "Retry-After": String(retry) });
}

async function sweep(now: number) {
  const s = state();
  if (now - s.lastSweep < 60) return;
  s.lastSweep = now;
  await db().update("DELETE FROM rate_limit_hits WHERE window_start < ?", [now - 7200]);
  await db().update("DELETE FROM security_events WHERE occurred_at < ?", [new Date(Date.now() - 24 * 3_600_000)]);
}

export type SecurityEvent = { at: string; rule: string; path: string; network: string };

/** Refused requests from the last 24 hours, newest first (capped at 1000). */
export async function recentEvents(): Promise<SecurityEvent[]> {
  const rows = await db().query<{ occurred_at: Date; rule: string; path: string; network: string }>(
    "SELECT occurred_at, rule, path, network FROM security_events WHERE occurred_at > ? ORDER BY occurred_at DESC, id DESC LIMIT 1000",
    [new Date(Date.now() - 24 * 3_600_000)]);
  return rows.map((r) => ({ at: r.occurred_at.toISOString(), rule: r.rule, path: r.path, network: r.network }));
}

/** Dashboard summary (RateLimitFilter.summary). */
export async function rateLimitSummary(): Promise<Record<string, unknown>> {
  const s = state();
  const day = await recentEvents();
  const hourAgo = Date.now() - 3_600_000;
  const byRule: Record<string, number> = {}, byNetwork: Record<string, number> = {};
  let lastHour = 0;
  for (const e of day) {
    byRule[e.rule] = (byRule[e.rule] ?? 0) + 1;
    byNetwork[e.network] = (byNetwork[e.network] ?? 0) + 1;
    if (Date.parse(e.at) > hourAgo) lastHour++;
  }
  const top = Object.entries(byNetwork).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([network, refused]) => ({ network, refused }));
  const sinceStart: Record<string, number> = {};
  const rows = await db().query<{ rule: string; n: number }>("SELECT rule, COUNT(*) AS n FROM security_events WHERE occurred_at >= ? GROUP BY rule", [s.startedAt]);
  for (const r of rows) sinceStart[r.rule] = num(r.n);
  return {
    enabled: config().rateLimit.enabled, refusedLastHour: lastHour, refused24h: day.length, byRule, topNetworks: top,
    since: s.startedAt.toISOString(), refusedSinceStart: sinceStart,
    limits: s.rules.map((r) => ({ rule: r.name, method: r.method, path: r.path, limit: r.limit, windowSeconds: r.windowSeconds })),
  };
}
