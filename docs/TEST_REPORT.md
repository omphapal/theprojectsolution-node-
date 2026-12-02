# Test report

**Date:** 2 December 2026 · **Environment:** Windows 11, Node 24.15, Next.js 16.4.6 production build (`next start`, port 3101), Playwright 1.65.1 Chromium.
**Backend:** the Spring API was **not running** (no Docker daemon). All results therefore also verify the offline behaviour: captured catalogue renders, empty states are honest, and the enquiry form falls back to WhatsApp.

Everything below was actually executed. Nothing is reported as passing that was not run.

## 1. Static checks

| Command | Result |
|---|---|
| `npx tsc --noEmit` | ✅ Pass (0 errors) |
| `npx next build` | ✅ Pass — 33 routes compiled |
| Lint | ⚠️ Not run — the project has no ESLint configuration (`next lint` was removed in Next 16; none was set up before this work) |
| Unit tests | ⚠️ None exist in the frontend; behaviour is covered by the e2e suite below |
| Backend `mvnw package` | Not re-run — backend code was not changed (see `BACKEND_IMPLEMENTATION_REPORT.md`) |

## 2. End-to-end suite — `e2e/site.spec.ts`

Command: `npx playwright test` → **47 passed, 0 failed (45.9 s)**. Full log: `artifacts/qa/playwright-run.txt` (git-ignored, regenerated on each run).

| | Test |
|---|---|
| ✅ | routes › / renders with one h1, no page errors and no horizontal overflow (634ms) |
| ✅ | routes › /projects renders with one h1, no page errors and no horizontal overflow (514ms) |
| ✅ | routes › /projects/women-safety-app-live-location renders with one h1, no page errors and no horizontal overflow (440ms) |
| ✅ | routes › /projects/smart-irrigation-system-esp32 renders with one h1, no page errors and no horizontal overflow (471ms) |
| ✅ | routes › /finder renders with one h1, no page errors and no horizontal overflow (360ms) |
| ✅ | routes › /compare renders with one h1, no page errors and no horizontal overflow (345ms) |
| ✅ | routes › /shortlist renders with one h1, no page errors and no horizontal overflow (356ms) |
| ✅ | routes › /project-topics renders with one h1, no page errors and no horizontal overflow (446ms) |
| ✅ | routes › /technologies renders with one h1, no page errors and no horizontal overflow (400ms) |
| ✅ | routes › /technologies/esp32 renders with one h1, no page errors and no horizontal overflow (406ms) |
| ✅ | routes › /technologies/python renders with one h1, no page errors and no horizontal overflow (440ms) |
| ✅ | routes › /learn renders with one h1, no page errors and no horizontal overflow (375ms) |
| ✅ | routes › /learn/viva-preparation renders with one h1, no page errors and no horizontal overflow (376ms) |
| ✅ | routes › /checklist renders with one h1, no page errors and no horizontal overflow (371ms) |
| ✅ | routes › /services renders with one h1, no page errors and no horizontal overflow (389ms) |
| ✅ | routes › /services/documentation renders with one h1, no page errors and no horizontal overflow (357ms) |
| ✅ | routes › /about renders with one h1, no page errors and no horizontal overflow (359ms) |
| ✅ | routes › /contact renders with one h1, no page errors and no horizontal overflow (387ms) |
| ✅ | routes › /custom-project renders with one h1, no page errors and no horizontal overflow (392ms) |
| ✅ | routes › /faq renders with one h1, no page errors and no horizontal overflow (341ms) |
| ✅ | routes › unknown project, technology and guide return 404 (513ms) |
| ✅ | legacy URLs from the PHP site › /project.php?slug=iot-smart-parking-system redirects (347ms) |
| ✅ | legacy URLs from the PHP site › /projects.php?cat=iot redirects (373ms) |
| ✅ | legacy URLs from the PHP site › /projects.php?branch=computer-it redirects (370ms) |
| ✅ | legacy URLs from the PHP site › /projects.php redirects (377ms) |
| ✅ | legacy URLs from the PHP site › /services.php redirects (282ms) |
| ✅ | legacy URLs from the PHP site › /contact.php redirects (325ms) |
| ✅ | legacy URLs from the PHP site › /resources redirects (314ms) |
| ✅ | explore: search, filter, empty state and clear (828ms) |
| ✅ | explore: track filter from URL (391ms) |
| ✅ | project page: real data, WhatsApp enquiry and viva section (403ms) |
| ✅ | save and compare two projects (1.2s) |
| ✅ | project finder recommends with reasons (3.5s) |
| ✅ | checklist progress persists after reload (485ms) |
| ✅ | site search opens with / and navigates (590ms) |
| ✅ | mobile menu traps focus and closes with Escape (834ms) |
| ✅ | enquiry form validates and offers WhatsApp when the API is unreachable (923ms) |
| ✅ | sitemap lists catalogue projects, guides and technologies (124ms) |
| ✅ | accessibility (axe, WCAG 2.2 A/AA) › / has no serious or critical violations (3.0s) |
| ✅ | accessibility (axe, WCAG 2.2 A/AA) › /projects has no serious or critical violations (3.0s) |
| ✅ | accessibility (axe, WCAG 2.2 A/AA) › /projects/smart-irrigation-system-esp32 has no serious or critical violations (2.7s) |
| ✅ | accessibility (axe, WCAG 2.2 A/AA) › /finder has no serious or critical violations (2.4s) |
| ✅ | accessibility (axe, WCAG 2.2 A/AA) › /technologies/esp32 has no serious or critical violations (2.6s) |
| ✅ | accessibility (axe, WCAG 2.2 A/AA) › /learn/viva-preparation has no serious or critical violations (2.4s) |
| ✅ | accessibility (axe, WCAG 2.2 A/AA) › /checklist has no serious or critical violations (2.6s) |
| ✅ | accessibility (axe, WCAG 2.2 A/AA) › /contact has no serious or critical violations (2.5s) |
| ✅ | accessibility (axe, WCAG 2.2 A/AA) › /project-topics has no serious or critical violations (2.7s) |

