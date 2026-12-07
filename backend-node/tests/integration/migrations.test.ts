import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadMigrations, migrate, rollback, status } from "../../src/database/migrate";
import { migrationPool } from "../../src/database/pool";
import { configured, createDatabase, dropDatabase, scratchName, server, useDatabase } from "./support";

/**
 * Schema migrations against real MySQL, each case in its own scratch database:
 *  - a brand-new database (V1–V9 in order; a second run changes nothing; V9 rolls back and re-applies),
 *  - databases left by the Spring Boot API's Flyway at V6 and at V8 (only the newer versions run; Flyway's history
 *    is left untouched; nothing that exists is dropped or recreated),
 *  - refusals: a failed Flyway row, tables without any migration history.
 */

const run = configured() ? describe : describe.skip;
if (!configured()) console.warn("[integration] TEST_DB_USERNAME/DB_USERNAME not set: migration tests skipped.");

const created: string[] = [];
async function scratch() { const n = scratchName(); await createDatabase(n); created.push(n); return n; }
async function connect(name: string) { return mysql.createConnection({ ...server(), database: name, multipleStatements: true }); }
async function tables(name: string) {
  const c = await connect(name);
  try {
    const [rows] = await c.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ? ORDER BY table_name", [name]);
    return (rows as { t: string }[]).map((r) => r.t);
  } finally { await c.end(); }
}

/** Builds the state Flyway left behind: the V1..Vn files applied and flyway_schema_history filled like Flyway does. */
async function flywayState(name: string, upTo: number, opts: { failLast?: boolean } = {}) {
  const c = await connect(name);
  try {
    await c.query(`CREATE TABLE flyway_schema_history (
      installed_rank INT NOT NULL PRIMARY KEY, version VARCHAR(50), description VARCHAR(200) NOT NULL, type VARCHAR(20) NOT NULL,
      script VARCHAR(1000) NOT NULL, checksum INT, installed_by VARCHAR(100) NOT NULL, installed_on TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      execution_time INT NOT NULL, success TINYINT(1) NOT NULL)`);
    let rank = 1;
    for (const m of loadMigrations().filter((f) => f.version <= upTo)) {
      await c.query(m.sql);
      const ok = !(opts.failLast && m.version === upTo);
      await c.query("INSERT INTO flyway_schema_history VALUES (?, ?, ?, 'SQL', ?, ?, 'flyway', CURRENT_TIMESTAMP, 5, ?)",
        [rank++, String(m.version), m.description, m.file, m.flywayChecksum, ok ? 1 : 0]);
    }
    // Some data, to prove nothing is recreated.
    await c.query("INSERT INTO taxonomies (kind, slug, name) VALUES ('DOMAIN', 'keep-me', 'Keep me')");
  } finally { await c.end(); }
}

async function applyWithPool(name: string) {
  await useDatabase(name);
  const p = migrationPool();
  try { return await migrate(p); } finally { await p.end(); }
}

run("schema migrations (MySQL)", () => {
  beforeAll(() => undefined);
  afterAll(async () => { for (const n of created) await dropDatabase(n).catch(() => undefined); });

  it("fresh database: applies V1–V9 in order, then nothing; V9 rolls back and re-applies", async () => {
    const name = await scratch();
    const first = await applyWithPool(name);
    expect(first.state).toBe("FRESH");
    expect(first.ran).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const t = await tables(name);
    for (const table of ["projects", "taxonomies", "enquiries", "custom_requests", "leads", "admin_users", "admin_sessions", "rate_limit_hits", "security_events", "node_schema_migrations"])
      expect(t).toContain(table);

    const second = await applyWithPool(name);
    expect(second.ran).toEqual([]);
    expect(second.state).toBe("NODE");

    const p = migrationPool();
    try {
      expect(await rollback(p, 8)).toEqual([9]);
      expect(await tables(name)).not.toContain("admin_sessions");
      expect((await status(p)).pending).toEqual(["V9__node_runtime_state.sql"]);
      await expect(rollback(p, 5)).rejects.toThrow(/Refusing/);
    } finally { await p.end(); }
    expect((await applyWithPool(name)).ran).toEqual([9]);
  });

  it.each([6, 8])("database migrated by Flyway up to V%i: only newer versions run, data and Flyway history stay", async (upTo) => {
    const name = await scratch();
    await flywayState(name, upTo);
    const before = await connect(name);
    const [[hist]] = await before.query("SELECT COUNT(*) AS n, SUM(checksum) AS s FROM flyway_schema_history") as any;
    await before.end();

    const result = await applyWithPool(name);
    expect(result.state).toBe("FLYWAY");
    expect(result.warnings).toEqual([]); // checksums of V1..Vn match what Flyway recorded
    expect(result.ran).toEqual(Array.from({ length: 9 - upTo }, (_, i) => upTo + 1 + i));

    const c = await connect(name);
    try {
      const [[kept]] = await c.query("SELECT name FROM taxonomies WHERE slug = 'keep-me'") as any;
      expect(kept.name).toBe("Keep me");
      const [[after]] = await c.query("SELECT COUNT(*) AS n, SUM(checksum) AS s FROM flyway_schema_history") as any;
      expect(after).toEqual(hist);
      const [rows] = await c.query("SELECT version, source FROM node_schema_migrations ORDER BY version") as any;
      expect(rows.filter((r: any) => r.source === "flyway").map((r: any) => r.version)).toEqual(Array.from({ length: upTo }, (_, i) => i + 1));
      expect(rows.filter((r: any) => r.source === "node").map((r: any) => r.version)).toEqual(result.ran);
    } finally { await c.end(); }
    expect((await applyWithPool(name)).ran).toEqual([]);
  });

  it("refuses a database where Flyway recorded a failed migration", async () => {
    const name = await scratch();
    await flywayState(name, 3, { failLast: true });
    await expect(applyWithPool(name)).rejects.toThrow(/FAILED/);
    expect(await tables(name)).not.toContain("node_schema_migrations");
  });

  it("refuses a database with tables but no migration history", async () => {
    const name = await scratch();
    const c = await connect(name);
    await c.query("CREATE TABLE something (id INT PRIMARY KEY)");
    await c.end();
    await expect(applyWithPool(name)).rejects.toThrow(/no migration history/);
    expect(await tables(name)).toEqual(["something"]);
  });
});
