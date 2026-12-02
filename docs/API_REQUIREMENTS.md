# API contract and implementation status

The frontend never fakes data. This file records the UI contract and the backend implementation; Docker-backed runtime verification is still pending. Backend source is under `backend/`.
Paths are relative to `API_BASE_URL` (default `http://localhost:8080/api`) and are listed in `src/lib/api/endpoints.ts`.

List endpoints may return a bare array, a Spring `Page` (`content`, `totalElements`, `number`, `size`) or `{items,total,page,pageSize}`.

## Public (published content only)

| Method | Path | Notes |
|---|---|---|
| GET | `/projects` | Implemented: query `q, category, branch, degree, technology, type, sort, featured, page, pageSize`; published rows only and bounded pagination. No live MySQL verification yet. |
| GET | `/projects/{slug}` | Implemented: fields follow `Project`; 404 when unpublished. |
| GET | `/projects/{slug}/related` | Implemented: same-category published rows; needs a DB-backed runtime test. |
| GET | `/domains`, `/branches`, `/degrees`, `/project-types`, `/technologies` | Implemented from active taxonomy rows; empty until real records are entered. |
| GET | `/faqs`, `/testimonials`, `/articles`, `/articles/{slug}`, `/content/pages/{slug}`, `/content/site-settings` | Implemented from published CMS rows; no example content is seeded. Pages return plain text body per current UI renderer. |
| POST | `/enquiries` | Implemented: validation + consent → `{referenceId}`. |
| POST | `/requests/custom` | Implemented: `multipart/form-data`, `payload` JSON + repeated `files`; max 5 × 10 MB, MIME/signature allowlist and private UUID storage → reference. Not yet DB-tested. |
| POST | `/chat/messages` | Contract only; no AI/provider or chatbot implementation. |
| POST | `/analytics/events` | Implemented for consent-gated `page_view`; session ID is SHA-256 hashed before persistence. |

## Auth (Spring Security session)

`GET /auth/csrf` · `POST /auth/login {username,password}` · `POST /auth/logout` · `GET /auth/me → {username, roles[]}` are implemented. OTP is not implemented. Mutations require the `XSRF-TOKEN` cookie echoed as `X-XSRF-TOKEN`. The frontend adapter bootstraps and sends the token. The browser uses `/backend/*` through Next's proxy so the session cookie remains same-origin.

## Admin (role-protected, server-enforced)

Lists accept `page, pageSize, q`. Status/publish changes use `PATCH {endpoint}/{id}/status {status}` and `PATCH {endpoint}/{id}/publish {published}`. The frontend admin route also expects project filtering by `status`, `category`, and `sort`.

### Project CMS operations required by the editor

| Method | Path | Expected behavior |
|---|---|---|
| GET | `/admin/projects?page&pageSize&q&status&category&sort` | Implemented: role-protected database page/filter; accurate total; no DB runtime verification yet. |
| POST | `/admin/projects` | Implemented: draft creation, slug validation and persisted generated ID. |
| GET | `/admin/projects/{id}` | Implemented: record for edit/duplicate. |
| PUT | `/admin/projects/{id}` | Implemented: update returns project to DRAFT and clears publication timestamp; enquiry table is independent. |
| PATCH | `/admin/projects/{id}/publish` | Implemented: required public title/slug/summary, timestamps and audit event. |
| PATCH | `/admin/projects/{id}/status` | Implemented: DRAFT/ARCHIVED lifecycle, soft archive. |

The API returns the persisted record including generated `id`. The frontend does not use browser state as a persistence substitute.

The editor accepts media and documentation URLs only. It does not upload files: no verified media-upload endpoint or storage contract is present. Add a server-side upload API before enabling file upload, file type/size checks, image ordering, and removal.

`/admin/overview` (`{totals:{...}}`), `/admin/analytics/summary?days=` (see `src/app/admin/analytics/page.tsx`), `/admin/analytics/live`, optional SSE `/admin/analytics/stream`,
`/admin/projects`, `/admin/domains`, `/admin/branches`, `/admin/technologies`, `/admin/topic-imports`, `/admin/custom-requests`, `/admin/enquiries`, `/admin/students`,
`/admin/chatbot/conversations`, `/admin/faqs`, `/admin/knowledge-documents`, `/admin/pages`, `/admin/articles`, `/admin/testimonials`, `/admin/media`, `/admin/notifications`,
`/admin/users`, `/admin/roles`, `/admin/audit-logs`, `/admin/seo`, `/admin/settings`.

Database explorer: `GET /admin/database/tables`, `GET /admin/database/tables/{t}/records?page&pageSize&q`, `GET .../export.csv`. Implemented as a read-only fixed table/column allowlist with masking and a 10,000-row CSV cap; there is no SQL endpoint.

## Not in this frontend (by design)

No CRM, no pricing anywhere, no direct MySQL access, no AI provider keys.
