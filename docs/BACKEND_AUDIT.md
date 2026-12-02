# Backend audit (frontend evidence)

**Scope:** audit of the checked-in Next.js application and its API client. No Spring source, MySQL schema, running API, credentials, or existing backend checkout was found in the workspace or the nearby Downloads folders. This is an evidence-based audit, not a claim that an external service does not exist.

## Application features that require persistence

- Public catalogue: projects (including detail, related projects, search and filters); domains, branches, degrees, project types and technologies.
- Editorial content: FAQs, testimonials, articles, four legal/about pages, and site settings.
- Public submissions: contact enquiries and multipart custom project requests with up to five files (frontend limits each to 10 MB and checks a MIME allowlist).
- Consent-gated page analytics and a project suggestion/chat endpoint.
- Admin session login, overview, visitors/SSE, analytics, read-only database explorer, project editor/lifecycle controls, and twenty content/submission/system modules. The frontend relies on server authorization; hiding `/admin` is not an access control boundary.

## Existing integration

- `src/lib/api/client.ts` provides fetch methods, JSON and multipart payload handling, timeouts, response errors, and cookie forwarding on server fetches. Browser requests go to same-origin `/backend/*`.
- `next.config.ts` rewrites `/backend/*` to `API_BASE_URL`, default `http://localhost:8080/api`. This preserves a same-origin browser URL; session-cookie path and CSRF must be configured intentionally by the backend.
- `src/lib/api/endpoints.ts`, `src/lib/api/types.ts`, `docs/API_REQUIREMENTS.md`, and `src/components/admin/modules.ts` are the observed contract sources. The generic admin module is a thin endpoint view; it does not prove the backend routes exist.
- Public server-rendered content calls the backend and renders explicit unavailable/empty states. It does not silently replace failed responses with fabricated catalogue records.
- The custom-project form uses multipart `payload` plus repeated `files`. The project editor handles URL fields only; there is no established upload/media storage endpoint.

## Security and operational findings

- Login contract is JSON `{username,password,otp?}`; session check is `/auth/me`; logout is `/auth/logout`. The admin shell calls `/auth/me` at mount. No credentials are supplied or embedded.
- The browser client currently does not send a CSRF header. A cookie-session backend therefore requires a frontend adapter change and a safe CSRF bootstrap path before mutating calls can work.
- No production backend env/secrets, DB service, or Spring logs are available. The reported analytics 500 in the existing API inventory cannot be diagnosed from frontend source alone.
- Admin database explorer is explicitly read-only and must use an allowlist plus column masking; no SQL endpoint is part of the contract.
- No verified file upload API, seed business records, pricing, CRM, or AI provider integration exists. These must not be invented.

## Priority implementation order

1. Contract tests and secure session/CSRF behavior.
2. Flyway schema and admin bootstrap from environment, never a source-code default.
3. Published project/taxonomy reads, paged admin project editing/lifecycle, contact/custom-request submissions.
4. Site settings and CMS content required by live public pages.
5. Analytics, generic admin modules, media storage and database explorer only after mapping their actual payloads and security requirements.

See `FRONTEND_BACKEND_MAPPING.md` for route-level contracts. The Java backend is being added as a new `backend/` module because none was present to integrate into.
