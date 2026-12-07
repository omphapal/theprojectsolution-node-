import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import mysql from "mysql2/promise";
import { reloadConfig } from "../../src/config/env";
import { closePool, migrationPool } from "../../src/database/pool";
import { migrate } from "../../src/database/migrate";
import { dispatch } from "../../src/http/dispatch";
import { resetRateLimitState } from "../../src/middleware/rateLimit";
import { resetStartup } from "../../src/services/startup";
import { invalidateCatalogue } from "../../src/services/catalogue/store";

/**
 * Integration-test support. Every test file gets its own scratch database named tps_test_<random>, created and dropped
 * here. The server and account come from TEST_DB_HOST / TEST_DB_PORT / TEST_DB_USERNAME / TEST_DB_PASSWORD (falling
 * back to DB_HOST … DB_PASSWORD). DB_NAME is never used: the configured application database is not touched.
 * Without a reachable server the integration tests are skipped and say so.
 */

const env = (k: string) => process.env[`TEST_${k}`] ?? process.env[k] ?? "";
export const server = () => ({ host: env("DB_HOST") || "127.0.0.1", port: Number(env("DB_PORT") || 3306), user: env("DB_USERNAME"), password: env("DB_PASSWORD") });
export const configured = () => server().user !== "";

export async function admin() {
  return mysql.createConnection({ ...server(), multipleStatements: true });
}

export function scratchName(): string {
  return `tps_test_${Date.now().toString(36)}_${randomBytes(3).toString("hex")}`;
}

export async function createDatabase(name: string) {
  if (!/^tps_test_[a-z0-9_]+$/.test(name)) throw new Error("refusing: not a scratch database name");
  const c = await admin();
  try { await c.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`); } finally { await c.end(); }
}

export async function dropDatabase(name: string) {
  if (!/^tps_test_[a-z0-9_]+$/.test(name)) throw new Error("refusing: not a scratch database name");
  const c = await admin();
  try { await c.query(`DROP DATABASE IF EXISTS \`${name}\``); } finally { await c.end(); }
}

export type Env = Record<string, string | undefined>;

/** Points the app at the scratch database (and a temporary storage folder) and resets every per-process cache. */
export async function useDatabase(name: string, extra: Env = {}): Promise<{ storage: string; cleanup: () => Promise<void> }> {
  const s = server();
  const storage = mkdtempSync(path.join(tmpdir(), "tps-storage-"));
  const vars: Env = {
    NODE_ENV: "test", DB_HOST: s.host, DB_PORT: String(s.port), DB_NAME: name, DB_USERNAME: s.user, DB_PASSWORD: s.password,
    FLYWAY_USERNAME: undefined, DB_MIGRATE_USERNAME: undefined, DB_AUTO_MIGRATE: "false",
    FRONTEND_URL: "http://localhost:3000", STORAGE_LOCATION: storage, ANALYTICS_SALT: "integration-test-salt-0123456789",
    ADMIN_OWNER_EMAIL: "", ADMIN_DEVELOPER_EMAIL: "", ADMIN_USERNAME: "", ADMIN_PASSWORD: "", TURNSTILE_SECRET_KEY: "",
    GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", RATE_LIMIT_ENABLED: "true", RATE_LIMIT_OVERRIDES: "", CRON_SECRET: "",
    BACKUP_STATUS_FILE: "", ENQUIRY_WEBHOOK_URL: "", TRUSTED_PROXIES: "127.0.0.1,::1",
    ...extra,
  };
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  reloadConfig();
  await closePool();
  resetStartup();
  resetRateLimitState();
  invalidateCatalogue();
  return { storage, cleanup: async () => { await closePool(); rmSync(storage, { recursive: true, force: true }); } };
}

export async function migrateScratch() {
  const p = migrationPool();
  try { return await migrate(p); } finally { await p.end(); }
}

export const ADMIN = "integration-admin";
export const ADMIN_PASSWORD = "integration-only-password-123";
export const SITE = "https://www.theprojectsolution.in";

export type App = {
  name: string;
  storage: string;
  /** Raw SQL against the scratch database (test set-up and assertions only). */
  exec: (sql: string, args?: unknown[]) => Promise<any>;
  rows: (sql: string, args?: unknown[]) => Promise<any[]>;
  one: (sql: string, args?: unknown[]) => Promise<any>;
  count: (sql: string, args?: unknown[]) => Promise<number>;
  /** Clears the MySQL rate-limit counters (RateLimitFilter.reset() in the Java tests). */
  resetLimits: () => Promise<void>;
  close: () => Promise<void>;
};

/**
 * The Node counterpart of the Java MysqlTestSupport: a scratch database migrated to the latest version, the app
 * pointed at it with the same test settings (password admin, analytics salt, frontend URL), and SQL helpers.
 */
