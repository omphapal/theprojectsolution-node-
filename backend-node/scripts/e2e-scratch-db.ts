/**
 * Runs the Playwright suite (e2e/) against the real app and a throw-away MySQL database, then drops that database.
 *
 *   npm run test:e2e:db                       (builds first)
 *   npm run test:e2e:db -- -g "mobile menu"   (extra arguments go to Playwright)
 *
 * The database is named tps_test_<random>; the helpers refuse any other name, so DB_NAME (the application database)
 * is never touched. The server and account come from TEST_DB_* or DB_* (an account allowed to create databases).
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { closePool } from "../src/database/pool";
import { runImport } from "../src/services/catalogue/importer";
import { configured, createDatabase, dropDatabase, migrateScratch, scratchName, server, useDatabase } from "../tests/integration/support";

async function main(): Promise<number> {
  if (!configured()) {
    console.error("[e2e] Set TEST_DB_USERNAME/TEST_DB_PASSWORD (or DB_USERNAME/DB_PASSWORD) for an account that may create databases.");
    return 2;
  }
  const name = scratchName();
  const storage = mkdtempSync(path.join(tmpdir(), "tps-e2e-storage-"));
  await createDatabase(name);
  try {
    const { cleanup } = await useDatabase(name, { STORAGE_LOCATION: storage });
    const migrated = await migrateScratch();
    const report = await runImport(false);
    if (!report.verified()) throw new Error(`catalogue import not verified: ${report.outcome}`);
    console.log(`[e2e] ${name}: migrations ${migrated.ran.join(", ")}; catalogue imported`);
    await closePool();
    await cleanup();
    const s = server();
    const env: NodeJS.ProcessEnv = {
      ...process.env, NODE_ENV: "production" as const, CI: "1",
      DB_HOST: s.host, DB_PORT: String(s.port), DB_NAME: name, DB_USERNAME: s.user, DB_PASSWORD: s.password, DB_AUTO_MIGRATE: "false",
      STORAGE_LOCATION: storage, ANALYTICS_SALT: "e2e-test-salt-0123456789abcdef", FRONTEND_URL: "http://127.0.0.1:3101", SESSION_COOKIE_SECURE: "false",
      ADMIN_USERNAME: "", ADMIN_PASSWORD: "", ADMIN_OWNER_EMAIL: "", ADMIN_DEVELOPER_EMAIL: "", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "",
      ENQUIRY_WEBHOOK_URL: "", TURNSTILE_SECRET_KEY: "",
    };
    const run = spawnSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)], { env, stdio: "inherit" });
    return run.status ?? 1;
  } finally {
    await dropDatabase(name);
    rmSync(storage, { recursive: true, force: true });
    console.log(`[e2e] dropped ${name}`);
  }
}

main().then((code) => process.exit(code), (e) => { console.error(e); process.exit(1); });
