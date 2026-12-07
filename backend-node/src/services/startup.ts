import { config } from "../config/env";
import { migrationPool, tx, type Db } from "../database/pool";
import { migrate } from "../database/migrate";
import { findByEmailOrUsername, findByUsername, insertGoogle, insertPassword } from "../repositories/adminUsers";
import { EMAIL, hashPassword } from "../routes/auth";

/**
 * Work Spring Boot did at application start, done here on the first API request of each process (Hostinger starts
 * and stops Node processes on demand, so there is no separate start-up phase to hook into):
 *   1. DB_AUTO_MIGRATE=true only: apply pending schema migrations (off by default; use `npm run db:migrate`).
 *   2. AdminBootstrap: the owner / developer / password administrator from the environment.
 * A failure is logged and retried on the next request; meanwhile requests answer 500.
 */

const KEY = Symbol.for("tps.backend.startup");
type G = typeof globalThis & { [KEY]?: Promise<void> };

export function ensureStartup(): Promise<void> {
  const g = globalThis as G;
  if (!g[KEY]) {
    g[KEY] = run().catch((e) => {
      g[KEY] = undefined;
      console.error("[startup] failed:", (e as Error).message);
      throw e;
    });
  }
  return g[KEY]!;
}

/** Tests: run the start-up steps again. */
export function resetStartup() { (globalThis as G)[KEY] = undefined; }

async function run() {
  if (config().db.autoMigrate) {
    const p = migrationPool();
    try { await migrate(p, { log: (m) => console.info(`[migrate] ${m}`) }); } finally { await p.end(); }
  }
  await tx((database) => bootstrapAccounts(database));
}

function checkEmail(email: string, variable: string) {
  if (!EMAIL.test(email)) throw new Error(`${variable} is not a valid email address of at most 80 characters.`);
}

/** AdminBootstrap. Emails are never logged. */
export async function bootstrapAccounts(database: Db) {
  const a = config().admin;
  if (a.ownerEmail !== "") {
    checkEmail(a.ownerEmail, "ADMIN_OWNER_EMAIL");
    const owner = await findByEmailOrUsername(database, a.ownerEmail);
    if (!owner) {
      await insertGoogle(database, a.ownerEmail, "Owner", "OWNER", true, "environment");
      console.info("[startup] Created the owner account from ADMIN_OWNER_EMAIL.");
    } else {
      await database.update(
        `UPDATE admin_users SET email = COALESCE(email, ?), role = 'OWNER', enabled = TRUE,
           added_by = IF(removed_at IS NULL, added_by, 'environment'), removed_at = NULL WHERE id = ?`, [a.ownerEmail, owner.id]);
    }
  }
  if (a.developerEmail !== "") {
    checkEmail(a.developerEmail, "ADMIN_DEVELOPER_EMAIL");
    if (a.developerEmail === a.ownerEmail) throw new Error("ADMIN_DEVELOPER_EMAIL must differ from ADMIN_OWNER_EMAIL.");
    if (!(await findByEmailOrUsername(database, a.developerEmail))) {
      await insertGoogle(database, a.developerEmail, "Developer", "DEVELOPER", a.developerEnabled, "environment");
      console.info(`[startup] Created the developer account from ADMIN_DEVELOPER_EMAIL (${a.developerEnabled ? "enabled" : "disabled until the owner enables it"}).`);
    }
  }
  if (a.username !== "" || a.password.trim() !== "") {
    if (a.username === "" || a.password.length < 14) throw new Error("Set ADMIN_USERNAME and an ADMIN_PASSWORD of at least 14 characters together.");
    if (!(await findByUsername(database, a.username))) {
      await insertPassword(database, a.username, await hashPassword(a.password), a.displayName);
      console.info("[startup] Bootstrapped the configured password administrator.");
    }
  }
}
