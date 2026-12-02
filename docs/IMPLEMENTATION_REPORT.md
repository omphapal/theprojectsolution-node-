# Implementation report — student-first redesign

**Date:** 2 December 2026 · **Baseline commit:** `29e6ac1` (project-local repository)
The earlier backend report moved to `BACKEND_IMPLEMENTATION_REPORT.md`.

## 1. Outcome

The public site was rebuilt around project discovery and student preparation. It now uses the business's **real published catalogue (20 projects)** and works when the Spring API is offline: the live-site records render; enquiry failure falls back to WhatsApp. All live PHP URLs redirect to the new routes. Backend, database and admin were not changed.

## 2. Data

| Source | File | Content |
|---|---|---|
| Live site (captured 2026-12-02) | `src/data/catalogue.json` | 20 projects: title, branch, category, technologies, abstract, features, deliverables, source URL. Reproducible: `node scripts/parse-live-catalogue.cjs docs/source-live src/data/catalogue.json` |
| Source PDFs (pre-existing) | `src/data/project-topics.json` | 668 topic titles with page citations (Idea Lab) |
| Spring API | `/projects` | Published records merge over captured ones by slug (`src/lib/projects-data.ts`) |
| Written for this site | `src/lib/tech.ts` | 24 technologies: summary, what you learn, prerequisites, setup, hardware kit, viva questions, official docs link |
| Written for this site | `src/lib/guides.ts` | 12 Learning Hub guides across 4 stages |
| Live site | `src/lib/site.ts` | Contact details, 6 services, "what you get", process, About wording |

Derived facts are computed only from a record's technology list: hardware vs software, stack size, matched technologies. Difficulty, popularity and ratings are not shown anywhere because they don't exist in the data.

## 3. Features

| Feature | Route | How students use it |
|---|---|---|
| Homepage | `/` | Hero search + three-door entry ("no topic / have a topic / building now"), track explorer, technology wall, process + deliverables, learning stages, Idea Lab marquee |
| Explore | `/projects` | Instant search with suggestions (projects, technologies), multi-filters (track, build type, branch, technology), 4 sorts, shareable URL state, load-more, empty-state recovery (topic search, Finder, custom request) |
| Project detail | `/projects/[slug]` | What you'll build · What you get · Stack (linked to tech pages) · What you'll learn · What you need (software / hardware) · Before you start (prereqs + official docs) · Viva questions · related projects · WhatsApp enquiry prefilled with the project · request customisation · save/compare · recently explored |
| Project Finder | `/finder` | Six questions → ranked matches with "why it fits" and cautions; scoring rules disclosed on the page |
| Technology Explorer | `/technologies`, `/technologies/[slug]` | Learning page per technology with projects that use it and topic ideas that mention it |
| Learning Hub | `/learn`, `/learn/[slug]` | 12 guides (choose topic, abstract, synopsis, database, UML/DFD, setup, reading code, Git, report, PPT, demo, viva) |
| Checklist | `/checklist` | 12 stages / 29 tasks, progress saved in the browser |
| Compare / Saved | `/compare`, `/shortlist` | Up to 3 side by side (only real fields); saved list (keeps the old shortlist storage key) |
| Idea Lab | `/project-topics` | 668 topics by real-world problem or technology; "Start with this idea" → custom brief |
| Site search | header (`/`, Ctrl/⌘K) | Accessible combobox across projects, technologies, guides, pages; falls through to topic search |
| Services / About / Contact | `/services*`, `/about`, `/contact` | Live services and wording; verified contact details; enquiry form with WhatsApp fallback |

### Backend integration

No new endpoints were needed. Used: `GET /projects`, `GET /projects/{slug}`, `GET /content/site-settings`, `GET /content/pages/about`, `GET /faqs`, `GET /testimonials`, `GET /articles`, `POST /enquiries` (now sends `domain` = the project/service the enquiry is about), `POST /analytics/events` (consent-gated, unchanged). Removed client use of the non-existent `POST /chat/messages`.

## 4. Components

**Added:** `HeroDeck`, `TrackExplorer`, `ExploreProjects`, `CompareTray`, `CompareView`, `ProjectActions`, `RecentTracker`, `ProjectFinder`, `Checklist`, `SiteSearch`, `ProjectArt`; libs `catalogue`, `projects-data`, `tech`, `guides`, `finder`, `local-lists`, `search-index`.

**Redesigned:** `Header`, `Footer`, `WhatsAppButton`, `ProjectCard`, `EnquiryForm`, `ShortlistPage`, `Bits`, `Photo`, `Providers`; all public pages.

**Removed:** `Chatbot`, `ProjectDiscovery`, `FeaturedProjectShowcase`, `DomainTabs`, `ProcessTimeline`, `EngineeringHeroVisual`, `Marquee`, `ShortlistButton`, `TaxonomyPages`, `HeroStage`, `RoboticArmScene`, `Reveal`; routes `/domains*`, `/branches*`, `/showcase`, `/resources` (all redirected); 8 stock photos. `ModelStage`/`ModelViewer` (React Three Fiber) are kept, for projects that get a real `modelUrl`.

