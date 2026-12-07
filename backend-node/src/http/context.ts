import { TypeMismatch, Unreadable } from "./errors";
import type { AdminSession } from "../services/sessions";

export type Json = Record<string, unknown>;

export type CookieOptions = { maxAgeSeconds?: number; httpOnly?: boolean; secure?: boolean; sameSite?: "Lax" | "Strict" | "None"; path?: string };

export function serializeCookie(name: string, value: string, o: CookieOptions = {}): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${o.path ?? "/"}`];
  if (o.maxAgeSeconds !== undefined) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(o.maxAgeSeconds))}`);
    parts.push(`Expires=${new Date(Date.now() + Math.max(0, o.maxAgeSeconds) * 1000).toUTCString()}`);
  }
  if (o.secure) parts.push("Secure");
  if (o.httpOnly) parts.push("HttpOnly");
  if (o.sameSite) parts.push(`SameSite=${o.sameSite}`);
  return parts.join("; ");
}

export function parseCookies(header: string | null): Map<string, string> {
  const out = new Map<string, string>();
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    if (out.has(k)) continue; // first wins, like the servlet container
    let v = part.slice(i + 1).trim();
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    try { v = decodeURIComponent(v); } catch { /* keep raw */ }
    out.set(k, v);
  }
  return out;
}

export type Principal = { username: string; role: "OWNER" | "ADMIN" | "DEVELOPER"; roles: string[] };

/** One API request: the inputs a Spring controller received (path variables, @RequestParam, @RequestBody, cookies). */
export class Ctx {
  readonly url: URL;
  readonly method: string;
  readonly cookies: Map<string, string>;
  readonly responseCookies: string[] = [];
  readonly responseHeaders = new Headers();
  params: Record<string, string> = {};
  principal: Principal | null = null;
  session: AdminSession | null = null;
  clientIp = "unknown";
  /** Work to run once the handler (and its transaction) succeeded, like Spring's afterCommit hooks. */
  readonly after: (() => void | Promise<void>)[] = [];
  private bodyText: Promise<string> | null = null;

  constructor(readonly req: Request, readonly path: string) {
    this.url = new URL(req.url);
    this.method = req.method.toUpperCase();
    this.cookies = parseCookies(req.headers.get("cookie"));
  }

  header(name: string): string | null { return this.req.headers.get(name); }

  setCookie(name: string, value: string, o: CookieOptions) { this.responseCookies.push(serializeCookie(name, value, o)); }

  /** Cookies sent only with a successful (< 400) answer, e.g. a session bound inside a transaction that may roll back. */
  readonly successCookies: string[] = [];
  setCookieOnSuccess(name: string, value: string, o: CookieOptions) { this.successCookies.push(serializeCookie(name, value, o)); }

  // ---------------------------------------------------------------- @PathVariable / @RequestParam

  /** A numeric path variable (Spring "long"); anything else is a 400 type mismatch. */
  id(name = "id"): number {
    const raw = this.params[name];
    if (!/^-?\d{1,18}$/.test(raw ?? "")) throw new TypeMismatch();
    return Number(raw);
  }

  /** Optional string parameter (null when absent). */
  q(name: string): string | null { return this.url.searchParams.get(name); }

  /** Integer parameter with a default; a non-number is a 400, like Spring's conversion. */
  int(name: string, fallback: number): number {
    const raw = this.url.searchParams.get(name);
    if (raw === null || raw === "") return fallback;
    if (!/^\s*[-+]?\d{1,10}\s*$/.test(raw)) throw new TypeMismatch();
    const n = Number(raw.trim());
    if (n > 2_147_483_647 || n < -2_147_483_648) throw new TypeMismatch();
    return n;
  }

  /** Boolean parameter with Spring's accepted spellings (true/false/on/off/yes/no/1/0). */
  bool(name: string, fallback: boolean): boolean {
    const raw = this.url.searchParams.get(name);
    if (raw === null || raw === "") return fallback;
    const v = raw.trim().toLowerCase();
    if (["true", "on", "yes", "1"].includes(v)) return true;
    if (["false", "off", "no", "0"].includes(v)) return false;
    throw new TypeMismatch();
  }

  /** Required parameter (missing → 400 like MissingServletRequestParameterException). */
  required(name: string): string {
    const v = this.url.searchParams.get(name);
    if (v === null) throw new TypeMismatch();
    return v;
  }

  // ---------------------------------------------------------------- @RequestBody

  text(): Promise<string> {
    this.bodyText ??= this.req.text();
    return this.bodyText;
  }

  /** The JSON object body. Missing, malformed or non-object bodies are a 400 (HttpMessageNotReadableException). */
  async json(): Promise<Json> {
    const raw = await this.text();
    if (!raw || raw.trim() === "") throw new Unreadable();
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { throw new Unreadable(); }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Unreadable();
    return parsed as Json;
  }

  username(): string {
    return this.principal?.username ?? "admin";
  }
}

/** A controller answer with a status, headers or a non-JSON body. */
export class Res {
  constructor(public status: number, public body: unknown, public headers: Record<string, string> = {}) {}
  static json(status: number, body: unknown, headers: Record<string, string> = {}) { return new Res(status, body, headers); }
  static created(body: unknown) { return new Res(201, body); }
  static noContent() { return new Res(204, null); }
  /** 302 with Cache-Control: no-store (the Google sign-in redirects). */
  static redirect(location: string) { return new Res(302, null, { Location: location, "Cache-Control": "no-store" }); }
}