Each route test asserts HTTP 200, exactly one `h1` and one `main`, no uncaught page errors, and no horizontal overflow at 1440px and 360px. The axe tests use tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa` and fail on any serious or critical violation.

### Failures found by the suite and fixed (then re-run green)

| Finding | Fix |
|---|---|
| Unknown `/projects/<slug>` returned **200** | `notFound()` resolved in `generateMetadata` (before streaming); also for technologies and guides |
| axe `svg-img-alt` on decorative illustrations | Decorative `ProjectArt` is `aria-hidden` |
| axe `color-contrast` on WhatsApp card subtext (85% white on green) | Full white |
| axe `color-contrast` on hero elements | Measured mid entrance-animation; axe now waits 1.5 s and passes on the settled page |
| Test-only issues (ambiguous locators, ESP32 family count) | Locators made exact; expectation corrected to 3 (ESP32 + two ESP8266/NodeMCU projects) |

## 3. Visual review

Screenshots: `node scripts/qa-screenshots.mjs artifacts/qa "<paths>" "<widths>"`; long pages sliced with `scripts/qa-slice.cjs`; overflow finder `scripts/qa-overflow.mjs`.

| Width | Pages inspected |
|---|---|
| 1440 (desktop) | home, explore, project detail, finder, technology detail, learn, guide, idea lab, services, about, contact |
| 768 (tablet) | home, explore, technology detail, learn, idea lab, compare |
| 390 (phone) | home, explore, project detail, finder, technology detail, learn, idea lab, contact |
| 360 (small phone) | overflow check on 15 routes — 0 px overflow on all |

Issues found visually and fixed: unlayered component CSS overriding Tailwind utilities (header CTA visible on mobile, card title sizes ignored); scroll-reveal leaving the "How it works" steps invisible; Idea Lab marquee collapsing its text column; mobile overflow from truncating text in implicit grid columns; display headline tracking too tight and size cap too large; nav labels wrapping; "What you need" mixing software and hardware items; duplicate abstract on project pages; identical-looking illustrations within a track; Workshops card orphaned on the services grid.

## 4. Performance (local lab, not field data)

`node scripts/qa-perf.mjs` — 390px viewport, 4× CPU throttle, local server, no network throttling:

| Route | LCP | CLS | JS transferred (uncompressed) |
|---|---:|---:|---:|
| `/` | 1092 ms | 0.000 | 138 KB |
| `/projects` | 412 ms | 0.000 | 138 KB |
| `/projects/smart-irrigation-system-esp32` | 912 ms | 0.000 | 171 KB |
| `/finder` | 248 ms | 0.000 | 138 KB |
| `/technologies` | 296 ms | 0.000 | 202 KB |

Lighthouse was not available and was not run. The previous build was not measured the same way, so no before/after speed claim is made.

## 5. Not tested / limitations

- Successful enquiry submission against a live API (no backend running). The success branch is unchanged from the previous implementation; the failure → WhatsApp branch is tested.
- Admin console beyond "builds and returns 200".
- Browsers other than Chromium; real iOS/Android devices.
- Screen readers (automated axe checks and keyboard flows only).

## 6. Follow-up: hydration error and dev-mode crawl (2 December 2026)

**Reported:** "Hydration failed… `<Phone>` in `ProjectArt.tsx`" in `next dev`.

**Root cause:** `ProjectArt` created one seeded random generator and passed the *same mutable closure* to its motif child components. React Strict Mode (dev only) renders components twice, so the client's second render consumed different random numbers than the server's single render. The production build doesn't double-render, which is why the e2e suite didn't catch it.

**Fix:** each motif derives its own generator from the slug (`seed(\`${slug}:Phone\`)`), so rendering is pure and identical on every render.

