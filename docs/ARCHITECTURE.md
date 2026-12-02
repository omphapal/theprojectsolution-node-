# Frontend architecture

## Current boundaries

- **Routes:** Next.js App Router in `src/app`; public pages use the `(public)` route group and admin routes live in `src/app/admin`.
- **Rendering:** Server components fetch public content and pass serializable data to client components for interactive navigation, forms, motion and 3D.
- **API boundary:** `src/lib/api/client.ts`, `services.ts`, `endpoints.ts` and `types.ts` isolate the frontend from the existing Spring REST API. Browser calls use the same-origin `/backend/*` proxy.
- **Imported topic data:** `scripts/import_project_pdfs.py` generates a complete source occurrence ledger in `docs/import/` and a deduplicated static read model in `src/data/project-topics.json`. Public topic search is server-rendered from that JSON.
- **Discovery taxonomy:** project branch/domain lists and technology links use the existing Spring taxonomy APIs. `/technologies/[slug]` queries the same published project API; it does not synthesize records.
- **Resource centre:** `/resources` links the source topic bank, actual article/FAQ routes, engineering showcase and current project brief. It does not create fictitious downloads or guides.
- **Backend:** Spring Boot, Spring Security, Spring Data JPA and MySQL remain external dependencies. There is no direct browser-to-database path.

## Topic-data flow

PDFs → page-aware extraction → source inventory and duplicate audit → canonical exact-title index → searchable topic bank → optional prefill into existing custom-project wizard. Exact repetitions are collapsed only in the display index; all source occurrences remain attached and in the audit inventory.

## Operational constraints

No backend source, database schema, secrets or Figma design file were present. Endpoint contracts are therefore documented expectations and cannot be represented as verified server behavior. Keep project titles as untrusted source content and do not interpret them as implementation specifications.
