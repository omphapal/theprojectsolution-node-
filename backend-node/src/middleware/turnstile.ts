import { config } from "../config/env";
import type { Ctx } from "../http/context";
import { BodyError } from "../http/errors";

/**
 * Cloudflare Turnstile on the public forms (TurnstileFilter). Off unless TURNSTILE_SECRET_KEY is set. A token
 * Cloudflare rejects is refused; when Cloudflare cannot be reached the form is let through (rate limits still apply).
 */

export const PROTECTED = new Set(["/enquiries", "/requests/custom", "/leads/interest", "/leads/catalogue", "/leads/custom"]);

/** true = human, false = rejected, null = could not check. */
export type Verifier = (token: string, ip: string | null) => Promise<boolean | null>;

export const siteverify: Verifier = async (token, ip) => {
  const form = new URLSearchParams({ secret: config().turnstile.secret, response: token });
  if (ip && ip !== "unknown") form.set("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form, signal: AbortSignal.timeout(6000),
    });
    if (r.status !== 200) return null;
    const j = (await r.json()) as { success?: boolean };
    return j.success === true;
  } catch { return null; }
};

export async function enforceTurnstile(ctx: Ctx, verify: Verifier = siteverify): Promise<void> {
  if (!config().turnstile.secret || ctx.method !== "POST" || !PROTECTED.has(ctx.path)) return;
  const token = ctx.header("x-turnstile-token");
  const ok = !token || token.trim() === "" || token.length > 2048 ? false : await verify(token, ctx.clientIp);
  if (ok === null) console.warn("[turnstile] Cloudflare unreachable; form allowed, rate limits still apply.");
  if (ok === false) throw new BodyError(403, { status: 403, error: "Forbidden", message: "The security check did not complete. Please reload the page and try again." });
}
