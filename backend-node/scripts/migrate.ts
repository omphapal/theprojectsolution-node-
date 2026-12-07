/**
 * Schema migration CLI for the Node.js backend.
 *
 *   npm run db:status                 # what is applied, what is pending (changes nothing)
 *   npm run db:migrate -- --yes       # applies pending migrations (refuses without --yes)
 *   npm run db:rollback -- --to 8 --yes   # runs V9.down etc. down to (but not including) version 8
 *
 * Reads the same environment variables as the app (DB_HOST, DB_NAME, FLYWAY_USERNAME/DB_MIGRATE_USERNAME …).
 * Load a file with: node --env-file=.env.local --import tsx backend-node/scripts/migrate.ts status
 *
 * Safety: never drops or recreates existing tables; a database already managed by Flyway (V1–V8) is adopted, not
 * re-created. Always take a backup first (docs/MYSQL_MIGRATION_GUIDE.md).
 */
import { config } from "../src/config/env";
import { migrationPool } from "../src/database/pool";
import { migrate, rollback, status } from "../src/database/migrate";

async function main() {
  const [command = "status", ...rest] = process.argv.slice(2);
  const yes = rest.includes("--yes");
  const toIndex = rest.indexOf("--to");
  const c = config().db;
  console.log(`Database: ${c.name} on ${c.host}:${c.port} (migration user: ${c.migrateUser})`);
  const pool = migrationPool();
  try {
    if (command === "status") {
      const s = await status(pool);
      console.log(JSON.stringify(s, null, 2));
      return;
    }
    if (command === "migrate") {
      if (!yes) throw new Error("Refusing to change the schema without --yes. Run `status` first and take a backup.");
      const result = await migrate(pool, { log: (m) => console.log(m) });
      console.log(result.ran.length === 0 ? `Nothing to apply; schema is up to date (${result.state}).` : `Applied: V${result.ran.join(", V")}`);
      return;
    }
    if (command === "rollback") {
      if (!yes || toIndex < 0) throw new Error("Usage: rollback --to <version> --yes (take a backup first).");
      const target = Number(rest[toIndex + 1]);
      if (!Number.isInteger(target) || target < 8) throw new Error("Only Node-era migrations (V9 and later) can be rolled back; --to must be 8 or higher.");
      const undone = await rollback(pool, target, { log: (m) => console.log(m) });
      console.log(undone.length === 0 ? "Nothing to roll back." : `Rolled back: ${undone.join(", ")}`);
      return;
    }
    throw new Error(`Unknown command ${command}. Use status, migrate or rollback.`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(`migrate: ${(e as Error).message}`);
  process.exit(1);
});
