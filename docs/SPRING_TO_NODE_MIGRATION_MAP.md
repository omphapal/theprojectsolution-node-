# Spring Boot → Node.js migration map

This maps every part of the Spring Boot API (`backend/`) to its Node.js replacement (`backend-node/`). The Node.js
API runs inside the existing Next.js app, so there is one process to deploy on Hostinger.

- **Paths are unchanged.** The browser keeps calling `/backend/*`. The same API is also served at `/api/v1/*`.
- **JSON shapes, status codes and error messages are unchanged** unless this page lists a difference.
- **Database schema V1–V8 is unchanged.** Node adds V9 (`node_schema_migrations`, `admin_sessions`, `rate_limit_hits`,
  `security_events`); nothing existing is altered or dropped.
- `backend/` (Java) is kept in the repository and can be switched back to (see [ROLLBACK_GUIDE.md](ROLLBACK_GUIDE.md)).

## Framework pieces

| Spring Boot | Node.js | Notes |
|---|---|---|
| Embedded Tomcat, `server.servlet.context-path=/api` | Next.js Route Handlers `src/app/backend/[...path]/route.ts` and `src/app/api/v1/[...path]/route.ts` → `backend-node/src/http/dispatch.ts` | One process, same origin, no proxy hop. |
| `@RestController` / `@RequestMapping` | `backend-node/src/routes/*.ts` + `http/router.ts` | Router copies Spring's matching: literal beats variable beats catch-all; wrong method → 405. |
| `ApiExceptionHandler` | `http/dispatch.ts` `mapError` | Same bodies: `{status, error, message, path}`; validation adds `fields`. Unexpected errors never leak SQL or stack traces. |
| Bean Validation (`@Valid`, `@NotBlank`, `@Size` …) | `http/validate.ts` (Zod v4) | Messages copied: "must not be blank", "size must be between 0 and N", `must match "…"`. |
| Jackson | `utils/text.ts` `toJson` | Dates serialised as `Instant` strings (`2026-01-02T03:04:05Z`). |
| `JdbcTemplate`, JPA repositories | `database/pool.ts` (mysql2/promise) | Parameterised queries only. UTC session time zone, as the Java datasource forced. |
| `@Transactional` | `tx()` in `database/pool.ts` | Commit on return, rollback on throw. |
| `TransactionSynchronization.afterCommit` | `ctx.after` | Webhooks and log lines run only after a successful answer. |
| Flyway | `database/migrate.ts` + `backend-node/scripts/migrate.ts` | Reads `flyway_schema_history`, never re-runs a Flyway version. See [MYSQL_MIGRATION_GUIDE.md](MYSQL_MIGRATION_GUIDE.md). |
| Spring Security filter chain | `middleware/security.ts` | Same rules (below). |
| HTTP session (`JSESSIONID`, in JVM memory) | `services/sessions.ts`, table `admin_sessions`, cookie `TPS_SESSION` | Stored in MySQL because Hostinger may run several short-lived processes. Only a SHA-256 of the session ID is stored. |
| `CookieCsrfTokenRepository` | `middleware/security.ts` `checkCsrf` | Same `XSRF-TOKEN` cookie and `X-XSRF-TOKEN` header (double submit), plus an Origin check. |
| `RateLimitFilter` (in memory) | `middleware/rateLimit.ts`, tables `rate_limit_hits`, `security_events` | Same rules and limits. Windows are aligned to the clock. |
| `TurnstileFilter` | `middleware/turnstile.ts` | Same protected forms; Cloudflare outage still lets forms through. |
| `ActiveAdminFilter` | `security.ts` `authenticate` | A disabled or removed account, or a session older than `ADMIN_SESSION_MAX_AGE`, ends at the next request. |
| `BCryptPasswordEncoder(12)` | `bcryptjs`, cost 12 | Existing `$2a$`/`$2b$`/`$2y$` hashes verify unchanged; passwords over 72 bytes are refused, as in Spring. |
| `@Scheduled` jobs | `GET/POST /internal/cron/{task}` + Hostinger cron | See "Scheduled jobs". |
| Actuator `/actuator/health` | `routes/system.ts` | `{"status":"UP"}` / 503 `{"status":"DOWN"}`, no details. |
| `ImageIO` resize | `sharp` (already a Next.js dependency) | Same limits: 2000 px longest side, 60 M pixels, JPEG quality 85. |
| `CatalogueImportRunner` (`--app.catalogue.import=…`) | `npm run catalogue:import -- dry-run|apply` | Same report (`PROJECT_IMPORT_REPORT.md`) and exit codes. |
| `ProjectSolutionApplication` start-up (`AdminBootstrap`) | `services/startup.ts` | Runs once per process on the first request. |

