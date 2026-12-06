# Project Solution API

The Java 17 / Spring Boot 4.2 backend for the Next.js application. For endpoint evidence and remaining frontend contracts, see `../docs/FRONTEND_BACKEND_MAPPING.md` and `../docs/IMPLEMENTATION_REPORT.md`.

## Windows PowerShell local development

Requirements: JDK 17, Windows PowerShell, Docker Desktop with Linux containers for Compose and MySQL Testcontainers. Maven is provided by the checked-in wrapper.

```powershell
java -version
.\mvnw.cmd -v
Copy-Item .env.example .env
# Edit .env and replace every placeholder before starting services.
docker compose up -d mysql
docker compose up -d --build
.\mvnw.cmd test
.\mvnw.cmd clean package
Start-Process http://localhost:8080/api/swagger-ui.html
docker compose down
```

The Compose file builds/starts both database and API with `docker compose up -d --build`. It binds local ports to loopback. Set `ADMIN_USERNAME` and a unique `ADMIN_PASSWORD` (minimum 14 characters) in the local `.env` before first startup. Restarting with an existing username does not replace its password. There is no source-controlled default administrator. Admin sign-in with Google (owner, authorized accounts, roles) is described in `docs/GOOGLE_ADMIN_LOGIN.md`.

For a separately installed MySQL 8 database, create a database named `project_solution` with `utf8mb4_0900_ai_ci`, create a least-privileged application user, and set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in the process environment before running the wrapper. Flyway applies migrations at application startup; schema changes must be new versioned migration files.

Example one-time SQL from a privileged MySQL prompt (replace the password securely before execution):

```sql
CREATE DATABASE project_solution CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'project_solution'@'localhost' IDENTIFIED BY 'REPLACE_WITH_A_LONG_UNIQUE_SECRET';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON project_solution.* TO 'project_solution'@'localhost';
```

Set the application variables in the current PowerShell process from your secret manager or local environment. Do not put production secrets into command history or commit them. Flyway runs automatically when `spring-boot:run` starts; `mvnw flyway:migrate` is intentionally not used because this project does not declare the separate Flyway Maven plugin.

## Configuration

`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `SERVER_PORT`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_DISPLAY_NAME`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `ADMIN_OWNER_EMAIL`, `ADMIN_DEVELOPER_EMAIL`, `ADMIN_DEVELOPER_ENABLED`, `ADMIN_PASSWORD_LOGIN`, `SESSION_COOKIE_SECURE`, `FRONTEND_URL`, and `STORAGE_LOCATION` are supported.

Analytics and abuse protection (see `docs/ANALYTICS.md` in the repository root):

| Variable | Default | Purpose |
|---|---|---|
| `ANALYTICS_SALT` | empty → random per process (warning logged) | HMAC key for visitor/session digests. **Set a random 32+ character value in production** and keep it secret. |
| `ANALYTICS_RETENTION_DAYS` | `395` | Daily purge of analytics rows older than this; `0` disables. The legacy `analytics_events` table is never purged. |
| `ANALYTICS_TZ_OFFSET` | `+05:30` | Day boundaries for dashboard buckets. |
| `RATE_LIMIT_ENABLED` | `true` | Login 10/5 min, enquiry 8/h, Customize My Project request 5/h, Unlock Projects enquiry 6/h, GitHub repository check 20/h, analytics 300/5 min per client. |
| `GITHUB_TOKEN` | empty (unauthenticated: 60 GitHub API requests/hour per server IP) | Optional read-only token for `POST /github/inspect`. Use a fine-grained token with no repository permissions (public data only). Never sent to the browser or logged. |
| `GITHUB_API_BASE` | `https://api.github.com` | Only for tests (a local stub). Must be https, or http on loopback. |
| `GITHUB_TIMEOUT_MS` | `6000` | Per-call timeout for repository checks; a check makes at most 7 calls and is cached (15 min success, 2 min failure). |
| `UPLOAD_MAX_FILES` | `8` | Files per Customize My Project request. |
| `UPLOAD_MAX_FILE_MB` | `10` | Size limit per file (also sets `spring.servlet.multipart.max-file-size`; the request limit is 90 MB). |
| `MEDIA_MAX_FILE_MB` | `8` | Size limit for pictures uploaded in the admin Images library (`app.media.max-file-mb`). Must not exceed `UPLOAD_MAX_FILE_MB`. |
| `TRUSTED_PROXIES` | loopback | Peers whose `X-Forwarded-For` is honoured (exact addresses). Add the Next server / load balancer address. |

