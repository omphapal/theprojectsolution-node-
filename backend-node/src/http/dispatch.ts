import { config } from "../config/env";
import { isIntegrityViolation } from "../database/pool";
import { enforceRateLimit, clientAddress } from "../middleware/rateLimit";
import { authenticate, authorize, checkCsrf } from "../middleware/security";
import { enforceTurnstile } from "../middleware/turnstile";
import { buildRouter } from "../routes";
import { ensureStartup } from "../services/startup";
import { Ctx, Res } from "./context";
import { BadMultipart, BodyError, HttpError, TooLarge, TypeMismatch, Unreadable, ValidationError, errorBody } from "./errors";
import type { Router } from "./router";
import { toJson } from "../utils/text";

/**
 * The API entry point. A Next.js Route Handler passes the request and the path below the API prefix
 * (/backend/... or /api/v1/...), e.g. "/catalogue/projects". The steps follow the Spring Boot filter chain:
 *
 *   rate limit → Turnstile → CSRF → active admin (session) → role rules → route (404/405) → controller → error mapping
 *
 * Errors become the same JSON bodies ApiExceptionHandler and SecurityConfig produced.
 */

const KEY = Symbol.for("tps.backend.router");
type G = typeof globalThis & { [KEY]?: Router };

function router(): Router {
  const g = globalThis as G;
  g[KEY] ??= buildRouter();
  return g[KEY]!;
}


const NO_STORE = "no-cache, no-store, max-age=0, must-revalidate";

function normalisePath(raw: string): string {
  let p = raw.startsWith("/") ? raw : `/${raw}`;
  p = p.replace(/\/{2,}/g, "/");
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
}

function finish(ctx: Ctx, status: number, body: BodyInit | null, headers: Headers): Response {
  // Spring Security's default headers, unless the controller chose a cache policy itself.
  if (!headers.has("cache-control")) { headers.set("Cache-Control", NO_STORE); headers.set("Pragma", "no-cache"); headers.set("Expires", "0"); }
  headers.set("X-Content-Type-Options", "nosniff");
  if (!headers.has("x-frame-options")) headers.set("X-Frame-Options", "DENY");
  ctx.responseHeaders.forEach((v, k) => { if (!headers.has(k)) headers.set(k, v); });
  for (const c of ctx.responseCookies) headers.append("Set-Cookie", c);
  if (status < 400) for (const c of ctx.successCookies) headers.append("Set-Cookie", c);
  const noBody = ctx.method === "HEAD" || status === 204 || status === 304;
  return new Response(noBody ? null : body, { status, headers });
}

function json(ctx: Ctx, status: number, body: unknown, extra: Record<string, string> = {}): Response {
  const headers = new Headers(extra);
  headers.set("Content-Type", "application/json");
  return finish(ctx, status, toJson(body), headers);
}

function errorResponse(ctx: Ctx, status: number, message: string, extraBody?: Record<string, unknown>, extraHeaders?: Record<string, string>): Response {
  const body = errorBody(status, message, ctx.path, ctx.header("x-request-id"));
  if (extraBody) Object.assign(body, extraBody);
  return json(ctx, status, body, extraHeaders);
}

/** Turns a thrown value into the Spring-shaped answer. */
export function mapError(ctx: Ctx, e: unknown): Response {
  if (e instanceof BodyError) return json(ctx, e.status, e.body, e.headers);
  if (e instanceof HttpError) return errorResponse(ctx, e.status, e.message, e.extra);
  if (e instanceof ValidationError) return errorResponse(ctx, 400, "Request validation failed", { fields: e.fields });
  if (e instanceof TypeMismatch) return errorResponse(ctx, 400, e.message);
  if (e instanceof Unreadable) return errorResponse(ctx, 400, e.message);
  if (e instanceof TooLarge) return errorResponse(ctx, 413, "An attached file is larger than the allowed size. Remove it or attach a smaller version.");
  if (e instanceof BadMultipart) return errorResponse(ctx, 400, "The upload was incomplete or malformed. Please try again.");
  if (isIntegrityViolation(e)) return errorResponse(ctx, 409, "The change conflicts with an existing record or relationship");
  console.error(`[api] unhandled error requestId=${ctx.header("x-request-id") ?? "-"} ${ctx.method} /api${ctx.path}`, e);
  return errorResponse(ctx, 500, "The request could not be completed");
}

/** Serialises what a handler returned: Response (files), Res (status/headers), a value (200 JSON) or nothing. */
function toResponse(ctx: Ctx, out: unknown): Response {
  if (out instanceof Response) {
    const headers = new Headers(out.headers);
    return finish(ctx, out.status, out.body, headers);
  }
  if (out instanceof Res) {
    if (out.body === undefined || out.body === null) return finish(ctx, out.status, null, new Headers(out.headers));
    if (typeof out.body === "string" || out.body instanceof Uint8Array || out.body instanceof ReadableStream) {
      return finish(ctx, out.status, out.body as BodyInit, new Headers(out.headers));
    }
    return json(ctx, out.status, out.body, out.headers);
  }
  if (out === undefined) return finish(ctx, 200, null, new Headers());
  return json(ctx, 200, out);
}

/**
 * internal: the request comes from this server's own page rendering (src/instrumentation.ts bridge), not from a
 * browser. It is not reachable over HTTP. Such requests carry no client address, so per-client rate limits would put
 * every visitor's page render in one shared bucket; they are skipped (the visitor's own browser calls still count).
 */
export async function dispatch(req: Request, rawPath: string, opts: { internal?: boolean } = {}): Promise<Response> {
  const ctx = new Ctx(req, normalisePath(rawPath));
  try {
    ctx.clientIp = clientAddress(req.headers);

    // Body size: refuse oversized uploads before reading them (Spring: multipart max-request-size).
    const length = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(length) && length > config().uploads.maxRequestMb * 1024 * 1024) {
      const multipart = (req.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/");
      if (multipart) throw new TooLarge();
      return errorResponse(ctx, 413, "Content Too Large");
    }

    await ensureStartup();
    if (!opts.internal) await enforceRateLimit(ctx);
    await enforceTurnstile(ctx);
    checkCsrf(ctx);
    await authenticate(ctx);
    authorize(ctx);

    const found = router().resolve(ctx.method, ctx.path);
    if (found === null) return errorResponse(ctx, 404, "Not Found");
    if (found === "method") return errorResponse(ctx, 405, "Method Not Allowed");
    ctx.params = found.params;
    const response = toResponse(ctx, await found.handler(ctx));
    for (const job of ctx.after) {
      // Fire and forget: a failed notification never changes the answer.
      Promise.resolve().then(job).catch((e) => console.warn("[api] after-commit task failed:", (e as Error).message));
    }
    return response;
  } catch (e) {
    return mapError(ctx, e);
  }
}

/** Route list for diagnostics and tests. */
export function routeList(): string[] { return router().list(); }
