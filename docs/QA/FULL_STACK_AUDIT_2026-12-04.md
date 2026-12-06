# Full-stack audit — 2026-12-04

Scope: discovery, test execution against the real stack, defect fixing with regression tests. Every result below was observed in this run; nothing is estimated.

## Stack (verified)

| Layer | Actual |
|---|---|
| Frontend | Next.js 16.4 (App Router), React 19, TypeScript 7, Tailwind 4; Node 24 locally (engines: ≥22) |
| Backend | Spring Boot 4.2, Java 17 target (built with JDK 25), Spring Security session + CSRF cookie |
| Database | MySQL 8 (tests: `mysql:8.4` via Testcontainers), Flyway V1–V4 |
| Tests | Playwright + axe (`e2e/site.spec.ts`), JUnit 5 + Testcontainers (`backend/src/test`), live-stack scripts (`scripts/qa-*.mjs`) |

Data flow: browser → `/backend/*` (Next rewrite, same-origin cookies) → `/api/*` Spring controllers → `JdbcTemplate`/JPA → MySQL. The catalogue gate is enforced server-side in `LeadService` (HttpOnly `tps_lead` cookie; only its SHA-256 is stored).

## Results

| Check | Executed | Passed | Failed | Skipped | Notes |
|---|---:|---:|---:|---:|---|
| `tsc --noEmit` | 1 | 1 | 0 | 0 | |
| `next build` | 1 | 1 | 0 | 0 | 37 routes |
| Playwright e2e (Chromium, API mocked) | 75 | 75 | 0 | 0 | 2.1 min, includes axe audit |
| Backend unit | 15 | 15 | 0 | 0 | |
| Backend MySQL integration | 14 | 14 | 0 | 0 | Previously **all skipped** (no Docker); now run on Testcontainers MySQL 8.4 |
| Live stack `qa-catalogue-gate.mjs` (Next + API + MySQL) | 33 | 33 | 0 | 0 | Fresh DB: Flyway V1–V4 from empty, import of 688 projects / 693 sources verified |
| Manual API probes through the proxy | 15 | 15 | 0 | 0 | after fixes; see below |
| `npm audit` | 1 | 1 | 0 | 0 | 0 vulnerabilities (prod and dev) |

Probes (all through `/backend`): malformed JSON → 400, missing body → 400, unknown slug → 404, encoded path traversal → 400, POST without CSRF → 403, anonymous admin → 401, SQL metacharacters in `q` → treated as text, `consent:"true"` (string) → rejected, sub-1.2 s submission → rejected, login brute force → 429 after 10 attempts / 5 min.

## Defects fixed

| ID | Pri | Defect | Root cause | Fix | Regression test |
|---|---|---|---|---|---|
| BUG-1 | P2 (privacy) | Anyone who knows a student's mobile number could submit any form with it, then read `GET /leads/me` → `enquired` = every project that student enquired about | `resolveLead` binds a known mobile to the existing lead (by design), but `me()` listed the lead's whole interest history | `me()` lists only interests created at/after this browser's session; each submit now binds the session **before** writing its interest (same transaction, so a failed save still unlocks nothing) — `lead/LeadService.java` | `CatalogueAndLeadIntegrationTest.fullDetailsRequireAStoredSubmission` (failed before the fix; a first 30-second-tolerance attempt also failed it and was replaced) |
| BUG-2 | P3 | `GET /catalogue/projects?page=2147484&pageSize=1000` → 500; same int overflow in `/admin/leads` and `/admin/catalogue/projects` (negative `OFFSET`) | `(page-1)*size + size` computed in `int` | `long` arithmetic — `CatalogueController`, `AdminLeadController`, `AdminCatalogueController` | `lockedCatalogue…`, `adminCanSearch…` |
| BUG-3 | P3 | Unknown API routes and `?page=abc` returned **500** and were logged as ERROR with stack traces (scanner traffic would flood logs) | Catch-all `@ExceptionHandler(Exception.class)` swallowed Spring's own 4xx exceptions (`NoResourceFoundException`, `MethodArgumentTypeMismatchException`) | Catch-all now returns the framework's 4xx status, and 400 for type mismatches — `common/ApiExceptionHandler.java` | `lockedCatalogue…` (400 and 404 asserted) |
| BUG-4 | P3 (test harness) | `MysqlMigrationTest.sessionTimeZoneIsUtc…` failed on Testcontainers (`SYSTEM` ≠ `+00:00`) | Container JDBC URL lacked the `connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true` parameters used by `application.yml` | Added the same URL parameters in `MysqlTestSupport` | the existing test |

## Open issues (not changed)

- **Repeat-window overwrite.** Within 24 h, a second submission for the same lead and project *updates* the existing interest's `submission_json`. If that submission comes from someone else using the student's mobile number, the admin view shows their details in place of the student's original submission. Changing this changes the dedupe behaviour, so it needs a product decision: for example, dedupe only when the cookie's session already belongs to that lead.
- **Rate limits behind Next.** The limits share one bucket unless a reverse proxy overwrites `X-Forwarded-For`. This is documented in `backend/README.md` and must be verified on the real deployment.
- **Not tested here:** Firefox and Edge (only Chromium ran), load and performance testing, and production or staging configuration and deployment.
- **No ESLint configuration** exists in the frontend; type checking is the only static analysis.

## How to reproduce

```bash
npx tsc --noEmit && npx next build && CI=1 npx playwright test
cd backend && ./mvnw -s local-maven-settings.xml test      # needs Docker running, or IT_DB_URL
# live stack: throwaway MySQL on 127.0.0.1:3317 (db tps_flow), API with --app.catalogue.import=apply once, then
QA_DB=tps_flow QA_DB_PORT=3317 node scripts/qa-catalogue-gate.mjs http://127.0.0.1:3102
```
