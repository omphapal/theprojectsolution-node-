/**
 * Catalogue import CLI (CatalogueImportRunner):
 *
 *   npm run catalogue:import -- dry-run    # preview: runs every statement, then rolls back; writes the report
 *   npm run catalogue:import -- apply      # one transaction; commits only if every statement succeeds
 *
 * Report path: CATALOGUE_REPORT_PATH (default PROJECT_IMPORT_REPORT.md). Exit code 1 when the run failed or the
 * dataset has invalid records. Same environment variables as the app; schema must already be migrated.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { config } from "../src/config/env";
import { closePool } from "../src/database/pool";
import { runImport } from "../src/services/catalogue/importer";

async function main() {
  const mode = process.argv[2] ?? "";
  if (mode !== "dry-run" && mode !== "apply") throw new Error("Usage: catalogue-import <dry-run|apply>");
  const report = await runImport(mode === "dry-run");
  const out = path.resolve(process.env.CATALOGUE_REPORT_PATH?.trim() || "PROJECT_IMPORT_REPORT.md");
  writeFileSync(out, report.toMarkdown(`database \`${config().db.name}\``), "utf8");
  console.log(`Catalogue import (${mode}) finished: ${JSON.stringify(report.summary())} — report written to ${out}`);
  return report.failed || report.invalid.length > 0 ? 1 : 0;
}

main()
  .then(async (code) => { await closePool(); process.exit(code); })
  .catch(async (e) => { console.error(`catalogue-import: ${(e as Error).message}`); await closePool().catch(() => undefined); process.exit(1); });
