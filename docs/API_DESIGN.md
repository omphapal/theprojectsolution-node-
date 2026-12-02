# API design

The frontend contract is documented in `API_REQUIREMENTS.md` and observed in `src/lib/api/endpoints.ts`. Base path is `/api`; common success bodies are JSON, and paged lists return `{items,total,page,pageSize}` with one-based pages. Errors return `{timestamp,status,error,message,path,requestId?}` and never include SQL or stack traces.

## Implemented in the new backend

| Method / path | Access | Behavior |
|---|---|---|
| GET `/projects` | Public | Published projects; bounded page, search, category/branch/degree/type/technology, featured and sort filters |
| GET `/projects/{slug}` | Public | Published detail only; otherwise 404 |
| GET `/projects/{slug}/related` | Public | Published projects filtered by category |
| GET `/admin/projects` | Admin | Paged project search/status/category/sort |
| POST `/admin/projects`, GET/PUT `/admin/projects/{id}` | Admin | Persist draft, return generated ID; PUT returns to draft |
| PATCH `/admin/projects/{id}/publish` and `/status` | Admin | Validated publish/unpublish and draft/archive lifecycle |
| GET public taxonomy routes | Public | Active domains, branches, degrees, project types and technologies |
| GET/POST admin domain, branch, technology routes | Admin | Paged list/create taxonomy records |
| POST `/enquiries` | Public, CSRF-protected same-origin write | Validate consent and contact fields; return reference ID |
| GET `/admin/enquiries`, PATCH status | Admin | Search/page and workflow changes |
| POST `/requests/custom` | Public, CSRF-protected same-origin write | Validate multipart JSON/files, store private randomly named references, return reference ID |
| GET `/admin/custom-requests`, PATCH status | Admin | Search/page and workflow changes |
| GET `/auth/csrf`, POST `/auth/login`, GET `/auth/me`, POST `/auth/logout` | Public bootstrap/login; session for me/logout | Spring Security cookie session and CSRF token |
| GET `/faqs`, `/testimonials`, `/articles`, `/articles/{slug}`, `/content/pages/{slug}`, `/content/site-settings` | Public | Published CMS records only |
| GET `/admin/{resource}`, POST `/admin/{resource}` for allowlisted CMS resources; PATCH publish/status where exposed | Admin | Typed CMS records and bounded lists |
| GET `/admin/database/tables`, `/tables/{table}/records`, `/export.csv` | Admin | Read-only allowlisted table/column explorer, bounded export and masked PII |

The frontend currently displays useful empty/unavailable states for missing content. It is not seeded with fictional projects or counts. OTP, account/role administration, upload browsing, and a chatbot provider are not yet implemented; see `IMPLEMENTATION_REPORT.md`.

Swagger UI is at `/api/swagger-ui.html`; OpenAPI JSON is at `/api/v3/api-docs`. Access should be limited to development or trusted operator networks at deployment.