export async function startApp(extra: Env = {}): Promise<App> {
  const name = scratchName();
  await createDatabase(name);
  const { storage, cleanup } = await useDatabase(name, { ADMIN_USERNAME: ADMIN, ADMIN_PASSWORD, FRONTEND_URL: SITE, ...extra });
  await migrateScratch();
  const conn = await mysql.createConnection({ ...server(), database: name, timezone: "Z" });
  const exec = async (sql: string, args: unknown[] = []) => (await conn.query(sql, args))[0];
  const rows = async (sql: string, args: unknown[] = []) => (await exec(sql, args)) as any[];
  const one = async (sql: string, args: unknown[] = []) => (await rows(sql, args))[0];
  return {
    name, storage, exec, rows, one,
    count: async (sql, args) => Number(Object.values((await one(sql, args)) ?? { n: 0 })[0]),
    resetLimits: async () => { await exec("DELETE FROM rate_limit_hits"); resetRateLimitState(); },
    close: async () => { await conn.end(); await cleanup(); await dropDatabase(name); },
  };
}

export type Reply = { status: number; headers: Headers; text: string; json: any };

/** A browser-like client: keeps cookies, sends the CSRF header on writes, and a fixed client address. */
export class Client {
  cookies = new Map<string, string>();
  /** false = send the cookies but not the X-XSRF-TOKEN header (a cross-site form post). */
  csrfHeader = true;
  constructor(public ip = "198.51.100.10", public prefix = "/backend") {}

  /** Another client holding a copy of this one's cookies (the same browser state, frozen). */
  clone(opts: { csrfHeader?: boolean } = {}): Client {
    const c = new Client(this.ip, this.prefix);
    c.cookies = new Map(this.cookies);
    c.csrfHeader = opts.csrfHeader ?? this.csrfHeader;
    return c;
  }
  setCookie(name: string, value: string) { this.cookies.set(name, value); return this; }
  cookie(name: string) { return this.cookies.get(name); }

  async request(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> {
    const h = new Headers(headers);
    h.set("x-forwarded-for", this.ip);
    if (this.cookies.size) h.set("cookie", [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "));
    const xsrf = this.cookies.get("XSRF-TOKEN");
    if (this.csrfHeader && xsrf && !["GET", "HEAD"].includes(method) && !h.has("x-xsrf-token")) h.set("x-xsrf-token", decodeURIComponent(xsrf));
    let payload: BodyInit | undefined;
    if (body instanceof FormData) payload = body;
    else if (typeof body === "string") { payload = body; if (!h.has("content-type")) h.set("content-type", "application/json"); }
    else if (body !== undefined) { payload = JSON.stringify(body); h.set("content-type", "application/json"); }
    const req = new Request(`http://localhost:3000${this.prefix}${url}`, { method, headers: h, body: payload });
    const res = await dispatch(req, url.split("?")[0]);
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i), value = pair.slice(i + 1);
      if (/max-age=0/i.test(c) || value === "") this.cookies.delete(name); else this.cookies.set(name, value);
    }
    const text = res.status === 204 ? "" : await res.text();
    let json: unknown = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    return { status: res.status, headers: res.headers, text, json };
  }
  get(url: string, headers?: Record<string, string>) { return this.request("GET", url, undefined, headers); }
  post(url: string, body?: unknown, headers?: Record<string, string>) { return this.request("POST", url, body, headers); }
  put(url: string, body?: unknown) { return this.request("PUT", url, body); }
  patch(url: string, body?: unknown) { return this.request("PATCH", url, body); }
  delete(url: string) { return this.request("DELETE", url); }

  async csrf() { await this.get("/auth/csrf"); return this; }
  async signIn(username: string, password: string) {
    await this.csrf();
    return this.post("/auth/login", { username, password });
  }
}

/** A client signed in as the password administrator (MysqlTestSupport.login()). */
export async function login(username = ADMIN, password = ADMIN_PASSWORD, ip?: string): Promise<Client> {
  const c = new Client(ip);
  const r = await c.signIn(username, password);
  if (r.status !== 200) throw new Error(`login failed ${r.status} ${r.text}`);
  return c;
}

/** Multipart body the way the frontend sends it: a JSON "payload" part plus file parts. */
export function form(payload: string | null, files: { field?: string; name: string; type: string; bytes: Uint8Array }[] = []): FormData {
  const f = new FormData();
  if (payload !== null) f.append("payload", new Blob([payload], { type: "application/json" }), "blob");
  for (const x of files) f.append(x.field ?? "files", new File([Uint8Array.from(x.bytes)], x.name, { type: x.type }));
  return f;
}

export const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 1, 2, 3]);
export const WEBP = Uint8Array.from([..."RIFF"].map((c) => c.charCodeAt(0)).concat([0x24, 0, 0, 0], [..."WEBPVP8 "].map((c) => c.charCodeAt(0)), [9]));
export const PDF = new TextEncoder().encode("%PDF-1.7\n1 0 obj << >> endobj\n%%EOF");
export const EXE = Uint8Array.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff, 0, 0]);

export const unlock = (domain: string, name: string, mobile: string) =>
  JSON.stringify({ domain, name, mobile, course: "BE Computer", consent: true, elapsedMs: 4000, sourcePath: `/projects?track=${domain}` });

/** A student session: unlocks the catalogue, which issues the tps_lead cookie. */
export async function student(name: string, mobile: string, ip?: string): Promise<Client> {
  const c = await new Client(ip).csrf();
  const r = await c.post("/leads/catalogue", unlock("iot", name, mobile));
  if (r.status !== 201 || !c.cookie("tps_lead")) throw new Error(`catalogue unlock failed ${r.status} ${r.text}`);
  return c;
}
