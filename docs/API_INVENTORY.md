# API inventory

The Spring Boot backend is implemented in `backend/`; this inventory distinguishes code that exists from runtime behavior that still needs a MySQL-backed integration test. The workspace had no pre-existing backend or production data when this module was created.

| Area | Implemented | Remaining verification / boundary |
|---|---|---|
| Public project catalogue | Published project list/detail/related, pagination, search, common filters, featured sort; admin draft editor/lifecycle | MySQL migration/query execution is authored but not executed in this environment because the Docker daemon is unavailable. Taxonomy-project values are currently label-based; explicit join-table normalization awaits a reviewed source-data migration. |
| Taxonomy | Public domain, branch, degree, project-type, technology reads; admin domain/branch/technology list/create | No verified data is seeded. Delete/edit operations and degree/type admin screens are absent from the frontend. |
| Content | Public published FAQ, testimonials, article, page and site-setting reads; generic admin list/create/publish contracts | No CMS seed content; generic module does not provide frontend edit forms. |
| Enquiry/custom request | Consent validation, server-side validation, private custom file storage, generated references, admin search/status | Docker-backed persistence and upload tests remain pending; admin file download workflow is not exposed. |
| Authentication | Spring Security session login/logout/me, BCrypt, environment-only bootstrap, CSRF token endpoint and frontend header echo | MySQL integration test covers desired behavior but was skipped here without a running Docker daemon. OTP and login rate limiting are not implemented. |
| Analytics/overview | Consent-gated page views, hashed session IDs, actual summary queries and DB-derived overview counts | Database execution is pending; no SSE stream, device/browser/search/conversion reports or live query verification. |
| Admin | Server-side `ROLE_ADMIN` for `/admin/**`, project management, submission/taxonomy/content lists, audit history, allowlisted read-only database explorer | Role/permission editing and some non-core admin resource behavior are not implemented as full business modules. |
| Browser proxy | Same-origin `/backend/*` rewrite to `API_BASE_URL` | Frontend typecheck passes; full browser-to-live-API verification awaits a running database-backed API. |

The browser client does not fabricate records when requests fail. API contracts observed before implementation remain in `API_REQUIREMENTS.md` and `FRONTEND_BACKEND_MAPPING.md`.
