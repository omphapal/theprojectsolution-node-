import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket, type TypeCastField, type TypeCastNext } from "mysql2/promise";
import { config } from "../config/env";

/**
 * MySQL access with mysql2/promise: one small connection pool per process, parameterised queries only.
 *
 * Values are shaped like the Spring Boot API's JDBC results so JSON responses stay identical:
 *  - BOOLEAN (TINYINT(1)) → true/false
 *  - JSON columns → the raw JSON string (parsed explicitly where the Java code parsed it)
 *  - DATE → "YYYY-MM-DD"; TIMESTAMP → Date (serialised as ISO-8601 UTC)
 *  - COUNT/SUM/AVG → numbers
 * Every connection uses UTC (the Java datasource forced connectionTimeZone=UTC the same way).
 */

export type Row = Record<string, unknown>;
export type Params = unknown[];

export interface Db {
  query<T extends Row = Row>(sql: string, params?: Params): Promise<T[]>;
  one<T extends Row = Row>(sql: string, params?: Params): Promise<T | undefined>;
  scalar<T = unknown>(sql: string, params?: Params): Promise<T | undefined>;
  update(sql: string, params?: Params): Promise<ResultSetHeader>;
}

function typeCast(field: TypeCastField, next: TypeCastNext): unknown {
  if (field.type === "TINY" && field.length === 1) {
    const v = field.string();
    return v === null ? null : v === "1";
  }
  return next();
}

function poolOptions(user: string, password: string, connectionLimit: number): mysql.PoolOptions {
  const c = config().db;
  return {
    host: c.host, port: c.port, database: c.name, user, password,
    connectionLimit, maxIdle: Math.min(2, connectionLimit), idleTimeout: 60_000, waitForConnections: true, queueLimit: 50,
    connectTimeout: 10_000, enableKeepAlive: true,
    timezone: "Z", dateStrings: ["DATE"], jsonStrings: true, supportBigNumbers: true, bigNumberStrings: false, decimalNumbers: true,
    charset: "utf8mb4_0900_ai_ci", typeCast, multipleStatements: false,
    ssl: c.ssl ? { rejectUnauthorized: true } : undefined,
  };
}

function attachSessionSetup(pool: Pool) {
  // The callback-style "connection" event gives the raw connection; set UTC on each new one.
  (pool as unknown as { pool: { on(e: string, cb: (c: { query(s: string): void }) => void): void } }).pool.on("connection", (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });
}

const KEY = Symbol.for("tps.backend.pool");
type G = typeof globalThis & { [KEY]?: Pool };

/** The shared pool (created on first use). Shared through globalThis so every Next bundle uses the same one. */
export function pool(): Pool {
  const g = globalThis as G;
  if (!g[KEY]) {
    const c = config().db;
    g[KEY] = mysql.createPool(poolOptions(c.user, c.password, c.poolMax));
    attachSessionSetup(g[KEY]!);
  }
  return g[KEY]!;
}

/** A separate short-lived pool for schema changes (FLYWAY_USERNAME / DB_MIGRATE_USERNAME). Caller ends it. */
export function migrationPool(): Pool {
  const c = config().db;
  const p = mysql.createPool({ ...poolOptions(c.migrateUser, c.migratePassword, 1), multipleStatements: true });
  attachSessionSetup(p);
  return p;
}

export async function closePool() {
  const g = globalThis as G;
  const p = g[KEY];
  g[KEY] = undefined;
  if (p) await p.end();
}

type Runner = Pool | PoolConnection;

function wrap(runner: Runner): Db {
  return {
    async query<T extends Row = Row>(sql: string, params: Params = []) {
      const [rows] = await runner.query<RowDataPacket[]>(sql, params);
      return rows as unknown as T[];
    },
    async one<T extends Row = Row>(sql: string, params: Params = []) {
      const [rows] = await runner.query<RowDataPacket[]>(sql, params);
      return (rows[0] as T | undefined) ?? undefined;
    },
    async scalar<T = unknown>(sql: string, params: Params = []) {
      const [rows] = await runner.query<RowDataPacket[]>(sql, params);
      const r = rows[0];
      return r ? (Object.values(r)[0] as T) : undefined;
    },
    async update(sql: string, params: Params = []) {
      const [res] = await runner.query<ResultSetHeader>(sql, params);
      return res;
    },
  };
}

/** Auto-commit access (each statement on its own). */
export function db(): Db {
  return wrap(pool());
}

/**
 * Runs work in one transaction on one connection (like Spring's @Transactional): commits when the callback returns,
 * rolls back when it throws. LAST_INSERT_ID() and the rest of the session state stay on that connection.
 */
export async function tx<T>(work: (db: Db, conn: PoolConnection) => Promise<T>, opts: { rollbackOnly?: boolean } = {}): Promise<T> {
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(wrap(conn), conn);
    if (opts.rollbackOnly) await conn.rollback();
    else await conn.commit();
    return result;
  } catch (e) {
    try { await conn.rollback(); } catch { /* connection may already be broken */ }
    throw e;
  } finally {
    conn.release();
  }
}

/** Number from a COUNT/SUM-like value (null → 0). */
export function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return 0;
}

export function isDuplicateKey(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "ER_DUP_ENTRY";
}

/** MySQL errors that Spring mapped to DataIntegrityViolationException (409). */
export function isIntegrityViolation(e: unknown): boolean {
  const code = typeof e === "object" && e !== null ? (e as { code?: string }).code : undefined;
  return code === "ER_DUP_ENTRY" || code === "ER_NO_REFERENCED_ROW_2" || code === "ER_ROW_IS_REFERENCED_2" || code === "ER_CHECK_CONSTRAINT_VIOLATED"
    || code === "ER_DATA_TOO_LONG" || code === "ER_BAD_NULL_ERROR" || code === "ER_TRUNCATED_WRONG_VALUE";
}