**New check:** `npm run qa:console` (`scripts/qa-console.mjs`) crawls 36 routes at 1440 and 390px against `next dev`. It also drives menus, search, track tabs, filters, compare, the Finder, the checklist and the enquiry form, and records every console error or warning, page error, failed request and 4xx/5xx response.

| Finding | Fix |
|---|---|
| Hydration mismatch in `ProjectArt` | Pure per-motif generators |
| Next.js warning: `scroll-behavior: smooth` without `data-scroll-behavior` | Added `data-scroll-behavior="smooth"` to `<html>` |
| Next.js warning: admin logo is LCP but lazy-loaded | `loading="eager"` on admin logos |

Result after fixes: **no hydration errors, console errors or warnings** on any route or interaction. Remaining log entries are expected: the browser logs the intentional 404 page, and the admin's `/backend/auth/*` calls fail because the Spring API isn't running.

The e2e route tests now also fail on any console error (which catches production hydration errors #418/#423). Re-run: **47 passed**.

## 7. Visual redesign ("Liquid Glass Lab") — verification, 2 December 2026

All of the following were executed against the production build (`next start`, port 3101) unless noted.

| Check | Result |
|---|---|
| `npx tsc --noEmit` | ✅ Pass |
| `npx next build` | ✅ Pass |
| Playwright `e2e/site.spec.ts` | ✅ **58 passed, 0 failed** (1.6 min) — the 47 earlier tests plus 11 new ones: homepage WhatsApp links (all direct `wa.me` with messages), every project card names its own project, context messages on project page / floating button / services / contact / Finder results, mobile contact bar, no broken images on 6 routes, WebGL mounts on desktop only (not on mobile or reduced motion) |
| axe (WCAG 2.2 A/AA, 9 routes incl. glass and gradient pages) | ✅ No serious/critical violations |
| Dev-mode console crawl (`npm run qa:console`, 38 routes × 2 widths + interactions) | ✅ No hydration errors, no app console errors. Remaining: intentional 404; offline-API noise; `THREE.Clock` deprecation emitted inside React Three Fiber (upstream); headless software-GL "GPU stall due to ReadPixels" during environment-map generation |
| Overflow at 360/390px | ✅ 0px on all checked routes (two mobile overflows found and fixed: implicit grid columns sized by `truncate` text) |

**Fixed during this verification:** 3D glass shapes overlapping the hero text (resized and confined), a floating badge overlapping the preview card, empty space in bento compact cards (new "split" card), `<div>` inside `<ol>` (invalid HTML), deprecated `priority` on `next/image` (→ `preload` + `loading="eager"`), deprecated `iridescenceThicknessRange` (three r187), the Next.js warning that the project-page LCP image was lazy, and the WhatsApp green and gradient blue end failing 4.5:1 contrast.

**Lab performance (390px, 4× CPU throttle, local):**

| Route | LCP | CLS | JS |
|---|---:|---:|---:|
| `/` | 1.90–2.03 s | 0.000 | 143 KB |
| `/projects` | 0.44 s | 0.000 | 143 KB |
| `/projects/smart-irrigation-system-esp32` | 0.60 s | 0.000 | 143 KB |
| `/finder` | 0.39 s | 0.000 | 143 KB |
| `/technologies` | 0.41 s | 0.000 | 143 KB |

One homepage run recorded **CLS 0.549**. It could not be reproduced: three repeat runs and a cold-cache server restart (layout-shift observer with sources) all measured 0.000. It is recorded here as an unexplained single observation; monitor field CLS after deployment. Homepage LCP rose from ~1.1 s to ~2.0 s because the hero now has a real photograph.

**Not tested:** browsers other than Chromium, real devices, a live WhatsApp send (links verified by URL and message, not by opening WhatsApp), and WebGL on real GPUs (headless uses software rendering).
