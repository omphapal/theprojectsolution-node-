# Deploying on Hostinger Business (Node.js web app)

**Audience:** whoever deploys the site. **Cost:** ₹0 extra. Everything here uses features included in the Business
web hosting plan. No VPS and no paid third-party service is needed.

The whole site (pages + API) is one Next.js app. Hostinger builds it from the Git repository and runs it as a
managed Node.js web app. MySQL is a Hostinger MySQL database on the same plan.

> Status: this guide has **not yet been run on Hostinger**. Items marked **VERIFY** must be checked on the staging
> site before cutover. See [DEPLOYMENT_REPORT.md](DEPLOYMENT_REPORT.md).

## 1. Hostinger limits that shaped the design

From Hostinger's documentation (checked December 2026; re-check, it changes):

| Hostinger limit | What the app does |
|---|---|
| No always-running processes: workers and timers stop on deploy or restart | No background workers. Scheduled clean-up is an HTTP endpoint called by Hostinger cron (section 6). |
| Each request is stopped after **120 seconds** | Route handlers set `maxDuration = 120`. Cron tasks stop themselves after 90 s and resume on the next run. Large catalogue imports use the CLI, not the admin button. |
| No inbound WebSockets | Nothing uses WebSockets. The admin dashboard polls (every 60 s), as before. |
| Deployments overwrite the app's files | Private uploads and the media library go to `STORAGE_LOCATION`, which **must be outside the app folder** (section 4). |
| Cron jobs run in UTC, max 30 min, one command ≤ 255 characters, no `%` character, and **no access to the app's environment variables** | The cron command is a short `curl` with the key written into it (section 6). |
| MySQL `event_scheduler` is not available | Not used. |
| Process limit (NPROC 120) shared by all sites on the plan | Small DB pool (`DB_POOL_MAX=5`). Keep other Node apps on the plan to a minimum. |
| Several processes may run, and they restart at any time | Sessions, rate-limit counters and the refusal log live in MySQL, not in memory. |

## 2. Before anything else: back up the current PHP site (do not skip)

The live PHP site must keep working until staging passes. **Do not delete or overwrite it.**

1. hPanel → Files → Backups (or File Manager): download a full copy of the current website files. Keep it off the server.
2. hPanel → Databases → phpMyAdmin → Export: export the PHP site's database (SQL). Keep it off the server.
3. Open both downloads and check they are complete (file count; the SQL file ends normally).
4. Write down the current DNS records (hPanel → Domains → DNS / Nameservers), **especially MX, SPF, DKIM, DMARC**
   (email). Nothing in this guide changes DNS or email records.

## 3. Create the staging site and database

1. hPanel → Websites → Add website → **Node.js web app**. Use a staging subdomain (e.g. `staging.theprojectsolution.in`),
   **not** the main domain.
2. Connect the GitHub repository, branch `migration/springboot-to-nodejs` (later: `main`).
3. Build settings:
   - Node.js version: **22.x**
   - Install: `npm ci`
   - Build: `npm run build`
   - Start: `npm run start`
   - Output / root directory: the repository root (where `package.json` is).
4. hPanel → Databases → MySQL: create a **new** database and user for staging (do not reuse the PHP database).
   Note the host Hostinger shows (often `localhost`; **VERIFY**).

## 4. Environment variables (hPanel → the app → Environment variables)

Set these in hPanel only. **Never commit them.** `.env.example` lists every variable.

