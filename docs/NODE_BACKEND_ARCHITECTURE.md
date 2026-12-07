# Node.js backend architecture

The Spring Boot API is replaced by TypeScript code that runs **inside the Next.js app** (Node.js 22, Next.js 16 Route
Handlers). One process serves the pages and the API, which is what Hostinger's managed Node.js hosting runs.
Endpoint-by-endpoint mapping: [SPRING_TO_NODE_MIGRATION_MAP.md](SPRING_TO_NODE_MIGRATION_MAP.md).

## Layout

```
src/app/backend/[...path]/route.ts   → /backend/*   (the path the frontend has always used)
src/app/api/v1/[...path]/route.ts    → /api/v1/*    (same handlers, versioned public path)
src/instrumentation.ts               registers the in-process dispatcher for server-side rendering
backend-node/
  src/config/env.ts                  all environment variables, validated once (Zod), defaults match Spring's
  src/database/pool.ts               mysql2/promise pools (app + migration), tx() helper
  src/database/migrate.ts            Flyway-aware migrator (see MYSQL_MIGRATION_GUIDE.md)
  src/database/migrations/           V1–V8 copied byte-for-byte from Spring + V9 (+ V9 down)
  src/http/                          dispatch pipeline, router, context, body/multipart parsing, errors, validation
  src/middleware/                    security (CSRF, authentication, roles), rate limits, Turnstile
  src/routes/                        one file per former controller group
  src/services/                      business logic ported from the Java services
  src/repositories/                  SQL for admin users
  scripts/                           migrate.ts, catalogue-import.ts (CLI)
  data/catalogue-dataset.json        the 688-record catalogue dataset (from the Java resources)
  tests/                             unit + integration tests (Vitest)
```

## Request pipeline (`src/http/dispatch.ts`)

1. Normalise the path (strip `/backend` or `/api/v1`, reject `..`, encoded slashes, over-long paths).
2. Client address from `X-Forwarded-For` (only trusted proxies are believed; `TRUSTED_PROXIES`).
3. Body size limit (multipart limits per upload policy).
4. `ensureStartup()` once per process: config check, optional auto-migrate (off by default), admin bootstrap.
5. Rate limits (MySQL counters in `rate_limit_hits`; same buckets and limits as the Java filter). Skipped for
   in-process server-side rendering calls, which have no client address of their own.
6. Turnstile (when configured) on public forms.
7. CSRF: double-submit cookie `XSRF-TOKEN` / header `X-XSRF-TOKEN` (the frontend already sent this to Spring). Exempt:
   the Google callback and `/internal/cron/*` (which uses its own key).
8. Authentication: `TPS_SESSION` cookie → `admin_sessions` row (SHA-256 of the token), idle and absolute expiry,
   account still enabled and role unchanged.
9. Authorisation: the same path/role table as `SecurityConfig` (OWNER, ADMIN, EDITOR, VIEWER).
10. Route handler → JSON response with the same shapes and status codes as Spring (errors as `{status, error, message, path}`).
11. After-response jobs (notifications, webhooks) run via `after()` within the request's time limit.

## Security

| Concern | Implementation |
|---|---|
| Passwords | bcryptjs, cost 12; existing Spring `$2a$`/`$2b$`/`$2y$` hashes verify unchanged; constant-time dummy compare for unknown users |
| Sessions | Random 32-byte token, only its hash stored; HttpOnly, SameSite=Lax, Secure in production; new session on sign-in; 30 min idle, 12 h max |
| CSRF | Double-submit cookie on every state-changing request; token rotated on sign-in/out |
| Brute force | Per-IP and per-username login limits, enquiry/lead/upload limits, refusals logged in `security_events` |
| CORS / origin | No CORS headers are sent (same-origin only). State-changing requests whose `Origin` is not `FRONTEND_URL` (or its www/apex twin, or `ALLOWED_ORIGINS`) are refused |
| Uploads | Type checked by content (magic bytes), size limits, names generated server-side, stored under `STORAGE_LOCATION` (outside the web root), served only through authorised routes |
| SQL | Parameterised queries only; LIKE input escaped |
| Secrets | Server-side environment variables only; nothing reaches the browser except `NEXT_PUBLIC_*` |

## Hosting constraints (Hostinger Business)

- No workers or timers: periodic clean-up is `POST /internal/cron/<task>` with the `X-Cron-Key` header, called by
  Hostinger cron. It stops itself after 90 s and continues next run.
- State that Spring kept in JVM memory (sessions, rate counters, refusal log) is in MySQL, so restarts and several
  processes are safe. Caches (catalogue, settings) are per process and short-lived.
- `mysql2` is kept external to the bundle (`serverExternalPackages`); migrations and the dataset are added to the
  output trace (`outputFileTracingIncludes`).
- `sharp` is optional: if it cannot load, images are stored at their original size.

## Rollback switch

`BACKEND_MODE=spring` (at build time) turns the Node routes off and rewrites `/backend/*` to `API_BASE_URL`, the old
Spring server. See [ROLLBACK_GUIDE.md](ROLLBACK_GUIDE.md).

## Tests

| Command | What runs |
|---|---|
| `npm run test:backend` | Unit tests: Java tests ported (classifier, upload policy, requirement summary, GitHub URL/analysis), every Java endpoint maps to a Node route, router, Turnstile, error mapping, storage path containment, image headers, backup status |
| `npm run test:backend:integration` | Against real MySQL in throw-away `tps_test_*` databases only (the helpers refuse any other name): migrations on fresh and Flyway databases, refusals, rollback |
| `npm run typecheck`, `npm run build` | TypeScript and the production build |

Integration tests need a MySQL account allowed to create databases (`TEST_DB_USERNAME`/`TEST_DB_PASSWORD` in a
git-ignored `.env.test.local`, falling back to `DB_USERNAME`/`DB_PASSWORD`). They never use the application database.