## 5. Dependencies

| Change | Package | Reason |
|---|---|---|
| Removed | `zustand` | Never imported |
| Removed | `gsap`, `@gsap/react` | Single timeline; replaced by CSS |
| Removed | `lenis` | Smooth-scroll hijack; native scroll is lighter and more accessible |
| Added (dev) | `@axe-core/playwright` | Automated accessibility audit |
| Kept | `motion`, `three`, `@react-three/fiber`, `@react-three/drei`, `@tanstack/react-query`, `react-hook-form`, `zod`, `lucide-react` | In use |

## 6. Research and tooling decisions

Reviewed (README, licence, install method): UI/UX Pro Max (MIT), RC's Frontend Skill (MIT), Design Engineering Skill (MIT), Claude Code Frontend Design Toolkit (MIT index), Anthropic `frontend-design` skill (anthropics/skills), shadcn/ui (MIT), Magic UI (MIT), React Bits (MIT + Commons Clause), Aceternity UI (proprietary licence), GSAP skills (MIT), Emil Kowalski skills (MIT), Motion (MIT), Lenis (MIT), React Three Fiber (MIT).

**Nothing was installed.** The skill installers write into global agent configuration or run CLIs inside the project, and their concrete rules can be applied by hand. Applied rules: one orchestrated motion moment; labels must carry information; no identical "SaaS card kit"; real actions only (every control works or is removed); reduced-motion and no-WebGL fallbacks; check 320–1440px. Component libraries were not added: the design needs few primitives, and React Bits' Commons Clause and Aceternity's licence add obligations for a commercial site.

## 7. Accessibility, SEO, performance

- **Accessibility:** skip link; one `h1` and one `main` per page; visible focus; WAI-ARIA tabs, combobox/listbox and modal dialogs with focus trap and Escape; `aria-pressed` toggles; native radio/checkbox inputs in the Finder; labelled form fields with `aria-describedby` errors; touch targets ≥40–48px; reduced-motion support; decorative SVGs hidden from assistive tech.
- **SEO:** per-page titles and descriptions, canonicals, Open Graph, Organization JSON-LD with address, BreadcrumbList, CreativeWork per project, Article per guide, FAQPage when published; sitemap with the catalogue, 24 technologies, 12 guides and 6 services; llms.txt / llms-full.txt; real 404s; permanent redirects for every live PHP URL.
- **Performance:** fonts self-hosted with `display: swap`; hero is HTML/CSS (no WebGL, no hero photo); animations are transform/opacity only; no scroll-jacking. Lab measurements are in `TEST_REPORT.md`.

## 8. Known limitations and next steps

1. **The database is still empty.** Import the 20 captured projects through the admin (or a reviewed seed migration) so the team can edit them. Matching slugs will override the captured data automatically.
2. **No real media.** Screenshots, demo videos and hardware photos are the biggest remaining upgrade (see `IMAGE_AND_ASSET_LICENSES.md`).
3. FAQ, testimonials and articles appear only once published in the admin. The FAQ page shows a helpful empty state until then.
4. Saved / compare / checklist live in the browser (no student accounts).
5. Legacy redirects carry the original query string (`/projects/x?slug=x`); canonicals point to the clean URL.
6. Backend integration tests still need Docker/MySQL (unchanged from the backend report). Lighthouse and field Core Web Vitals were not measured.
7. Topic-bank titles are not specifications; they stay labelled as starting points.

## 9. Visual redesign ("Liquid Glass Lab")

A second pass replaced the calm "lab notebook" look with a vivid glassmorphism design: aurora stages, a WebGL hero, 17 licensed photos, photo-led project cards in four compositions, parallax and scroll storytelling, and WhatsApp on every surface (context-aware messages, one configurable number). Details: `VISUAL_REDESIGN.md`; tokens and glass recipes: `DESIGN_SYSTEM.md`; photo provenance: `IMAGE_AND_ASSET_LICENSES.md`; verification: `TEST_REPORT.md` §7.

New: `components/home/Hero.tsx`, `three/HeroOrbs.tsx`, `home/LabGallery.tsx`, `home/Journey.tsx`, `fx/Interactions.tsx` (spotlight, tilt, magnetic), `fx/ParallaxPhoto.tsx`, `whatsapp/WhatsApp.tsx`, `lib/whatsapp.ts`, `data/photos.ts`, `/credits`, `scripts/optimise-photos.cjs`, `scripts/qa-viewport.mjs`, `scripts/qa-cls.mjs`. Removed: `HeroDeck`, `TrackExplorer`, `ProjectArt`, the legacy `whatsappLink` helper. No dependencies added. Configuration: optional `NEXT_PUBLIC_WHATSAPP_NUMBER`.
