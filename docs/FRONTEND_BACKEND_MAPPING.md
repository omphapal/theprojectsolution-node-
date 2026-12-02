# Frontend-to-backend integration matrix

This matrix records observed frontend behavior and expected contracts. “Required” means required by the checked-in route or component; endpoint presence remains unverified until a backend test exercises it.

| Screen / feature | Data and action observed | Auth | Backend contract / entities | UI behavior on failure |
|---|---|---|---|---|
| Home `/` | Featured/recent projects, taxonomies, FAQs, testimonials, articles, settings | Public | `GET /projects`, `/domains`, `/branches`, `/technologies`, `/faqs`, `/testimonials`, `/articles`, `/content/site-settings`; projects, taxonomies, content, settings | Service helpers return unavailable/empty values; no fabricated records |
| Projects `/projects` | Search, branch/domain/degree/type/technology filters, sort and page | Public | `GET /projects?q&category&branch&degree&technology&type&sort&page&pageSize`; project, taxonomy, project-technology | Loading/empty/error states |
| Project detail `/projects/[slug]` | Published record, related items, enquiry CTA, metadata | Public | `GET /projects/{slug}`, `/projects/{slug}/related`; project, category, technology | `notFound` for missing record; enquiry remains available |
| Domain/branch/technology listings and details | Taxonomy cards and associated projects | Public | `GET /domains`, `/branches`, `/technologies`, plus filtered `/projects`; taxonomy, project | Empty state when unavailable |
| Services/showcase/topics/resources/knowledge/articles | Published project/content discovery; topic bank is source-backed frontend data | Public | `/projects`, `/articles`, `/articles/{slug}`; project, article | Empty or not-found behavior; topic bank is not silently treated as a project record |
| About/contact/legal/FAQ | Admin-managed page body, contact settings, FAQs | Public | `/content/pages/{slug}`, `/content/site-settings`, `/faqs`; page, setting, FAQ | Explicit not-yet-published/contact-details state |
| Enquiry form | Name, email, mobile, optional branch/domain/type, project slug, message, consent | Public write | `POST /enquiries`; enquiry with status/reference | Inline submission error or reference confirmation |
| Custom project wizard | Academic/project/contact fields, consent, up to 5 allowlisted files ≤10 MB | Public write | `POST /requests/custom` multipart (`payload`, repeated `files`); custom request, stored media metadata | Inline validation/upload/API error; success reference |
| Admin login/logout/session | JSON username/password/optional OTP; session check and logout | Anonymous login; protected after | `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`; admin user/role/session | Login error; unauthenticated admin view |
| Admin overview | Actual totals and recent submissions/activity | Admin role | `GET /admin/overview`; project, taxonomy, enquiry, audit | Explicit endpoint/error message |
| Visitors and analytics | Live count, SSE stream, date range summaries | Admin role | `/admin/analytics/live`, optional `/stream`, `/summary?days=`; consented analytics events | Explicit unsupported endpoint/error; analytics only after consent |
| Database explorer | Table list, paginated/search records, CSV export | Elevated admin role | `/admin/database/tables`, `/tables/{name}/records`, `/export.csv`; fixed allowlist, read-only metadata/query service, masked personal fields | Missing/forbidden state; never accepts raw SQL or exposes sensitive columns |
| Projects admin | Paged search/status/category/sort, create/edit/duplicate, publish/archive | Admin role | `/admin/projects` list/create; `/{id}` get/update; `/{id}/publish`; `/{id}/status`; project, taxonomy, audit | API error; no local persistence substitute |
| Domains, branches, technologies | Generic paged admin resource lists and mutation actions as configured | Admin role | `/admin/domains`, `/branches`, `/technologies`; taxonomy | Generic table errors/empty states |
| Topic import | Review imported topic rows as drafts and publish | Admin role | `/admin/topic-imports`; import row/project, audit | Endpoint/API errors; source topic lists are not project records until reviewed |
| Custom requests, enquiries | Search/list and status changes (`NEW`, `IN_REVIEW`, `RESPONDED`, `CLOSED`) | Admin role | `/admin/custom-requests`, `/admin/enquiries`; submission/status history | Table loading/error state |
| Students, chatbot conversations | Lists only in current generic module | Admin role | `/admin/students`, `/admin/chatbot/conversations`; account/conversation | Table loading/error state; no public CRM feature implied |
| FAQs, knowledge base, pages, blog, testimonials | Generic content list and publish controls where configured | Admin role | `/admin/faqs`, `/knowledge-documents`, `/pages`, `/articles`, `/testimonials`; CMS entities | Table empty/error state |
| Media, notifications | Generic admin lists; no proven upload flow | Admin role | `/admin/media`, `/admin/notifications`; media metadata/notification | Table error; upload remains unsupported without a storage contract |
| Admin users, roles, audit, SEO, settings | Generic admin list/manage surface; sensitive operations | Super-admin/role-specific | `/admin/users`, `/roles`, `/audit-logs`, `/seo`, `/settings`; user, role, audit, setting | Forbidden/API error; permissions must be server-enforced |
| Suggest/chat | Endpoint constants exist; route usage is limited and must be checked before enabling | Public write | `/projects/suggest`, `/chat/messages`; project query/conversation | Must fail closed; no invented AI service or provider |

## Contract rules

- Lists must accept bounded pagination (`page`, `pageSize`, `q`) and return either a supported Spring `Page`, bare array, or `{items,total,page,pageSize}` shape as normalized by `src/lib/api/services.ts`.
- Public project/content reads include only published records. Admin drafts and archived records stay behind server authorization.
- Mutations validate request bodies, maintain timestamps, use transactions, and return stable JSON errors. Project creates return a persisted ID.
- Search/sort/filter queries are database-backed, bounded, and stable. A backend may not return a fabricated count or a complete unbounded table.
- The generic modules' exact per-row mutation shape is determined by `src/components/admin/AdminModulePage.tsx` and should be contract-tested before implementing additional CMS resources.

For the concise path list and field types, see `API_REQUIREMENTS.md` and `src/lib/api/types.ts`.
