# Backend architecture

## Runtime

- Java 17 and Spring Boot 4.2.0 as a modular monolith under `backend/`.
- Spring MVC REST endpoints under `/api`, Spring Data JPA/Hibernate persistence, MySQL 8, Flyway migrations, Spring Security sessions, Jakarta validation, Actuator, and springdoc OpenAPI.
- The frontend calls same-origin `/backend/*`; Next rewrites that path to the server-side `API_BASE_URL` (default `http://localhost:8080/api`). The API therefore does not require browser CORS in the default deployment topology.

## Modules present

`auth` manages environment-bootstrapped administrator accounts and session workflows; `project` owns project lifecycle/query logic; `taxonomy` serves existing project discovery taxonomies; `enquiry` handles contact/custom submissions and private file storage; `content` serves published CMS content and the generic admin list/publish contract; `config` owns session/security/runtime configuration; `common` shapes API errors.

Controllers handle HTTP contracts, services enforce project rules, repositories own persistence queries, and JSON DTO maps keep persistence objects out of public response serialization. Admin endpoints are role-guarded in Spring Security.

## Session flow

1. The browser requests `/auth/csrf`; Spring returns the synchronizer token and sets `XSRF-TOKEN`.
2. The frontend API adapter echoes that token as `X-XSRF-TOKEN` on unsafe methods.
3. Login authenticates the configured database account, invalidates any old session, and saves a Spring Security context in the new HttpOnly session.
4. The frontend calls `/auth/me`. Admin routes require `ROLE_ADMIN` at the backend.
5. Logout is a CSRF-protected POST and invalidates the session.

The session cookie path is `/` so it is sent to the Next `/backend` proxy. Production must set `SESSION_COOKIE_SECURE=true` behind HTTPS.

## Transactions and queries

Project list endpoints page in the database (maximum 50 public / 50 admin rows per request) and use stable ordering; admin taxonomy/submission/CMS lists cap page size at 100. JPA open-in-view is disabled. Writes use Spring transactions and projects use optimistic versioning. Flyway is authoritative; Hibernate is in validate mode.

## Deliberate boundaries

There are no microservices, Redis, Kafka, payments, or AI-provider integrations. The current frontend has no proven media-upload API for the media library; custom-request references are kept in private local storage and not exposed as public URLs. Authorization finer than the current admin role is not represented in the UI/API contract yet.
