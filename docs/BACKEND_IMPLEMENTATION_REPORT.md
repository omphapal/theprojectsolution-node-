# Backend implementation report

**Date:** 2 December 2026  
**Workspace:** `the-project-solution-frontend`  
**Status:** Core backend implemented and packaged; database-backed integration verification pending.

## 1. Original findings

The checkout contained the Next.js frontend, typed API client, endpoint list, API requirements and admin pages, but no Spring source, schema, API instance, credentials or existing backend checkout. The exact feature mapping is in `BACKEND_AUDIT.md` and `FRONTEND_BACKEND_MAPPING.md`. The new service was added at `backend/`; the frontend was retained.

## 2. Final architecture and versions

- Modular monolith in `backend/src/main/java/com/projectsolution/`.
- Java 17.0.19 (Temurin), Spring Boot 4.2.0, Maven 3.9.16 Wrapper, MySQL 8, Spring Data JPA/Hibernate, Flyway, Spring Security, Jakarta Validation, Actuator, springdoc OpenAPI 3.2.1.
- REST base path `/api`; same-origin browser proxy remains `/backend/*`.
- `springdoc-openapi` 3.2.1 is the release listed as compatible with Spring Boot 4.2.x by its official compatibility matrix. [Spring Boot 4.2.0 release](https://spring.io/blog/2026/11/19/spring-boot-4-2-0-available-now/), [springdoc compatibility matrix](https://springdoc.org/).

## 3. Database schema

Flyway `V1__initial_schema.sql` creates `admin_users`, `projects`, `taxonomies`, `enquiries`, `custom_requests`, `cms_records`, `analytics_events`, and `audit_logs`, using InnoDB/utf8mb4, unique constraints and list/query indexes. Hibernate is configured with `ddl-auto=validate`; no business/project records are seeded. Because the frontend submits taxonomy labels rather than stable foreign IDs, project taxonomy fields remain label based in V1; explicit join tables need a reviewed source-data migration.

## 4. Implemented modules and endpoints

- **Projects:** public published list/detail/related queries, bounded pagination, search and taxonomy/technology/featured filtering; admin create/read/update/publish/archive; optimistic version field and audit records.
- **Taxonomies:** public active domains, branches, degrees, project types and technologies; admin list/create for domains, branches and technologies.
- **Authentication:** environment-bootstrapped administrator with BCrypt; Spring Security session login, CSRF bootstrap/header, current-user lookup and logout. Admin APIs require `ROLE_ADMIN` on the server.
- **Submissions:** validated contact enquiries and custom project requests; each receives a reference. Custom attachments are limited, signature-checked and kept in private UUID-named storage.
- **Content:** published FAQ/testimonial/article/page/site-settings reads and bounded generic admin content lists/create/publish flows.
- **Analytics and dashboard:** only consent-gated page views are recorded; client session IDs are hashed. Overview counts come from persisted table queries. Summary and live visitor polling endpoints are present; the optional SSE route is not.
- **Database explorer:** fixed table/column allowlist, read-only paginated queries, masked personal fields and a 10,000-row CSV cap.
- **Auditing:** login/logout and implemented mutations write actor/action/resource metadata without storing submitted message bodies in the audit table.
- **Errors/operations:** structured errors, health/info/metrics exposure, OpenAPI docs enabled for `dev` profile and disabled otherwise.

## 5. Frontend integration changes

`src/lib/api/client.ts` now bootstraps a CSRF cookie before the first unsafe browser request and echoes it in `X-XSRF-TOKEN`. `AdminShell` loads CSRF before `/auth/me`. Existing same-origin Next rewrites, forms, route styling and empty/error behavior remain.

## 6. Security measures

BCrypt strength 12, no source/default production credential, a 14-character minimum for the environment bootstrap password, session fixation protection, HttpOnly/SameSite session cookie, CSRF double-submit token, secured `/admin/**`, private upload storage, bounded list and upload sizes, field validation, no public JPA entities, masked error responses, consent gating and hashed analytics sessions.

## 7. Test and build results

Commands executed:

| Command | Result |
|---|---|
| `java -version` using Temurin `17.0.19` | Passed; runtime reports OpenJDK 17.0.19 |
| `backend\mvnw.cmd -v` | Passed; Maven Wrapper reports 3.9.16 on Java 17.0.19 |
| `backend\mvnw.cmd -B -ntp -s local-maven-settings.xml package` (run from `backend/`) | **Passed**; executable JAR `backend/target/project-solution-api-1.0.0.jar` created; 7 tests, 0 failures, 2 skipped |
| `npm run typecheck` | Passed (`tsc --noEmit`) |
| `npm run build` | Passed; Next production build generated routes |
| `docker compose --env-file .env.example -f compose.yaml config --quiet` (from `backend/`) | Passed; Compose configuration parsed |
| `docker info --format '{{.ServerVersion}}'` | Not available: Docker Desktop engine pipe was absent |

`MysqlMigrationTest` contains migration/startup/admin-session-CSRF tests, but Testcontainers skipped both because no Docker daemon was running. Consequently Flyway execution against MySQL, Hibernate schema validation, database queries, live HTTP API flows and Docker image build are **not verified** here. The frontend Playwright suite against this API was also not run.

## 8. Performance observations

List endpoints apply server-side bounds and stable ordering; project, taxonomy, submission and analytics tables have indexes for their current filter patterns. No database execution plan, load test, latency measurement or JVM/pool observation was possible without a running MySQL service. Do not treat these design choices as measured production performance.

## 9. Known limitations

- Database-backed integration is pending a running Docker/MySQL environment.
- The current authority model has one `ROLE_ADMIN`; detailed permission and role management is not implemented.
- Login throttling/lockout, OTP/MFA, password reset and user administration are pending.
- The frontend's `students`, chatbot conversation, knowledge-document, notification, SEO and some generic admin views do not yet have full business modules. Generic CMS storage only covers the relevant typed content records.
- No private attachment download workflow exists; custom-request attachments remain private on disk.
- Media library upload/edit, source PDF topic import, chat provider, suggestion endpoint and SSE live visitor stream are pending.
- Project taxonomy labels are not yet normalized to foreign-key relations; no real content has been imported.
- The backend is a core implementation, not a verified production deployment. Rate limiting and a security review remain before public launch.

## 10. Local setup and deployment

Follow the Windows PowerShell steps in `backend/README.md`. Local Compose uses MySQL 8.4, a persistent volume, health-gated API startup and loopback port binding. Set real local credentials in `backend/.env`; never commit it. Production must use managed secret injection, HTTPS, `SESSION_COOKIE_SECURE=true`, private storage/backup, restricted operator access, and the `prod` profile. Back up MySQL and the private storage volume separately.

## 11. Recommended next work

1. Start Docker Desktop and run the skipped MySQL integration tests; fix any Flyway/JPA/query mismatches they reveal.
2. Run Playwright against the running frontend/API for login, CSRF, catalogue filters, forms and admin project lifecycle.
3. Import only verified source projects; add a reviewed migration to normalized taxonomy relationships.
4. Implement rate limiting, MFA/password recovery, role administration, private file retrieval and remaining admin modules only against explicit frontend contracts.
5. Run the deployment security review and database/load measurements before launch.