## Endpoints

Every Java mapping was extracted from the controllers and is checked by `backend-node/tests/unit/routes.test.ts`, which
fails if a Java endpoint has no Node route, or if it would fall through to the CMS catch-all.

| Java controller | Node module | Endpoints |
|---|---|---|
| `AuthController`, `GoogleSignInController` | `routes/auth.ts` | `/auth/options`, `/auth/csrf`, `/auth/login`, `/auth/me`, `/auth/logout`, `/auth/google/start`, `/auth/google/callback` |
| `AdminAccountController`, `AuthorizedAccountController` | `routes/auth.ts` | `/admin/accounts` (GET, POST), `/admin/accounts/{id}` (PATCH, DELETE), `/admin/account/password` |
| `ProjectController`, `TaxonomyController` | `routes/projects.ts` | `/projects`, `/projects/{slug}`, `/projects/{slug}/related`, `/domains`, `/branches`, `/degrees`, `/project-types`, `/technologies`, `/admin/projects/**`, `/admin/{domains,branches,technologies}` |
| `CatalogueController` | `routes/catalogue.ts` | `/catalogue/projects`, `/catalogue/projects/{slug}`, `/catalogue/sitemap`, `/catalogue/domains`, `/catalogue/themes`, `/catalogue/project-types`, `/catalogue/recommend` |
| `LeadController`, `AdminLeadController` | `routes/leads.ts` | `/leads/interest`, `/leads/catalogue`, `/leads/custom`, `/leads/me`, `/leads/forget`, `/leads/activity`, `/catalogue/projects/{slug}/details`, `/admin/leads/**` |
| `CmsController` | `routes/cms.ts` | `/faqs`, `/testimonials`, `/articles`, `/articles/{slug}`, `/content/**`, `/admin/{*resource}`, `PUT/DELETE /admin/{kind}/{id}`, `PATCH …/publish`, `/admin/topic-imports/{id}/status` |
| `EnquiryController` | `routes/enquiries.ts` | `/enquiries`, `/admin/enquiries`, `/admin/enquiries/{id}/status` |
| `CustomRequestController` | `routes/customRequests.ts` | `/requests/custom`, `/admin/custom-requests/**` (including file download) |
| `GitHubController` | `routes/github.ts` | `/github/inspect` |
| `AnalyticsController`, `VisitorSessionsController` | `routes/analytics.ts` | `/analytics/events`, `/admin/analytics/**` |
| `MediaController` | `routes/media.ts` | `/media/{key}`, `/admin/media/**` |
| `AdminCatalogueController` | `routes/catalogueAdmin.ts` | `/admin/catalogue/**` |
| `AdminNotesController`, `AdminNotifications`, `DatabaseExplorerController`, `DeveloperController`, `OverviewController`, `AuditController`, `SecurityOverviewController` | `routes/admin.ts` | `/admin/notes`, `/admin/notifications/**`, `/admin/database/**`, `/admin/developer/status`, `/admin/dashboard`, `/admin/overview`, `/admin/audit-logs`, `/admin/security/overview` |
| Actuator; `@Scheduled` jobs | `routes/system.ts` | `/actuator/health`, `/internal/cron`, `/internal/cron/{task}` (new) |

## Access rules (SecurityConfig → `middleware/security.ts`)

