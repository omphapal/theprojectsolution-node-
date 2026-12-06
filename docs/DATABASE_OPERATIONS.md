# Database operations: TheProjectSolution (MySQL 8)

This guide applies the new schema (`V3`, then `V4`) and the catalogue import to your existing database. Follow it in order.

> **V4 (catalogue access).** `V4__catalogue_access_and_views.sql` runs automatically after V3 on the next start-up. It is additive: it re-creates the `chk_project_interests_kind` check constraint with one extra allowed value (`CATALOGUE`), because MySQL cannot widen a CHECK in place, and creates the `project_views` table. No row is changed or deleted. Tested on a copy that already held leads and enquiries: all were kept. Take the backup in step 3 first as usual.
**Never** run `DROP DATABASE` and never reset the database. Every step below keeps your existing rows.

## 0. Connection settings

The backend reads only environment variables. Credentials are never stored in code, in the frontend or in git (`.env` and `.env.local` are git-ignored).

| Variable | Value |
|---|---|
| `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3306` |
| `DB_NAME` | `TheProjectSolution` (the default in `application.yml`) |
| `DB_USERNAME` / `DB_PASSWORD` | `tps_app` and its password. Data access only, used by the running app. |
| `FLYWAY_USERNAME` / `FLYWAY_PASSWORD` | `tps_migrator` and its password. Schema migrations only. |

The JDBC URL comes from `backend/src/main/resources/application.yml`, with UTF-8, the UTC session time zone and Flyway enabled. Hibernate is set to `validate` and never changes the schema.

## 1. Inspect the existing database (read-only)

```
mysql -u root -p --table < scripts/db/inspect.sql > inspect-output.txt
```

The script lists the tables, columns, keys, foreign keys and check constraints, and whether `flyway_schema_history` exists. Read the output before changing anything.

### Existing schema without Flyway

Flyway **refuses to start** on a database that has tables but no `flyway_schema_history`. That protects your data.
- If `inspect-output.txt` shows the V1 and V2 tables exactly (`projects`, `taxonomies`, `enquiries`, `custom_requests`, `cms_records`, `analytics_events`, `audit_logs`, `admin_users`, `visitors`, `visitor_sessions`, `page_views`, `visitor_events`), run the migration once with these flags so Flyway records V2 as already applied and runs only V3:

  ```
  --spring.flyway.baseline-on-migrate=true --spring.flyway.baseline-version=2
  ```
- If the tables differ, **stop** and send the inspection output to the developer. A tailored migration is needed; don't force it.

## 2. Create the least-privilege accounts (once, as root)

1. Edit `scripts/db/create-app-users.sql` and replace both `CHANGE_ME` passwords with long random values.
2. Run it:

   ```
   mysql -u root -p < scripts/db/create-app-users.sql
   ```

| Account | Rights |
|---|---|
| `tps_app` | SELECT, INSERT, UPDATE and DELETE only |
| `tps_migrator` | Adds DDL rights |

Root is used only for this step and for backups. Tested on a scratch database: `tps_migrator` applied V1 to V3, `tps_app` ran the app and the import, and `tps_app` was refused CREATE TABLE and DROP TABLE.

Keep MySQL bound to `127.0.0.1` or a private network. Never expose port 3306 to the internet.

## 3. Back up and verify the backup

```
mysqldump -u root -p --single-transaction --routines --triggers --set-gtid-purged=OFF \
  --databases TheProjectSolution > TheProjectSolution-before-V3-$(date +%F).sql
```

Check that the file ends with `-- Dump completed`. Its `INSERT INTO` lines should cover every table that has rows (for example `grep -c "INSERT INTO" file`). Store a copy off the server.

## 4. Migrate (V3) and preview the import

```
cd backend && ./mvnw -o -s local-maven-settings.xml package -DskipTests
java -jar target/project-solution-api-1.0.0.jar --server.port=0 --app.catalogue.import=dry-run \
     --app.catalogue.report-path=../docs/PROJECT_IMPORT_REPORT.md
```

1. **Migration.** Start-up applies `V3__catalogue_leads_and_interests.sql`. It is additive: new tables, new nullable or defaulted columns on `projects`, and one widened check constraint on `taxonomies`. No row is deleted or rewritten. The one exception is that published projects get `content_status = 'PUBLISHED'`.
2. **Dry run.** The importer runs inside a transaction and **rolls back**, then writes the report. Read `docs/PROJECT_IMPORT_REPORT.md`:
   - "Invalid entries" must be 0.
   - "Counts verified" must be **yes**.
   - Check "Exact duplicates of records already in the database" and "Existing records updated". These are your own records that the import will link to rather than duplicate.

## 5. Apply the import

```
java -jar target/project-solution-api-1.0.0.jar --server.port=0 --app.catalogue.import=apply \
     --app.catalogue.report-path=../docs/PROJECT_IMPORT_REPORT.md
```

An administrator can also do this from **Admin → Catalogue & import**: "Preview (dry run)", then "Apply import".

The import is one transaction and is **idempotent**. Running it again inserts nothing; a test run showed 688 unchanged and 0 inserted.

## 6. Verify

```sql
USE TheProjectSolution;
SELECT version, success FROM flyway_schema_history ORDER BY installed_rank;          -- 1,2,3 all success = 1
SELECT source_file, source_section, COUNT(*) FROM project_sources GROUP BY 1,2;       -- 184/90/147/200, 52, 20 live
SELECT COUNT(*) FROM projects;                                                         -- your previous count + inserted
SELECT COUNT(*) FROM project_duplicate_candidates WHERE status = 'PENDING';            -- 16 to review in the admin
SELECT COUNT(*) FROM projects p WHERE NOT EXISTS (SELECT 1 FROM project_media m WHERE m.project_id = p.id); -- 0
```

Then, in a browser:
1. Open a project page and confirm the interest form appears.
2. Submit it and confirm the details unlock.
3. Check the enquiry under **Admin → Leads & enquiries**.

`node scripts/qa-gate-live.mjs https://your-site` runs the same 9 checks automatically.

## Rollback and recovery

- **Code only.** Redeploy the previous build. V3's additions are ignored by older code.
- **Data.** Restore the backup from step 3:

  ```
  mysql -u root -p < TheProjectSolution-before-V3-YYYY-MM-DD.sql
  ```

  This restores the pre-V3 schema, including `flyway_schema_history`. Enquiries received after the backup would be lost, so export them first from **Admin → Leads → Export CSV**.
- **Undo just the import.** Imported rows carry `import_batch_id`. To remove them, first delete `project_interests` that reference them; otherwise ON DELETE SET NULL keeps the leads but loses the project link. Then delete:

  ```sql
  DELETE FROM projects WHERE import_batch_id = <batch id>;
  ```

  Sources, taxonomy links, media and duplicate candidates cascade. **Take a backup first.**

## Retention and personal data

| Item | Rule |
|---|---|
| Leads | Deleted automatically after `LEAD_RETENTION_DAYS` (default 730) without activity, together with their enquiries and sessions |
| Expired sessions | Removed after 30 days |
| Admin activity | Every view, status change, note and export of lead data is written to `audit_logs` |
| Visitor analytics | Separate; see `docs/ANALYTICS.md` |
