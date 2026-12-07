# Environment setup

The application has three production parts: a Next.js frontend, a Spring Boot API and a MySQL database. Use [`.env.example`](../.env.example), [`backend/.env.example`](../backend/.env.example) and [`deploy/.env.production.example`](../deploy/.env.production.example) as variable-name references only. Never copy real values into source control or documentation.

## Frontend

- Node.js 22 or newer.
- `API_BASE_URL`: private URL of the Spring API, ending in `/api` (for example, `http://api:8080/api` inside the Compose network).
- `NEXT_PUBLIC_SITE_URL`: canonical HTTPS website address.
- Optional public settings: `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_UPLOAD_MAX_FILES`, `NEXT_PUBLIC_UPLOAD_MAX_FILE_MB`, and `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
- `MEDIA_HOST` is optional and controls allowed remote image hosts.

The browser calls same-origin `/backend/*`; Next.js proxies those requests to the API. Keep the API private behind the frontend/reverse proxy. This proxy and session behavior need the Next.js server and do not come from FTP file transfer alone.

## Backend

- Java 17 or newer and the Maven wrapper.
- MySQL 8 with a least-privilege app account. Flyway applies the checked-in V1–V8 migrations at startup.
- Database settings: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`; optionally separate `FLYWAY_USERNAME` and `FLYWAY_PASSWORD` for schema changes.
- Public URL and session settings: `FRONTEND_URL`, `SERVER_PORT`, `SESSION_COOKIE_SECURE=true` for HTTPS, and the admin session policy.
- Admin identity: owner Google OAuth settings and allowlisted accounts, or an explicitly configured password account. Do not invent or commit an administrator password.
- Persistent files: `STORAGE_LOCATION` for private request uploads and public admin media. Back it up with the database.
- Security/operations: `ANALYTICS_SALT`, `TRUSTED_PROXIES`, rate-limit settings, optional Turnstile secret and optional read-only GitHub token. Keep secret values in a secret store or mounted files.

The checked-in backend template also names `DB_POOL_MAX`, `DB_POOL_MIN`, `SESSION_TIMEOUT`, `ANALYTICS_TZ_OFFSET`, `CATALOGUE_IMPORT`, `CATALOGUE_REPORT_PATH`, `LEAD_RETENTION_DAYS`, `ENQUIRY_WEBHOOK_URL`, `RATE_LIMIT_ENABLED`, `RATE_LIMIT_OVERRIDES`, `GITHUB_API_BASE`, `GITHUB_TIMEOUT_MS`, `UPLOAD_MAX_REQUEST_MB`, `BACKUP_STATUS_FILE`, `BACKUP_MAX_AGE_HOURS`, `ALERT_REFUSED_PER_HOUR` and `ALERT_DENIED_SIGN_INS_PER_HOUR`. The production Compose template additionally uses `SITE_URL`, `SERVER_NAME`, `CANONICAL_HOST`, `TLS_CERT_DIR`, `BACKUP_HOST_DIR`, `RETAIN_DAILY`, `RETAIN_WEEKLY`, `RETAIN_MONTHLY` and `BACKUP_OFFSITE_CMD`. See the linked example files for comments and defaults; values are intentionally not copied here.

See [backend/README.md](../backend/README.md), [DEPLOYMENT.md](DEPLOYMENT.md), [GOOGLE_ADMIN_LOGIN.md](GOOGLE_ADMIN_LOGIN.md) and [SECURITY_OPERATIONS.md](SECURITY_OPERATIONS.md) for details.

## Production Compose

`deploy/.env.production` contains non-secret site/host settings and is git-ignored. Create the secret files with `deploy/secrets/create-secrets.sh` on the target server. Provide TLS certificate files through the configured certificate directory. Do not upload `.env`, `deploy/secrets/`, database dumps or private uploads into the public document root.

The live FTP account has not been verified to provide Node.js, Java, MySQL, process management, a reverse proxy or TLS configuration. Do not place these settings or secrets in the live PHP tree.

## Node.js backend (replaces the Spring Boot API)

Since the migration, the API runs inside the Next.js app; there is no separate Java process. All variables are listed
with comments and defaults in [`.env.example`](../.env.example). Their names and defaults match the Spring ones above,
so an existing `backend/.env` keeps working.

- **Local development:** copy `.env.example` to `.env.local` (git-ignored), point `DB_*` at a local MySQL database,
  then `npm run db:status`, `npm run db:migrate -- --yes`, `npm run catalogue:import -- apply`, `npm run dev`.
- **Production (Hostinger):** set the variables in hPanel → the app → Environment variables, never in Git.
  See [HOSTINGER_DEPLOYMENT.md](HOSTINGER_DEPLOYMENT.md#4-environment-variables-hpanel--the-app--environment-variables).
- **New variables:** `CRON_SECRET` (24+ characters; enables `/internal/cron/*`), `BACKEND_MODE` (`spring` = rollback
  to the Java API at `API_BASE_URL`), `DB_AUTO_MIGRATE` (default `false`), `ALLOWED_ORIGINS` (extra trusted origins).
- `API_BASE_URL` is only used with `BACKEND_MODE=spring`.
- **Tests:** integration tests use their own `tps_test_*` databases; give them an account that may create databases
  in a git-ignored `.env.test.local` (`TEST_DB_USERNAME`, `TEST_DB_PASSWORD`). See
  [NODE_BACKEND_ARCHITECTURE.md](NODE_BACKEND_ARCHITECTURE.md#tests).