### Client addresses behind the Next proxy (deployment requirement)

Browsers call the Next server, which rewrites `/backend/*` to this API. Verified on Next 16.4: the rewrite **does not add** the client's address. It only passes through an `X-Forwarded-For` header that already arrived. So:

- **Next exposed directly to the internet:** every visitor shares one rate-limit bucket (one site-wide limit of 8 enquiries/hour), and clients can forge `X-Forwarded-For`. The API logs a one-time warning when it sees this.
- **Required:** put a reverse proxy or CDN in front of Next that **overwrites** the header with the real peer address. Keep `TRUSTED_PROXIES` to the address the Next server connects to the API from. For example, in nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;   # overwrite, do not append client-supplied values
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Cloudflare and most managed hosts already set this header. With Cloudflare, also restrict the origin to Cloudflare IP ranges so the header cannot be forged by connecting to the origin directly.

## Tests

`.\mvnw.cmd test` runs unit tests always and the MySQL integration tests (`MysqlMigrationTest`, `AnalyticsIntegrationTest`) when Docker is available (Testcontainers `mysql:8.4`) **or** when an existing empty database is supplied:

```powershell
$env:IT_DB_URL = "jdbc:mysql://127.0.0.1:3306/ps_it?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true"
$env:IT_DB_USERNAME = "..."; $env:IT_DB_PASSWORD = "..."
.\mvnw.cmd test
```

Use a throwaway database: Flyway migrates it and the tests write rows. `SESSION_COOKIE_SECURE=true` is required behind HTTPS in production. Keep `.env`, database backups, and `storage/` private.

For local installation, use root `.env.example` only as guidance for public site configuration; copy `backend/.env.example` to `backend/.env`. The Next frontend's `API_BASE_URL` should target `http://localhost:8080/api` in development; its same-origin `/backend/*` proxy handles browser requests and session cookies.

## Data and operations

- No project, CMS, account or analytics fixtures are inserted into business tables. Empty public catalogue responses are truthful until records are added.
- Custom-request files are private in `STORAGE_LOCATION`; names are replaced by random UUIDs and their metadata (original name, type, size, SHA-256) is in `custom_request_files`. Only JPG, PNG, WebP and PDF are accepted, checked by extension, declared type and file signature. Admins download them from the Custom project requests module (`GET /admin/custom-requests/{id}/files/{fileId}`, session + admin role, sent as an attachment with `nosniff` and a sandbox CSP); there are no public file URLs. Back up `STORAGE_LOCATION` together with the database.
- The Next.js `/backend` rewrite buffers request bodies; `experimental.proxyClientMaxBodySize` in `next.config.ts` is set to 90 MB to match the API (the default 10 MB silently truncated larger uploads).
- Actuator endpoints are `/api/actuator/health`, `/api/actuator/info`, and `/api/actuator/metrics`; health details are hidden.
- Swagger UI: `/api/swagger-ui.html`; OpenAPI JSON: `/api/v3/api-docs`. Restrict docs access at the production edge.
- Backup and restore guidance: `../docs/DATABASE_DESIGN.md`.
- **Before deploying migration V6 (admin control center)**, back up the database and `STORAGE_LOCATION`, e.g. `mysqldump --single-transaction --routines project_solution > backup-before-v6.sql`. V6 only adds columns, indexes and tables (`admin_notes`, `admin_notifications`, `media_assets`, `leads.share_activity`, `custom_requests.project_name/domain/follow_up_on`, `project_interests.follow_up_on`); it deletes nothing. It renames two custom-request statuses (IN_REVIEW → UNDER_REVIEW, RESPONDED → CLARIFICATION) and records each rename in `enquiry_status_history`, so the change is visible and reversible. Run it on a copy first if you can.
- Admin Images (`media_assets`) are public website pictures stored in `STORAGE_LOCATION/media` and served read-only at `GET /api/media/{uuid}.{jpg|png|webp}` (nosniff, sandbox CSP). They are separate from students' private request files. Large JPG/PNG uploads are resized to at most 2000 px. Back up `storage/media` with the database.
- Notifications are shown only in the admin dashboard; nothing is sent by WhatsApp or email. Notifications older than 180 days and orphaned notes are removed by the nightly lead-retention job.
- Browsing (`project_views`) is linked to a student only after they separately opt in (`leads.share_activity`); turning it off (`POST /leads/activity {"share": false}`) deletes the recorded history.
