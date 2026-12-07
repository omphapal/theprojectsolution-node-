import { config } from "../config/env";
import { db, type Db } from "../database/pool";
import type { Ctx } from "../http/context";
import { parseObject, randomUrlToken, sha256Hex } from "../utils/text";

/**
 * Admin sessions stored in MySQL (admin_sessions), replacing the servlet HttpSession that Spring Security used.
 *
 *  - The cookie (TPS_SESSION) holds 32 random bytes; only their SHA-256 is stored.
 *  - HttpOnly, SameSite=Lax, Secure in production, no Max-Age (a browser-session cookie, like JSESSIONID).
 *  - Idle timeout SESSION_TIMEOUT (default 30 minutes); absolute lifetime ADMIN_SESSION_MAX_AGE (default 12 hours)
 *    is enforced by the active-admin check. Sign-in always starts a new session (no fixation).
 */

export const SESSION_COOKIE = "TPS_SESSION";

export type AdminSession = {
  idHash: string;
  username: string | null;
  data: Record<string, unknown>;
  createdAt: Date;
  lastSeenAt: Date;
};

function cookieOptions(maxAgeSeconds?: number) {
  return { httpOnly: true, secure: config().session.secureCookie, sameSite: "Lax" as const, path: "/", maxAgeSeconds };
}

/** The live session of this request, or null. Touches last_seen_at at most once a minute. */
export async function loadSession(ctx: Ctx, database: Db = db()): Promise<AdminSession | null> {
  const token = ctx.cookies.get(SESSION_COOKIE);
  if (!token || token.length < 20 || token.length > 100) return null;
  const idHash = sha256Hex(token);
  const row = await database.one<{ username: string | null; data_json: string; created_at: Date; last_seen_at: Date }>(
    "SELECT username, data_json, created_at, last_seen_at FROM admin_sessions WHERE id_hash = ?", [idHash]);
  if (!row) return null;
  const idleMs = config().session.idleMs;
  if (Date.now() - row.last_seen_at.getTime() > idleMs) {
    await database.update("DELETE FROM admin_sessions WHERE id_hash = ?", [idHash]);
    return null;
  }
  if (Date.now() - row.last_seen_at.getTime() > 60_000)
    await database.update("UPDATE admin_sessions SET last_seen_at = CURRENT_TIMESTAMP(6) WHERE id_hash = ?", [idHash]);
  return { idHash, username: row.username, data: parseObject(row.data_json), createdAt: row.created_at, lastSeenAt: row.last_seen_at };
}

/** Starts a new session (any previous one of this request is ended first) and sets its cookie. */
export async function createSession(ctx: Ctx, username: string | null, data: Record<string, unknown> = {}, database: Db = db()): Promise<AdminSession> {
  if (ctx.session) await database.update("DELETE FROM admin_sessions WHERE id_hash = ?", [ctx.session.idHash]);
  const token = randomUrlToken(32);
  const idHash = sha256Hex(token);
  await database.update("INSERT INTO admin_sessions (id_hash, username, data_json) VALUES (?, ?, ?)", [idHash, username, JSON.stringify(data)]);
  ctx.setCookieOnSuccess(SESSION_COOKIE, token, cookieOptions());
  const now = new Date();
  ctx.session = { idHash, username, data, createdAt: now, lastSeenAt: now };
  return ctx.session;
}

export async function saveSessionData(session: AdminSession, database: Db = db()) {
  await database.update("UPDATE admin_sessions SET data_json = ? WHERE id_hash = ?", [JSON.stringify(session.data), session.idHash]);
}

/** Ends the session and clears its cookie. */
export async function invalidateSession(ctx: Ctx, database: Db = db()) {
  if (ctx.session) await database.update("DELETE FROM admin_sessions WHERE id_hash = ?", [ctx.session.idHash]);
  ctx.session = null;
  ctx.principal = null;
  if (ctx.cookies.has(SESSION_COOKIE)) ctx.setCookie(SESSION_COOKIE, "", cookieOptions(0));
}

/** Ends every session of an account (used when the owner disables or removes it). */
export async function endSessionsOf(username: string, database: Db = db()) {
  await database.update("DELETE FROM admin_sessions WHERE username = ?", [username]);
}

/** Sessions idle longer than the timeout, or older than the absolute limit. Called by the retention job. */
export async function purgeExpiredSessions(database: Db = db()): Promise<number> {
  const c = config().session;
  const r = await database.update("DELETE FROM admin_sessions WHERE last_seen_at < ? OR created_at < ?",
    [new Date(Date.now() - c.idleMs), new Date(Date.now() - c.maxAgeMs)]);
  return r.affectedRows;
}
