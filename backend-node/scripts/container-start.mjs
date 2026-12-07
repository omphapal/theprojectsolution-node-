// Container entry point (Dockerfile, VPS stack in deploy/). Reads Docker secret files mounted at /run/secrets/<NAME>
// (e.g. DB_PASSWORD, ANALYTICS_SALT) into this process's environment, then starts the Next.js standalone server.
// Secrets therefore never appear in docker-compose.prod.yml, `docker inspect` or the image. Hostinger does not use
// this file: there the variables are set in hPanel.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const DIR = process.env.SECRETS_DIR ?? "/run/secrets";
const NAME = /^[A-Z][A-Z0-9_]*$/;
let loaded = 0;
try {
  for (const name of readdirSync(DIR)) {
    const file = path.join(DIR, name);
    if (!NAME.test(name) || !statSync(file).isFile()) continue;
    const value = readFileSync(file, "utf8").replace(/\r?\n$/, "");
    if (value === "" || process.env[name] !== undefined) continue; // empty = optional and unused; explicit env wins
    process.env[name] = value;
    loaded++;
  }
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
console.info(`[start] ${loaded} secret(s) loaded from ${DIR}`);
await import(path.resolve("server.js"));
