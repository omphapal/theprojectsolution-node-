# Rollback guide

The current PHP website must remain available until the replacement has passed staging and the website plus database backups have been verified. The live FTP root has not been changed.

## VPS / Docker Compose release

1. Record the deployed Git tag and keep the prior frontend image, API image and database backup.
2. If the new release is unhealthy, check `docker compose ps` and service logs without printing secrets.
3. Check out the previous release tag and rebuild/restart using the commands in [PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md#5-updating-and-rolling-back).
4. Verify HTTPS, the home page, `/backend/actuator/health` behavior, admin authentication, forms and uploaded-file access.
5. The migrations are additive; do not run a destructive down migration. Restore a database only when data was damaged, and retain a copy of the current database first.

## FTP-hosted PHP site

FTP is not a rollback mechanism unless a complete, verified backup exists. Before cutover, retain the old website files and database export in a private location. If a replacement fails, restore the backed-up PHP tree to the verified document root and restore the matching database through the hosting provider. Confirm the original routes and admin access before calling the rollback complete.

Do not delete the original site as part of a cutover. No rollback can be claimed until a backup has been downloaded, checked and the database restore path is known.

## Node.js backend (Hostinger Node.js web app)

The Node.js backend replaces Spring Boot inside the Next.js app. Choose the smallest rollback that fixes the problem:

| Problem | Rollback |
|---|---|
| A bad release of the app | hPanel → the Node.js app → Deployments: redeploy the previous successful commit (or revert the commit on the deployed branch and redeploy). No database change is needed. |
| The domain was switched to the Node.js app and the site is broken | Point the domain back to the untouched PHP site in hPanel. Do not change MX/SPF/DKIM/DMARC records. The PHP files and database were left in place at cutover, so this is immediate. |
| The Node.js API misbehaves but a Spring Boot server is still available (VPS/local only; Hostinger Business cannot run Java) | Set `BACKEND_MODE=spring` and `API_BASE_URL=<spring-url>/api`, then **redeploy** (the switch is read at build time). `/backend/*` is proxied to Spring again and the Node routes are not used. |
| The V9 tables must go | `npm run db:rollback -- --to 8 --yes` against that database, after an export. It drops only `admin_sessions`, `rate_limit_hits`, `security_events` and `node_schema_migrations`; Spring Boot ignores them anyway, so this is rarely needed. |
| Data was damaged | Restore the export taken just before the change (phpMyAdmin → Import), after exporting the current state too. |

After any rollback, check the home page, a project page, the contact form, admin sign-in and `/backend/actuator/health`.
Admins sign in again after switching between backends (sessions are not shared between Spring and Node).

Keep the Java backend (`backend/`) in the repository until the Node.js backend has passed staging and run in production
for a while. The PHP backup must never be deleted.
