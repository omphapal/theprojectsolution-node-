# The Project Solution 2.0 — Full Stack

Next.js (App Router) + React + TypeScript + Tailwind CSS 4 + a Java 17 / Spring Boot 4.2 API + MySQL 8.
The Spring backend lives in `backend/`. No CRM, prices or fabricated catalogue data.

## Run

```bash
cp .env.example .env.local     # set API_BASE_URL and NEXT_PUBLIC_SITE_URL
npm install
npm run dev                    # http://localhost:3000
npm run build && npm start     # production
```

Node 22+ (works on Node 24).

## Backend

The Java API, Flyway migration, Docker Compose development stack and Windows PowerShell instructions are in [backend/README.md](backend/README.md). The frontend's `API_BASE_URL` points at the API and browser traffic uses the same-origin `/backend/*` rewrite.

## What's inside

- **Public site**: `/`, `/projects`, `/projects/[slug]`, `/domains`, `/branches` (+ detail pages), `/services` (+ 8 service pages), `/custom-project` (9-step domain-aware wizard), `/showcase`, `/knowledge`, `/articles/[slug]`, `/faq`, `/contact`, `/about`, legal pages.
- **Homepage**: Vexora-style storytelling (hero → technology marquee → capabilities → services → specialist area → challenges → featured projects → 3D demo → domains → deliverables → process → custom CTA → testimonials → knowledge → FAQ → brief form → footer) with an original editorial-engineering identity.
- **3D**: procedural robotic-arm hero (React Three Fiber), plus a reusable GLB/GLTF `ModelViewer` used on project pages and `/showcase` when a project has a real `modelUrl`. Mobile / reduced-motion / low-power / no-WebGL users get a static technical drawing or an opt-in button.
- **Admin `/admin`** (not a CRM): session login via your Spring Security, overview, live visitors (SSE/poll), analytics, read-only Database Explorer, and 20 data modules with search, pagination, status and publish actions.
- **SEO**: server-rendered pages, per-page metadata, canonicals, JSON-LD, breadcrumbs, `sitemap.xml` (published content only), `robots.txt` (AI crawlers allowed), `llms.txt`, `llms-full.txt`, real 404s, admin `noindex`.
- **Privacy**: cookie banner; analytics events only after consent; no fingerprinting.

## Before launch (needs you)

1. **Backend scope** — core project, taxonomy, session, content, enquiry, analytics and overview endpoints are implemented. Remaining frontend contracts and their current status are in `docs/IMPLEMENTATION_REPORT.md`.
2. **Photography** — drop licensed images into `public/images/` (slots: `services/<service-slug>.jpg`, `home/engineering-lab.jpg`) and record the source in `public/images/CREDITS.md`. Until then neutral blueprint placeholders are shown. Project/domain images come from the API.
3. **3D models** — upload compressed `.glb` files through your backend and set `modelUrl` on projects. Replace the procedural arm in `src/components/three/RoboticArmScene.tsx` with a real model if you have one.
4. **Fonts** — the stack uses Inter if installed, else system fonts. Add `next/font` (e.g. Inter / Geist) in `src/app/layout.tsx` for consistent typography.
5. **Legal and company text** — About, Privacy, Terms, Cookie pages render whatever your admin publishes at `/content/pages/{slug}`. Nothing is invented.
6. **Statistics** — shown only if `/content/site-settings` returns verified `stats`.
7. **Imported PDF topics** — no automated source importer is implemented yet. Review source material before creating a draft project; the frontend only displays published records.
8. **Tests/QA** — run the documented backend tests and existing Playwright suite against the deployment; database-backed tests require a running Docker daemon.

## Optional design skills

```
npx skills@latest add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"
npx skills@latest add oil-oil/oil-ui
npx skills@latest add benjitaylor/skills --skill stageshow
npx skills@latest add emilkowalski/skills
```