| Variable | Staging value |
|---|---|
| `NEXT_PUBLIC_SITE_URL`, `FRONTEND_URL` | `https://staging.theprojectsolution.in` (build-time: redeploy after changing) |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` | From step 3.4 |
| `STORAGE_LOCATION` | A folder **outside** the app, e.g. `/home/<user>/tps-storage-staging` (**VERIFY**, section 4.1) |
| `ANALYTICS_SALT` | 64 random hex characters (`openssl rand -hex 32` on any computer). Required. |
| `CRON_SECRET` | 48+ random characters, letters and digits only (no `%`) |
| `ADMIN_OWNER_EMAIL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | As used today (Google sign-in). Add the staging callback `https://staging.theprojectsolution.in/backend/auth/google/callback` to the Google OAuth client. |
| `SESSION_COOKIE_SECURE` | `true` (default in production) |
| `TRUSTED_PROXIES` | Leave default until section 4.2 is checked |
| `DB_AUTO_MIGRATE` | `false` (run migrations deliberately, section 5) |
| Optional | `TURNSTILE_SECRET_KEY` + `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `GITHUB_TOKEN`, `ENQUIRY_WEBHOOK_URL` |

Runtime values (database, secrets) take effect after **Restart**. `NEXT_PUBLIC_*` values need a **Redeploy**.

### 4.1 VERIFY: persistent storage

Hostinger replaces the app folder on every deploy, so uploads inside it would be lost.

1. Deploy, sign in as admin, open **Admin → Developer**. The `storage` block shows `location`, `exists`, `writable` and
   `insideDeployment`. It must say `writable: true` and `insideDeployment: false`.
2. Upload a picture in Admin → Media, redeploy, and check the picture still loads.
3. If the folder outside the app is not writable, stop and choose another path under your home folder. **Do not**
   use `public_html` (that would make private student files downloadable).

### 4.2 VERIFY: client IP addresses (rate limits)

The API reads the visitor address from `X-Forwarded-For`. On staging, submit an enquiry, then open Admin → Security
and check the refusals are reported with your real network (after 8 enquiries in an hour the 9th is refused).
If every visitor appears as the same address, rate limits would hit everyone at once: set `TRUSTED_PROXIES` to the
proxy address shown, or report it before cutover.

## 5. Database

### Staging (empty database)

From your computer, with the staging database credentials in a git-ignored `.env.local` (Hostinger allows remote MySQL
only if enabled in hPanel → Databases → Remote MySQL; otherwise use SSH if available on the plan — **VERIFY**):

```bash
npm run db:status                 # changes nothing
npm run db:migrate -- --yes       # creates V1–V9 on the empty database
npm run catalogue:import -- dry-run
npm run catalogue:import -- apply # 688 catalogue records
```

### Existing production data

The PHP site's data and the Spring Boot database are separate topics; see [MYSQL_MIGRATION_GUIDE.md](MYSQL_MIGRATION_GUIDE.md)
before touching any database that holds real data. Always take a fresh export first.

## 6. Scheduled jobs (Hostinger cron)

hPanel → Advanced → Cron Jobs → Custom command. Cron jobs do not see the app's environment variables, so the key is
written in the command (it stays inside hPanel). Daily at 03:30 UTC:

```
curl -fsS -m 110 -X POST -H "X-Cron-Key: <CRON_SECRET>" https://staging.theprojectsolution.in/api/v1/internal/cron/retention
```

The command must stay under 255 characters and contain no `%`. A healthy run answers `{"ok":true,…}`. Without a
correct key the endpoint answers 404.

## 7. Staging checks (all must pass before cutover)

- [ ] `https://staging…/api/v1/actuator/health` → `{"status":"UP"}`
- [ ] Home, project list, a project page, articles, FAQ, contact load without errors
- [ ] Unlock the catalogue (lead form); full project details appear
- [ ] Contact enquiry and Customize My Project (with a picture and a PDF) succeed; both appear in Admin
- [ ] Download the uploaded PDF from Admin; redeploy; download it again (section 4.1)
- [ ] Admin sign-in with Google (owner); sign-out; a disabled account is refused
- [ ] Admin → Developer: database UP, migrations V1–V9, storage writable and outside the build
- [ ] Media upload, replace, delete; image URL `/backend/media/…` loads
- [ ] Cron command answers `ok: true`
- [ ] Rate limits see real client addresses (section 4.2)

## 8. Cutover (only after section 7 passes)

1. Final export of whatever database the live site uses (keep it).
2. Point the main domain to the Node.js app in hPanel (Websites → the app → domain), **without changing MX/SPF/DKIM/
   DMARC records**. Keep the PHP files and database untouched as the fallback.
3. Update `NEXT_PUBLIC_SITE_URL`/`FRONTEND_URL` to `https://theprojectsolution.in`, add the production Google callback,
   redeploy.
4. Everyone must sign in again once (sessions are new). Old PHP URLs (`/project.php?slug=…`, `/projects.php`, …) redirect
   permanently (next.config.ts).
5. Re-run section 7 on the live domain. If anything fails, follow [ROLLBACK_GUIDE.md](ROLLBACK_GUIDE.md).

## Compromises (stated honestly)

- No real-time push: the admin dashboard refreshes by polling every 60 s.
- Clean-up runs once a day via cron instead of continuously.
- Requests over 120 s are cut off by Hostinger. Only the full catalogue import can take that long; use the CLI.
- Rate limiting depends on Hostinger forwarding the real client address (section 4.2).
- If `sharp` cannot load on the server, uploaded pictures are stored at their original size (they still work).
- Backups: Hostinger's own backups cover files and databases. `BACKUP_STATUS_FILE` monitoring from the VPS setup does
  not apply; the dashboard will show "Backups are not being monitored" until a status file is provided.
