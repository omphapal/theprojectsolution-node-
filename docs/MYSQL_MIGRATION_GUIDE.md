# MySQL migration guide (Spring Boot/Flyway → Node.js)

The Node.js backend uses the **same MySQL 8 schema** as the Spring Boot API. Nothing is converted, renamed or dropped.

## What the Node migrator does

`backend-node/src/database/migrate.ts`, run with `npm run db:status` / `npm run db:migrate -- --yes`:

| Database it finds | What happens |
|---|---|
| Empty | Runs V1–V8 (byte-identical copies of the Flyway files) and V9, in order. |
| Migrated by Flyway (`flyway_schema_history`) | Every version Flyway recorded as successful counts as applied and is **never run again**. Only newer files run (V9; on a V6 database also V7 and V8). Flyway's table is not modified. Checksums are compared and differences reported as warnings. |
| Migrated by Node before (`node_schema_migrations`) | Only pending versions run. |
| Flyway recorded a **failed** version | Refuses. Nothing changes. Repair that database first. |
| Tables but no history table | Refuses (it will not guess what the schema is). |

Also:
- A MySQL named lock (`GET_LOCK`) stops two processes from migrating at once.
- Applied versions are recorded in `node_schema_migrations` (Flyway-applied ones are copied in with `source='flyway'`).
- MySQL cannot roll back DDL inside a transaction. If a file fails half-way, restore the backup taken before.
- `DB_AUTO_MIGRATE=false` by default: the website never changes the schema on its own.

## V9 (the only new migration)

`V9__node_runtime_state.sql` creates four new tables, nothing else:

| Table | Purpose |
|---|---|
| `node_schema_migrations` | Migration history (created by the migrator) |
| `admin_sessions` | Admin sign-in sessions (were in JVM memory) |
| `rate_limit_hits` | Rate-limit counters (were in JVM memory) |
| `security_events` | 24-hour log of refused requests (was in JVM memory) |

Reverse: `npm run db:rollback -- --to 8 --yes` runs `V9__node_runtime_state.down.sql` (drops only those tables and its
history row). Versions 1–8 are never rolled back by tooling; their reversal is a database restore.

## Procedure for a database with real data

1. **Back up**: export the database (phpMyAdmin → Export → SQL, or `mysqldump --single-transaction`). Keep the file
   off the server. Check it opens and ends normally.
2. **Rehearse on a copy**: import the export into a new, separate database (e.g. `tps_rehearsal`), point a local
   `.env.local` at it, and run:
   ```bash
   npm run db:status            # read-only: state, applied, pending, warnings
   npm run db:migrate -- --yes
   npm run db:status            # pending must be empty
   ```
   Then start the app against the copy (`npm run build && npm run start`) and run the staging checks in
   [HOSTINGER_DEPLOYMENT.md](HOSTINGER_DEPLOYMENT.md#7-staging-checks-all-must-pass-before-cutover).
3. Only then run the same two commands against the real database, during a quiet hour, right after a fresh export.

Never run `db:migrate` "to see what happens". `db:status` is the read-only way to look.

## Which database holds the real data?

- The **current live site is PHP** with its own database (not verified, see [DEPLOYMENT_REPORT.md](DEPLOYMENT_REPORT.md)).
  Its schema is not this application's schema. Moving PHP-era content (projects, enquiries) into this schema is a
  separate, data-mapping task. It is **not** done by these migrations.
- The catalogue (688 projects) is loaded from `backend-node/data/catalogue-dataset.json` with
  `npm run catalogue:import -- dry-run` and then `-- apply`. The import is idempotent and never overwrites existing records.
- A database previously used by the Spring Boot API (local `TheProjectSolution`, Flyway V6) is adopted as described above.

## Accounts and privileges

Use a separate DDL-capable account for migrations if you have one (`DB_MIGRATE_USERNAME`/`DB_MIGRATE_PASSWORD`, or the
Flyway names `FLYWAY_USERNAME`/`FLYWAY_PASSWORD`). On Hostinger there is usually one user per database with all
privileges on it; that works too.

## Tests

`backend-node/tests/integration/migrations.test.ts` checks every case above on throw-away `tps_test_*` databases:
fresh install, Flyway at V6 and at V8 (with existing data kept and Flyway history untouched), refusal of a failed
Flyway row, refusal of unknown schemas, and V9 rollback/re-apply. Run with `npm run test:backend:integration`.
