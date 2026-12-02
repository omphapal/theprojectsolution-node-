# Live-site capture (2026-12-02)

Public pages of https://www.theprojectsolution.in/ captured to source the project catalogue and brand palette.

- `projects.html` — the listing (20 projects).
- `project-pages/*.html` — each project page. Note: every page is truncated at `<div class="side-price">` (a server-side rendering failure on the live site).
- `live-palette-excerpt.css` — the final `:root` palette block from `/assets/css/style.css`.

Regenerate `src/data/catalogue.json` with: `node scripts/parse-live-catalogue.cjs docs/source-live src/data/catalogue.json`.
