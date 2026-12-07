import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { crc32 } from "node:zlib";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";

/**
 * Schema migrations for the Node.js backend, safe for both kinds of database it will meet:
 *
 *  1. A database the Spring Boot API already migrated with Flyway (flyway_schema_history present). Every version
 *     Flyway recorded as successful is treated as applied and is NEVER run again; only newer files run. A failed
 *     Flyway row stops everything (that database needs a person to look at it first).
 *  2. A brand-new, empty database. V1…V8 (byte-identical copies of the Flyway files) and later versions run in order.
 *
 * Anything else — application tables present but no migration history — is refused rather than guessed at.
 * Applied versions are recorded in node_schema_migrations. A MySQL named lock keeps two processes (apex and www on
 * Hostinger) from migrating at the same time. MySQL DDL cannot be rolled back, so each file is additive and has a
 * matching *.down.sql for the Node-specific versions (V9+).
 */

export type MigrationFile = { version: number; description: string; file: string; sql: string; checksum: string; flywayChecksum: number };
export type MigrationPlan = {
  state: "FRESH" | "FLYWAY" | "NODE" | "UNKNOWN_SCHEMA" | "FLYWAY_FAILED";
  applied: { version: number; source: string; description: string }[];
  pending: MigrationFile[];
  problems: string[];
  warnings: string[];
};

const FILE = /^V(\d+)__(.+)\.sql$/;
const LOCK = "tps_schema_migrations";

export function migrationsDir(): string {
  const candidates = [
    process.env.MIGRATIONS_DIR,
    path.join(/*turbopackIgnore: true*/ process.cwd(), "backend-node", "src", "database", "migrations"),
    path.join(/*turbopackIgnore: true*/ __dirnameSafe(), "migrations"),
  ].filter((p): p is string => !!p);
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error(`Migration files not found (looked in ${candidates.join(", ")}). Set MIGRATIONS_DIR.`);
}

function __dirnameSafe(): string {
  try { return typeof __dirname === "string" ? __dirname : process.cwd(); } catch { return process.cwd(); }
}

/** Flyway's checksum: CRC32 over the lines without terminators (BOM removed), as a signed 32-bit integer. */
export function flywayChecksum(text: string): number {
  let value = 0;
  const lines = text.replace(/^\ufeff/, "").split(/\r\n|\r|\n/);
  // Flyway reads lines with BufferedReader.readLine(): a trailing newline does not produce an extra empty line.
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  for (const line of lines) value = crc32(Buffer.from(line, "utf8"), value);
  return value | 0;
}

export function loadMigrations(dir = migrationsDir()): MigrationFile[] {
  return readdirSync(/*turbopackIgnore: true*/ dir)
    .filter((f) => FILE.test(f) && !f.endsWith(".down.sql"))
    .map((f) => {
      const m = FILE.exec(f)!;
      const sql = readFileSync(path.join(/*turbopackIgnore: true*/ dir, f), "utf8");
      const normalised = sql.replace(/\r\n/g, "\n");
      return { version: Number(m[1]), description: m[2].replace(/_/g, " "), file: f, sql,
        checksum: createHash("sha256").update(normalised).digest("hex"), flywayChecksum: flywayChecksum(sql) };
    })
    .sort((a, b) => a.version - b.version);
}

async function tableExists(conn: PoolConnection, table: string): Promise<boolean> {
  const [rows] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?", [table]);
  return Number(rows[0].n) > 0;
}

/** What would happen, without changing anything. */
export async function plan(conn: PoolConnection, files = loadMigrations()): Promise<MigrationPlan> {
  const problems: string[] = [], warnings: string[] = [];
  const applied = new Map<number, { version: number; source: string; description: string }>();
  const hasFlyway = await tableExists(conn, "flyway_schema_history");
  const hasNode = await tableExists(conn, "node_schema_migrations");
  let state: MigrationPlan["state"] = "FRESH";

  if (hasFlyway) {
    state = "FLYWAY";
    const [rows] = await conn.query<RowDataPacket[]>("SELECT version, description, checksum, success FROM flyway_schema_history WHERE version IS NOT NULL ORDER BY installed_rank");
    for (const r of rows) {
      const version = Number(r.version);
      if (!r.success) { problems.push(`Flyway recorded version ${r.version} as FAILED. Repair that database before migrating.`); continue; }
      applied.set(version, { version, source: "flyway", description: String(r.description) });
      const file = files.find((f) => f.version === version);
      if (!file) warnings.push(`Flyway version ${version} has no matching file here.`);
      else if (r.checksum !== null && Number(r.checksum) !== file.flywayChecksum)
        warnings.push(`Version ${version} checksum differs from the file Flyway applied (Flyway ${r.checksum}, file ${file.flywayChecksum}). Not re-run.`);
    }
    if (problems.length) state = "FLYWAY_FAILED";
  }
  if (hasNode) {
    if (state === "FRESH") state = "NODE";
    const [rows] = await conn.query<RowDataPacket[]>("SELECT version, description, checksum, source FROM node_schema_migrations ORDER BY version");
    for (const r of rows) {
      const version = Number(r.version);
      if (!applied.has(version)) applied.set(version, { version, source: String(r.source), description: String(r.description) });
      const file = files.find((f) => f.version === version);
      if (file && r.source === "node" && r.checksum !== file.checksum) warnings.push(`Version ${version} was changed after it was applied (checksum differs). Not re-run.`);
    }
  }
  if (!hasFlyway && !hasNode) {
    const [rows] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()");
    if (Number(rows[0].n) > 0) {
      state = "UNKNOWN_SCHEMA";
      problems.push("The database has tables but no migration history (neither flyway_schema_history nor node_schema_migrations). "
        + "Refusing to guess: use an empty database, or restore the history table.");
    }
  }
  const maxApplied = Math.max(0, ...applied.keys());
  const pending = files.filter((f) => !applied.has(f.version));
  for (const p of pending) if (p.version < maxApplied) problems.push(`Version ${p.version} is missing but ${maxApplied} is applied (out of order). Not applied automatically.`);
  return { state, applied: [...applied.values()].sort((a, b) => a.version - b.version), pending: problems.length ? [] : pending, problems, warnings };
}

