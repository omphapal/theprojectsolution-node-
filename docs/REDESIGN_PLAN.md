# Redesign plan

## Goal

Turn the site from a business brochure into the place a student goes to **find, understand and prepare** a final-year project — while keeping every working business flow (WhatsApp, enquiries, admin, API) intact.

## Principles

1. **Real data only.** Catalogue facts come from the live site or the API. Derived information (build type, stack size, learning guidance) is computed from a record's technology list and labelled as general guidance. No invented ratings, popularity, counts, difficulty or screenshots.
2. **Project discovery is the core.** Home, navigation and every page lead to Explore, the Finder or a project.
3. **Students at different stages need different doors.** "No topic yet" → Finder; "have a topic" → Idea Lab / custom brief; "building now" → Learning Hub + checklist.
4. **Keep the architecture.** No framework, backend or database change. New features run on the existing API contracts plus static content.
5. **Performance over spectacle.** One orchestrated motion moment (hero deck), CSS 3D instead of WebGL in the hero, native scrolling.

## Information architecture

| Nav item | Route | Purpose |
|---|---|---|
| Explore ▾ | `/projects` | Search + multi-filter + sort + compare; menu links by track, branch, Idea Lab, Compare, custom idea |
| Project Finder | `/finder` | 6-question transparent matcher |
| Technologies | `/technologies`, `/technologies/[slug]` | 24 learning pages with related projects and topic ideas |
| Learn ▾ | `/learn`, `/learn/[slug]`, `/checklist` | 12 guides by stage, progress checklist |
| Services | `/services`, `/services/[slug]` | The 6 live services |
| About / Contact | `/about`, `/contact` | Verified business info, enquiry form, WhatsApp |

Utility routes: `/project-topics` (Idea Lab), `/compare`, `/shortlist` (saved), `/custom-project`, `/faq`, `/knowledge`, `/articles/[slug]`, legal pages, `/admin`.

### URL preservation

All live PHP URLs redirect permanently: `/project.php?slug=x` → `/projects/x`; `/projects.php?cat=…` → `/projects?track=…`; `/projects.php?branch=…` → `/projects?branch=…`; `/services.php`, `/about.php`, `/contact.php`, `/terms.php`, `/privacy.php`, `/project-topics.php`, `/index.php`. Project slugs are identical to the live site.

## Feature selection (what was built and why)

| Feature | Decision | Reason |
|---|---|---|
| Explore with search, suggestions, multi-filter, sort, shareable URLs | Built | Core job; the live site has one-dimensional filters |
| Project Finder | Built | Answers "what should I build?" without needing an AI API; every match lists its reasons |
| Project detail: build / get / stack / learn / need / before / viva | Built | Fixes the truncated live pages; connects projects to learning |
| Technology Explorer | Built | Students pick stacks before projects; links technologies ↔ projects ↔ topic ideas |
| Learning Hub (12 guides) | Built | Documentation, PPT and viva are core services; free guidance builds trust |
| Preparation checklist with saved progress | Built | Cheap, useful all year, browser-only (no account) |
| Compare (up to 3) + Saved + Recently explored | Built | Shortlisting is how students decide; localStorage, no login |
| Idea Lab (668 topics by problem area / technology) | Redesigned | Existing real data, better framed |
| Site search (`/`, Ctrl/⌘K) | Built | Search accessible from every page |
| Chatbot | Removed | No working backend endpoint |
| 3D robotic-arm hero | Removed | Unrelated to the catalogue; WebGL cost on student phones |
| Student success stories / showcase | Not built | No verified content exists; testimonials render only when published via the admin |
| Project modification request | Reused | `/custom-project?base=<slug>` (existing wizard) |
| Accounts / server-side saved lists | Not built | Requires auth for students; localStorage covers the need now |

## Phasing used

1. Audit live site + repo; baseline commit.
2. Data layer: captured catalogue, technology knowledge base, guides, merge with API.
3. Design system + layout shell (header, search, footer, WhatsApp).
4. Pages: home → explore → detail → finder → technologies → learn/checklist → compare/saved → services/about/contact → Idea Lab.
5. Cleanup: dead components, routes, dependencies, stock images, superseded docs.
6. QA: build, typecheck, screenshots at 1440/768/390/360, Playwright journeys, axe; fix and re-run.

## Recommended next steps

See `IMPLEMENTATION_REPORT.md` §8.
