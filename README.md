# The Project Solution — student-first website

Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4 frontend, with the existing Java 17 / Spring Boot 4.2 + MySQL API in `backend/`.

The site helps final-year students **find, understand and prepare** a project: explore the catalogue, get matched by the Project Finder, learn the technologies, follow the Learning Hub, and enquire on WhatsApp.

## Run

```bash
cp .env.example .env.local     # API_BASE_URL, NEXT_PUBLIC_SITE_URL
npm install
npm run dev                    # http://localhost:3000
npm run build && npm start     # production
npm run test:e2e               # build + Playwright journeys + axe accessibility audit
```

Node 22+. The site works without the API: the published live-site catalogue (`src/data/catalogue.json`) renders, and enquiries fall back to WhatsApp.

## Where things live

| Path | What |
|---|---|
| `src/app/(public)/` | Public routes: `/`, `/projects`, `/projects/[slug]`, `/finder`, `/compare`, `/shortlist`, `/project-topics`, `/technologies*`, `/learn*`, `/checklist`, `/services*`, `/about`, `/contact`, `/custom-project`, `/faq`, `/knowledge`, `/articles/[slug]`, legal |
| `src/app/admin/` | Admin console (Spring Security session) |
| `src/data/catalogue.json` | 20 projects captured from www.theprojectsolution.in (source in `docs/source-live/`) |
| `src/data/project-topics.json` | 668 topic titles from the source PDFs (Idea Lab) |
| `src/lib/catalogue.ts`, `projects-data.ts` | Catalogue model; API records merge over captured ones by slug |
| `src/lib/tech.ts` | Technology knowledge base (24 entries) |
| `src/lib/guides.ts` | Learning Hub guides (12) |
| `src/lib/finder.ts` | Transparent Project Finder scoring |
| `src/lib/site.ts` | Contact details, services, navigation |
| `src/app/globals.css` | Design tokens and component classes |
| `next.config.ts` | API proxy, security headers, redirects from the old PHP URLs |
| `e2e/site.spec.ts` | Playwright suite (95 tests: journeys, catalogue gate, project gate, navigation and hydration, WhatsApp links, images, WebGL gating, axe). Live-stack checks: `scripts/qa-catalogue-gate.mjs`, `qa-project-access.mjs`, `qa-hydration.mjs`, `qa-layout.mjs` |
| `scripts/qa-*.mjs` | Screenshot, overflow, hero and WebGL fps helpers |
| `scripts/grade-photos.cjs` | Applies the site colour grade to `public/images/photos` → `public/images/graded` |
| `src/lib/analytics.ts`, `src/components/layout/ConsentAndTracking.tsx` | Consent-gated first-party analytics (see `docs/ANALYTICS.md`) |
| `src/components/three/CircuitBoard.tsx` | Hero WebGL scene (desktop, capable GPUs only) |
| `deploy/`, `Dockerfile` | Production stack for one VPS: Compose (nginx, Next.js, API, MySQL), backups and restore drill, firewall, Cloudflare lists. See `docs/PRODUCTION_DEPLOYMENT.md` |

## Documentation

Start at **`docs/README.md`** (index of current guides: deployment, backups, security operations, admin). Older reports below are history.

`docs/FINAL_REPORT.md` · `docs/DATABASE_OPERATIONS.md` · `docs/IMAGE_INVENTORY.md` · `docs/PROJECT_IMPORT_REPORT.md` · `docs/CONTENT_CONFLICTS.md` · `docs/ANALYTICS.md` · `docs/VISUAL_REDESIGN.md` · `docs/WEBSITE_AUDIT.md` · `docs/REDESIGN_PLAN.md` · `docs/DESIGN_SYSTEM.md` · `docs/IMAGE_AND_ASSET_LICENSES.md` · `docs/IMPLEMENTATION_REPORT.md` · `docs/TEST_REPORT.md` · backend: `backend/README.md`, `docs/BACKEND_IMPLEMENTATION_REPORT.md`.

## Before launch (needs the business)

1. Import the 20 projects into the database through the admin so they can be edited (same slugs).
2. Add real screenshots, demo videos and hardware photos per project (admin fields `thumbnailUrl`, `gallery`, `videoUrl`).
3. Publish FAQ, testimonials, About and legal page copy through the admin.
4. Set `ANALYTICS_SALT` (random, 32+ chars) and `TRUSTED_PROXIES` in the backend environment; run the backend integration tests with Docker or `IT_DB_URL` (see `backend/README.md`).
5. Point the old domain at this app; the PHP URLs redirect automatically.