export type MigrationResult = MigrationPlan & { ran: number[] };

/**
 * Applies pending migrations. Returns the plan and the versions that ran. Throws (and changes nothing further) when
 * the plan has problems.
 */
export async function migrate(migrationPool: Pool, opts: { dryRun?: boolean; log?: (m: string) => void } = {}): Promise<MigrationResult> {
  const log = opts.log ?? (() => {});
  const conn = await migrationPool.getConnection();
  try {
    const [lock] = await conn.query<RowDataPacket[]>("SELECT GET_LOCK(?, 60) AS got", [LOCK]);
    if (Number(lock[0].got) !== 1) throw new Error("Another process is migrating this database; try again in a minute.");
    try {
      const p = await plan(conn);
      for (const w of p.warnings) log(`warning: ${w}`);
      if (p.problems.length) throw new Error(`Migration refused:\n- ${p.problems.join("\n- ")}`);
      if (opts.dryRun) return { ...p, ran: [] };
      await conn.query(`CREATE TABLE IF NOT EXISTS node_schema_migrations (
          version INT NOT NULL PRIMARY KEY,
          description VARCHAR(200) NOT NULL,
          checksum CHAR(64) NULL,
          source VARCHAR(16) NOT NULL,
          applied_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
      // Remember what Flyway applied, so this table alone describes the schema from now on.
      for (const a of p.applied.filter((x) => x.source === "flyway"))
        await conn.query("INSERT IGNORE INTO node_schema_migrations (version, description, checksum, source) VALUES (?, ?, NULL, 'flyway')", [a.version, a.description.slice(0, 200)]);
      const ran: number[] = [];
      for (const m of p.pending) {
        log(`applying V${m.version} ${m.description}`);
        await conn.query(m.sql);
        await conn.query("INSERT INTO node_schema_migrations (version, description, checksum, source) VALUES (?, ?, ?, 'node')", [m.version, m.description.slice(0, 200), m.checksum]);
        ran.push(m.version);
      }
      return { ...p, ran };
    } finally {
      await conn.query("SELECT RELEASE_LOCK(?)", [LOCK]);
    }
  } finally {
    conn.release();
  }
}

/** The plan only (nothing is changed), for the CLI. */
export async function status(migrationPool: Pool): Promise<{ state: string; applied: MigrationPlan["applied"]; pending: string[]; problems: string[]; warnings: string[] }> {
  const conn = await migrationPool.getConnection();
  try {
    const p = await plan(conn);
    return { state: p.state, applied: p.applied, pending: p.pending.map((m) => m.file), problems: p.problems, warnings: p.warnings };
  } finally {
    conn.release();
  }
}

/**
 * Undoes Node-era migrations newer than `target`, newest first, with their V<n>__*.down.sql files. Versions Flyway
 * applied (V1–V8) are never rolled back here: their reversal is a database restore (docs/ROLLBACK_GUIDE.md).
 */
export async function rollback(migrationPool: Pool, target: number, opts: { log?: (m: string) => void } = {}): Promise<number[]> {
  if (target < 8) throw new Error("Refusing to roll back below version 8 (Flyway-era schema). Restore a backup instead.");
  const log = opts.log ?? (() => {});
  const dir = migrationsDir();
  const downs = new Map<number, string>();
  for (const f of readdirSync(/*turbopackIgnore: true*/ dir)) {
    const m = /^V(\d+)__.+\.down\.sql$/.exec(f);
    if (m) downs.set(Number(m[1]), path.join(/*turbopackIgnore: true*/ dir, f));
  }
  const conn = await migrationPool.getConnection();
  try {
    const [lock] = await conn.query<RowDataPacket[]>("SELECT GET_LOCK(?, 60) AS got", [LOCK]);
    if (Number(lock[0].got) !== 1) throw new Error("Another process is migrating this database; try again in a minute.");
    try {
      if (!(await tableExists(conn, "node_schema_migrations"))) return [];
      const [rows] = await conn.query<RowDataPacket[]>("SELECT version FROM node_schema_migrations WHERE source = 'node' AND version > ? ORDER BY version DESC", [target]);
      const undone: number[] = [];
      for (const r of rows) {
        const version = Number(r.version);
        const file = downs.get(version);
        if (!file) throw new Error(`No down migration for V${version}; stopped (nothing further changed).`);
        log(`rolling back V${version}`);
        await conn.query(readFileSync(file, "utf8"));
        await conn.query("DELETE FROM node_schema_migrations WHERE version = ?", [version]);
        undone.push(version);
      }
      return undone;
    } finally {
      await conn.query("SELECT RELEASE_LOCK(?)", [LOCK]);
    }
  } finally {
    conn.release();
  }
}

/** Migration history for the developer status page (newest first). */
export async function history(conn: Pool): Promise<Record<string, unknown>[]> {
  try {
    const [rows] = await conn.query<RowDataPacket[]>("SELECT version, description, applied_at AS installedOn, TRUE AS success, source FROM node_schema_migrations ORDER BY version DESC LIMIT 20");
    return rows as Record<string, unknown>[];
  } catch {
    const [rows] = await conn.query<RowDataPacket[]>("SELECT version, description, installed_on AS installedOn, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 20");
    return rows as Record<string, unknown>[];
  }
}
