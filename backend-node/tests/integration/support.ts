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

/** A browser-like client: keeps cookies, sends the CSRF header on writes, and a fixed client address. */
export class Client {
  cookies = new Map<string, string>();
  constructor(public ip = "198.51.100.10", public prefix = "/backend") {}

  async request(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; headers: Headers; text: string; json: any }> {
    const h = new Headers(headers);
    h.set("x-forwarded-for", this.ip);
    if (this.cookies.size) h.set("cookie", [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "));
    const xsrf = this.cookies.get("XSRF-TOKEN");
    if (xsrf && !["GET", "HEAD"].includes(method) && !h.has("x-xsrf-token")) h.set("x-xsrf-token", decodeURIComponent(xsrf));
    let payload: BodyInit | undefined;
    if (body instanceof FormData) payload = body;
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
