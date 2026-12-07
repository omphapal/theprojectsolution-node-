import { config } from "../config/env";
import { db } from "../database/pool";
import type { Ctx } from "../http/context";
import { BodyError } from "../http/errors";
import { authorities, findByUsername, isActive } from "../repositories/adminUsers";
import { invalidateSession, loadSession } from "../services/sessions";
import { randomUrlToken, safeEqual } from "../utils/text";

/**
 * The Spring Security chain (SecurityConfig + ActiveAdminFilter), in the same order:
 *   1. CSRF: every state-changing request needs header X-XSRF-TOKEN equal to the XSRF-TOKEN cookie
 *      (Spring's CookieCsrfTokenRepository, readable by the site's own script). The anonymous analytics beacon is exempt.
 *      Added here: a request whose Origin header names another site is refused as well.
 *   2. Active admin: the session's account is re-read on every request; disabled/removed accounts and sessions older
 *      than ADMIN_SESSION_MAX_AGE are ended (401); a changed role takes effect immediately.
 *   3. Authorization by path (the requestMatchers list, first match wins).
 */

export const CSRF_COOKIE = "XSRF-TOKEN";
export const CSRF_HEADER = "x-xsrf-token";
const SAFE = new Set(["GET", "HEAD", "OPTIONS", "TRACE"]);
const CSRF_EXEMPT = new Set(["/analytics/events"]);
/** Server-to-server calls with their own secret (X-Cron-Key); no browser cookies are involved. */
const csrfExempt = (path: string) => CSRF_EXEMPT.has(path) || path === "/internal/cron" || path.startsWith("/internal/cron/");

function json401(message: string) { return new BodyError(401, { status: 401, error: "Unauthorized", message }); }
function json403(message: string) { return new BodyError(403, { status: 403, error: "Forbidden", message }); }
const CSRF_MESSAGE = "The request was refused. Reload the page and try again.";

export function csrfCookie(ctx: Ctx, token: string) {
  ctx.setCookie(CSRF_COOKIE, token, { path: "/", sameSite: "Lax", secure: config().session.secureCookie, httpOnly: false });
}

/** The current CSRF token, creating (and setting) one when the browser has none. */
export function csrfToken(ctx: Ctx): string {
  const existing = ctx.cookies.get(CSRF_COOKIE);
  if (existing && existing.length >= 16 && existing.length <= 200) return existing;
  const token = randomUrlToken(32);
  csrfCookie(ctx, token);
  ctx.cookies.set(CSRF_COOKIE, token);
  return token;
}

/** A fresh token after sign-in, so a token planted before sign-in cannot be reused. */
export function rotateCsrf(ctx: Ctx) {
  const token = randomUrlToken(32);
  csrfCookie(ctx, token);
  ctx.cookies.set(CSRF_COOKIE, token);
}

function allowedOrigins(): Set<string> {
  const c = config();
  const out = new Set<string>(c.allowedOrigins);
  try {
    const u = new URL(c.frontendUrl);
    out.add(u.origin);
    const twin = u.hostname.startsWith("www.") ? u.hostname.slice(4) : `www.${u.hostname}`;
    out.add(`${u.protocol}//${twin}${u.port ? `:${u.port}` : ""}`);
  } catch { /* invalid FRONTEND_URL: only ALLOWED_ORIGINS */ }
  return out;
}

export function checkCsrf(ctx: Ctx) {
  if (SAFE.has(ctx.method) || csrfExempt(ctx.path)) return;
  const origin = ctx.header("origin");
  if (origin && origin !== "null") {
    const own = new URL(ctx.req.url).origin;
    const host = ctx.header("x-forwarded-host") ?? ctx.header("host");
    const proto = ctx.header("x-forwarded-proto") ?? new URL(ctx.req.url).protocol.replace(":", "");
    const sameHost = host ? origin === `${proto}://${host}` : false;
    if (origin !== own && !sameHost && !allowedOrigins().has(origin)) throw json403(CSRF_MESSAGE);
  }
  const header = ctx.header(CSRF_HEADER);
  const cookie = ctx.cookies.get(CSRF_COOKIE);
  if (!cookie) csrfToken(ctx); // like Spring: a token is issued with the refusal, so a reload can succeed
  if (!header || !cookie || !safeEqual(header, cookie)) throw json403(CSRF_MESSAGE);
}

/** Loads the session and its admin (ActiveAdminFilter). */
export async function authenticate(ctx: Ctx) {
  const session = await loadSession(ctx);
  ctx.session = session;
  if (!session || !session.username) return;
  const account = await findByUsername(db(), session.username);
  const expired = Date.now() - session.createdAt.getTime() > config().session.maxAgeMs;
  if (!account || !isActive(account) || expired) {
    await invalidateSession(ctx);
    throw json401("Your session has ended. Sign in again.");
  }
  ctx.principal = { username: account.username, role: account.role, roles: authorities(account.role) };
}

const PERMIT_ALL = new Set(["/auth/login", "/auth/csrf", "/auth/options", "/auth/google/start", "/auth/google/callback", "/enquiries", "/requests/custom",
  "/analytics/events", "/leads/interest", "/leads/catalogue", "/leads/custom", "/leads/me", "/leads/forget", "/leads/activity", "/github/inspect"]);
const PUBLIC_GET_EXACT = new Set(["/projects", "/domains", "/branches", "/degrees", "/project-types", "/technologies", "/faqs", "/testimonials", "/articles", "/actuator/health"]);
/** "/x/**" also matches "/x" (Spring PathPattern). */
const under = (path: string, prefix: string) => path === prefix || path.startsWith(prefix + "/");

/** What the path requires: null = anyone; otherwise the roles of which one is needed ([] = any signed-in admin). */
export function requiredRoles(method: string, path: string): string[] | null {
  if (PERMIT_ALL.has(path)) return null;
  const get = method === "GET" || method === "HEAD";
  if (get && under(path, "/media")) return null;
  if (method === "POST" && path === "/catalogue/recommend") return null;
  if (get && under(path, "/catalogue")) return null;
  if (get && (PUBLIC_GET_EXACT.has(path) || under(path, "/projects") || under(path, "/content")
    // Published articles are public. The Java matcher listed only "/articles", which made /articles/{slug} answer 401
    // to visitors although the controller returns published articles only; fixed here (see SPRING_TO_NODE_MIGRATION_MAP).
    || under(path, "/articles"))) return null;
  if (under(path, "/admin/accounts")) return ["ROLE_OWNER"];
  if (under(path, "/admin/developer") || path === "/admin/account/password") return ["ROLE_ADMIN", "ROLE_DEVELOPER"];
  if (under(path, "/admin")) return ["ROLE_ADMIN"];
  if (path === "/internal/cron" || under(path, "/internal/cron")) return null; // protected by CRON_SECRET in the handler
  return [];
}

export function authorize(ctx: Ctx) {
  const need = requiredRoles(ctx.method, ctx.path);
  if (need === null) return;
  if (!ctx.principal) throw json401("Sign in to continue.");
  if (need.length > 0 && !need.some((r) => ctx.principal!.roles.includes(r))) throw json403("Your account does not have permission for this.");
}
