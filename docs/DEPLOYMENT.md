# Deployment guide

How to run The Project Solution in production, and how to roll back. The repository has no hosting configuration
for a particular provider; this guide covers what any host needs. It has not been deployed by the people who wrote it,
so verify each step on your own server.

> For a single VPS, the ready-made Docker Compose stack (nginx, Next.js, API, MySQL, backups) and its step-by-step
> guide are in [PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md). This file stays the general reference.

## 1. What runs where

| Part | Technology | Listens on | Talks to |
| --- | --- | --- | --- |
| Website and admin | Next.js 16 (`npm run build && npm start`) | 3000 | the API, server-side, via `API_BASE_URL` |
| API | Spring Boot 4 (`backend/`, Java 17) | 8080, path `/api` | MySQL 8 |
| Database | MySQL 8.0 or 8.4 | 3306 | — |

Browsers never call the API host directly. Next.js forwards `/backend/*` to `API_BASE_URL`, so the admin session
cookie stays on the website's own domain and the API does not need CORS. Keep the API on a private network or
firewall it so only the Next.js server can reach port 8080.

## 2. Environment variables

Never commit real values. Locally they live in `.env.local` (frontend) and `backend/.env` (API); both are git-ignored.
On a server, set them in the service manager or the host's secret store.

**Frontend**

| Variable | Production value |
| --- | --- |
| `API_BASE_URL` | Internal URL of the API, e.g. `http://127.0.0.1:8080/api` (never `localhost` from a different machine) |
| `NEXT_PUBLIC_SITE_URL` | `https://www.theprojectsolution.in` |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Optional; also editable in Admin → Website content |

**API** (full list with comments in `backend/.env.example`)

| Variable | Notes |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | Production MySQL; do not assume it matches your local one |
| `DB_USERNAME`, `DB_PASSWORD` | Least-privilege app account (SELECT/INSERT/UPDATE/DELETE). **Not root.** |
| `FLYWAY_USERNAME`, `FLYWAY_PASSWORD` | Optional separate account with DDL rights for migrations |
| `SESSION_COOKIE_SECURE` | `true` in production (HTTPS only cookies) |
| `SESSION_TIMEOUT` | Idle admin session length, default `30m` |
| `FRONTEND_URL` | `https://www.theprojectsolution.in` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google admin sign-in (server only); see `docs/GOOGLE_ADMIN_LOGIN.md` |
| `ADMIN_OWNER_EMAIL` | The owner's Google email: full control, cannot be removed from the panel |
| `ADMIN_DEVELOPER_EMAIL`, `ADMIN_DEVELOPER_ENABLED` | Optional developer account; `false` (default) creates it disabled |
| `ADMIN_PASSWORD_LOGIN` | `true` keeps password sign-in for password accounts; `false` = Google only |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_DISPLAY_NAME` | Optional password administrator; see section 4 |
| `ANALYTICS_SALT` | Long random secret, keep stable |
| `STORAGE_LOCATION` | A persistent directory (uploads and images). Not a temporary or container-only path |
| `TRUSTED_PROXIES` | Address of your reverse proxy, so rate limits see real client IPs |

## 3. Database

1. Create the database once (do not drop or recreate an existing one):
   ```sql
   CREATE DATABASE IF NOT EXISTS TheProjectSolution CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
   ```
2. Create the app account and grant it only what it needs (see `docs/DATABASE_OPERATIONS.md`).
3. **Back up before every release that adds a migration**:
   ```bash
   mysqldump --single-transaction --routines --triggers -u <admin> -p TheProjectSolution > backup-$(date +%F).sql
   ```
4. Start the API. Flyway applies pending migrations (`backend/src/main/resources/db/migration`) before the app
   accepts requests and refuses to start if one fails. All migrations are additive; V7 adds
   `admin_users.last_login_at`, V8 adds the Google account columns (`email`, `google_subject`, `role`, `added_by`,
   `removed_at`) and makes `password_hash` optional. Existing accounts keep working with the `ADMIN` role.

## 4. Administrator access (Google sign-in)

There is no public sign-up, and nobody can choose their own role. Full steps: `docs/GOOGLE_ADMIN_LOGIN.md`.

1. Create the Google OAuth client and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
2. Set `ADMIN_OWNER_EMAIL` to the owner's Google address and restart the API. The owner account is created (or
   kept) as an active OWNER on every start; it cannot be disabled, removed or demoted from the panel.
3. The owner signs in at `https://www.theprojectsolution.in/admin/login` with **Continue with Google** and adds
   everyone else in **Settings → Authorized accounts** (role ADMIN or DEVELOPER).
4. Once everyone uses Google, set `ADMIN_PASSWORD_LOGIN=false` to turn off password sign-in.

Locked out (for example the owner's Google account is lost)? Change `ADMIN_OWNER_EMAIL` to another Google address you
control and restart the API; the new address becomes the protected owner.

## 5. Build and run

```bash
# API
cd backend
./mvnw -B -ntp verify                     # tests (needs Docker for the MySQL integration tests) and the jar
java -jar target/project-solution-api-1.0.0.jar
# or: docker build -t project-solution-api backend && docker run --env-file backend/.env -p 8080:8080 project-solution-api

# Website
npm ci
npm run build
npm start                                 # port 3000
```

Run both under a process manager (systemd, PM2, Docker restart policy) behind an HTTPS reverse proxy (nginx, Caddy)
that forwards to port 3000.

## 6. Checks after each release

| Check | Expected |
| --- | --- |
| `curl http://127.0.0.1:8080/api/actuator/health` | `{"status":"UP"}` |
| Open `/` and `/projects` | Pages load; project counts are not 0 |
| `curl -i https://www.theprojectsolution.in/backend/admin/accounts` (not signed in) | `401` |
| `curl -i https://www.theprojectsolution.in/backend/auth/google/start` | `302` to `accounts.google.com` with `redirect_uri=https://www.theprojectsolution.in/backend/auth/google/callback` |
| Continue with Google at `/admin/login` | Owner reaches the dashboard; an unlisted Google account sees "Access denied" |
| Response headers on `/` | `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options` present |

## 7. Rolling back

1. Redeploy the previous website build and API jar (keep the last two of each).
2. Database: migrations are additive, so the previous API version runs against the newer schema. Do not run a
   "down" migration. Restore the backup from step 3.3 only if data was damaged, and only after copying the current
   database aside.
3. Check section 6 again.

## 8. Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request: type check, dependency audit, production build and
browser tests for the website; unit tests, MySQL integration tests (throwaway Testcontainers database) and packaging
for the API. It deploys nothing. `.github/dependabot.yml` proposes dependency updates weekly. Turn on GitHub's
secret scanning and push protection in the repository settings once it is hosted on GitHub.
