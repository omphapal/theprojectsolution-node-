# Dynamic project CMS test report

## Status: backend acceptance blocked

The supplied workspace contains the Next.js frontend only. It has no Spring Boot source, MySQL schema, configured non-production database, or verified API environment. The database-backed create/read/update/publish/search/authorization tests requested in the product brief were not run. No project records were written to a live or unknown database.

## Frontend implementation checks

- `npm exec tsc -- --noEmit` — passed after the editor, public detail fields, sitemap pagination, and browser-local shortlist changes.
- `npm run build` — passed; Next.js compiled, type-checked, generated static pages, and listed `/admin/[module]`, `/projects`, `/projects/[slug]`, `/shortlist`, and `/sitemap.xml`.
- No browser interaction run against a configured Spring service. The production build verifies frontend compilation and route generation only; it does not prove a database-backed project lifecycle.

## Required integration acceptance matrix

Run against an isolated non-production database after the documented project API contract is implemented:

| Case | Expected result | Status |
|---|---|---|
| Create draft and reload admin list | Persisted record and ID appear | Blocked: API/database unavailable |
| Preview before publish | Current editor values render; no write occurs | Frontend only; manual verification required |
| Publish and open direct public route | Published record resolves from API | Blocked: API/database unavailable |
| Edit metadata, gallery, docs, relationships | Public API/detail page reflect persisted values | Blocked: API/database unavailable |
| Unpublish/archive/restore | Public APIs exclude hidden records; admin record/enquiries remain | Blocked: API/database unavailable |
| Duplicate slug and invalid relationships | Server rejects with validation/conflict response | Blocked: API/database unavailable |
| Unauthenticated/non-admin mutation | Server denies direct API calls | Blocked: API/database unavailable |
| Large list, filters, accurate counts | Stable server paging and query performance | Blocked: API/database unavailable |
| Sitemap after publish | All published pages included across API pages | Blocked until live published API data exists |

Do not replace these cases with mocked UI success and call them database acceptance tests.