| Path | Who |
|---|---|
| Sign-in, CSRF, public forms, lead endpoints, `/analytics/events`, `/github/inspect`, `POST /catalogue/recommend` | Anyone (CSRF still required for writes) |
| `GET /projects/**`, `/catalogue/**`, `/content/**`, `/media/**`, taxonomy lists, `/faqs`, `/testimonials`, `/articles/**`, `/actuator/health` | Anyone |
| `/admin/accounts/**` | Owner |
| `/admin/developer/**`, `/admin/account/password` | Admin or Developer |
| Other `/admin/**` | Admin (Owner includes Admin) |
| `/internal/cron/**` | Holder of `CRON_SECRET` (`X-Cron-Key` header); answers 404 otherwise |

## Scheduled jobs

| Java `@Scheduled` | Node | Default schedule on Hostinger |
|---|---|---|
| `AnalyticsRetention` (03:30 UTC) | `/internal/cron/analytics-retention` | Daily |
| `LeadRetention` (03:45 UTC) | `/internal/cron/lead-retention` | Daily |
| Session expiry (in JVM) | `/internal/cron/housekeeping` (expired `admin_sessions`, old rate-limit counters, 24 h security log) | Hourly or daily |
| — | `/internal/cron/retention` runs all three | Daily |

Each task deletes in batches and stops after 90 seconds. A run that is cut short is finished by the next run.

## Deliberate differences

These are changes in behaviour. Each one either fixes a Java defect or is needed to run on Hostinger.

| # | Difference | Why |
|---|---|---|
| 1 | `GET /articles/{slug}` is public. In Java it answered 401 to visitors because SecurityConfig only listed `/articles`. | Defect fix. The controller only returns published articles. |
| 2 | `PATCH /admin/topic-imports/{id}/status` saves the new status. In Java the method had no `@Transactional`, so the change was not saved. | Defect fix. |
| 3 | Admin sessions are stored in MySQL (`admin_sessions`) instead of JVM memory. **Everyone is signed out once at cutover** (the Java session cookie means nothing to Node). | Hostinger may restart or run several processes. |
| 4 | Rate-limit counters are in MySQL and windows are aligned to the clock (e.g. 10:00–10:05), not to a client's first request. If MySQL is unreachable the request is allowed and logged. | Same reason as 3. |
| 5 | The client address comes from `X-Forwarded-For` (right-most untrusted entry). A Route Handler cannot see the TCP peer. | Next.js limitation. Must be checked on Hostinger (see [HOSTINGER_DEPLOYMENT.md](HOSTINGER_DEPLOYMENT.md)). |
| 6 | Timestamps have millisecond precision in JSON (Java printed up to microseconds). | JavaScript `Date`. The frontend parses both. |
| 7 | Scheduled jobs run when Hostinger cron calls `/internal/cron/…`, not inside the app. | No background workers on Hostinger Business. |
| 8 | GitHub inspection results and the catalogue are cached per process (15 min / 60 s), as in Java, but each Hostinger process has its own cache. | Same as Java per instance. |
| 9 | `/admin/developer/status` reports `runtime.node` instead of `runtime.java` and adds `storage` (location, exists, writable, inside the deployed build). The developer page shows the right label. | Runtime changed; storage check needed on Hostinger. |
| 10 | Requests from the site's own server-side rendering (in-process) are not rate-limited per client. | They have no client address; otherwise every visitor would share one counter. |
| 11 | `github.com/../x` style addresses are refused before the URL is normalised (Java's `URI` kept the dots and refused them later). | Same result as Java; the Node URL parser would otherwise resolve the dots. |
| 12 | If `sharp` cannot load on the host, media uploads are stored without resizing and say `optimised: false`. | Native module availability on shared hosting. |

## What did not change

- Database tables, columns and data (V1–V8).
- Cookie names `XSRF-TOKEN` and `tps_lead`, the lead token hashing, the CSV formats, the upload rules and limits,
  file storage layout (`STORAGE_LOCATION`, `media/` sub-folder), and the image URLs `/backend/media/{key}`.
- Environment variable names (`DB_*`, `GOOGLE_*`, `ADMIN_*`, `STORAGE_LOCATION`, `ANALYTICS_SALT`, …).
- The frontend (no redesign). The only frontend edits are: fonts are self-hosted (same fonts), server-side API calls
  go in-process, and the developer page shows "Node.js" instead of "Java".
