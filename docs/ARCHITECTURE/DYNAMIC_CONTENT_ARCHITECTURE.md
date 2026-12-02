# Dynamic content architecture

## Scope and current state

The website is a Next.js frontend. Its documented production data source is the existing Spring Boot API, with MySQL owned by that backend. This workspace contains no Spring source, schema, migration, or running API, so this document defines the integration boundary and the work that remains; it does not claim a complete CMS or verified database workflow.

The project admin route now has a dedicated editor at `/admin/projects`. It uses the existing admin session and `src/lib/api/client.ts`. It sends paginated reads, create/update writes, lifecycle changes, and related-project searches to the API. It does not persist projects in React state, local storage, or a second database. Other content modules remain read-oriented until their write contracts exist.

## Request flow

```text
Admin browser
  -> Next same-origin /backend proxy
  -> Spring Security session + project controller
  -> validation/service transaction
  -> MySQL project, taxonomy, media-reference and relationship rows
  -> published-only public API
  -> Next catalogue, taxonomy pages, project detail and sitemap
```

The backend must authorize every mutation. Hiding admin routes or controls is not authorization. Draft and archived records must not be returned from public endpoints. Public pages already use parameterized dynamic routes and read their content through `listProjects` / `getProject`; a newly published slug therefore does not need a new React page.

## Required project API contract

The editor expects the endpoints and payload behavior in [API_REQUIREMENTS.md](../API_REQUIREMENTS.md). In short: paginated `GET /admin/projects`, `POST /admin/projects`, `GET /admin/projects/{id}`, `PUT /admin/projects/{id}`, and lifecycle `PATCH` operations. The expected fields extend the existing `Project` type with optional status, SEO, media-description, documentation, tags, applications, and manually related project IDs.

The editor sends `DRAFT` on save and calls the publish endpoint only for “Save and publish”. Archive is a soft status change. Restore sets a record back to draft. The API should return a persisted ID for creates and a conflict response for duplicate slugs or invalid project relationships.

## Content update and cache behavior

Admin mutations invalidate the React Query project list. Public detail and listing reads are API-backed. The sitemap now paginates published project and article APIs instead of stopping at their first page. A backend publish/update operation still needs to trigger the deployment’s chosen Next cache invalidation or revalidation mechanism; this frontend cannot invalidate server caches in another service without an agreed signed hook or tag contract.

## Media boundary

The editor accepts existing media URLs and alt text. It does not perform uploads because this repository has no verified upload endpoint, storage configuration, or media lifecycle API. Add upload support only after Spring validates file size/type, stores the file in the existing storage system, and returns durable media metadata. Failed uploads must not publish incomplete records.

## Remaining backend and product work

- Implement and secure the project CRUD, filtering, lifecycle, redirect, audit, and cache-refresh contracts.
- Inspect the actual MySQL schema and add safe additive migrations for taxonomy relationships, tags, documentation/media metadata, related-project links, and audit history as needed.
- Add taxonomy CRUD, media upload/management, topic PDF/CSV import, resources, and enquiry workflows on the existing backend.
- Validate publication rules, slug uniqueness, references, archive behavior, and public draft exclusion against a non-production database.
- Run the database-backed acceptance matrix in `docs/QA/DYNAMIC_PROJECT_CMS_TEST_REPORT.md` after those endpoints are available.

No new backend, database, or search service is introduced by this frontend work.
