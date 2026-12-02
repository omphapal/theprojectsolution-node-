# Project audit

## Scope and workspace

The supplied workspace contains the Next.js frontend only. It does not contain the Spring Boot application, MySQL schema/migrations, API logs, credentials, or a Figma file. The frontend is Next.js 16, React 19 and TypeScript; the installed package versions are recorded in `package.json`.

## Findings and verification

| Finding | Location / likely cause | Files involved | Response | Verification |
|---|---|---|---|---|
| Topic lists were not discoverable in the public product | PDFs existed outside the app data flow | `scripts/import_project_pdfs.py`, `src/data/project-topics.json`, `/project-topics` | Preserve every source occurrence; expose a searchable, paginated topic bank with citations | Import validation and direct route/build checks |
| Analytics event endpoint returns HTTP 500 | The receiving Spring service and database are absent here; client payload alone cannot identify the server failure | `src/lib/api/client.ts`, `src/lib/api/services.ts`, `docs/API_REQUIREMENTS.md` | Keep error visible and document the backend trace needed | Confirm service availability and inspect server stack trace in backend environment |
| Hydration warning includes `fdprocessedid` | This attribute is commonly injected by browser extensions; no pristine-browser comparison is available here | `Header.tsx`, public layout and form components | Do not suppress hydration warnings; distinguish app output from extension mutation | Compare clean profile server/client HTML and repeat with extension enabled |
| Three.js emits deprecated `THREE.Clock` warning | Current React Three Fiber 9 dependency constructs the clock internally | `package.json`, robotic-arm scene | Avoid a prerelease renderer upgrade; update the removed soft-shadow setting | Typecheck/build; compare rendering after a compatible Fiber release |
| HMR WebSocket failure was reported | Requires observing the dev server owner, browser handshake and proxy path | `next.config.ts`, local dev server | Turbopack root is constrained to the app directory; live handshake remains unverified | Inspect port 3000 owner and Network → WS during browser QA |
| Responsive presentation and imagery were weak | Prior pass found a 3D-first hero, placeholder photo slots and crowded tablet navigation | `src/app/(public)/page.tsx`, `src/components/ui/Photo.tsx`, `Header.tsx`, `globals.css` | Use the supplied brand mark, curated photography, responsive header and restrained motion | Visual review at the requested viewport widths |
| Admin scope depends on real backend capabilities | Existing admin shell/modules call protected Spring endpoints; there is no backend source to extend | `src/app/admin/**`, `src/lib/api/endpoints.ts` | Preserve server-enforced auth and document missing backend contracts | Validate against the actual authenticated backend |

## Architecture observed

The app uses App Router route groups, server-rendered public pages, client components for interactive forms/navigation, a typed API client, same-origin `/backend/*` proxying, and an existing admin route tree. Keep the Spring Boot + Spring Security + Spring Data JPA + MySQL architecture; none of those services were replaced.
