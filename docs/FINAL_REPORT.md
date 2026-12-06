# Premium transformation: final report

Date: 3 December 2026. Nothing in this report has been committed. All changes are in the working tree for review.

## 1. Frontend changes

**Art direction: "Editorial Lab"** (see `docs/DESIGN_SYSTEM.md`)

The earlier design used multi-hue gradients, aurora glows, uppercase display type and rainbow track colours. It has been replaced:

- **Palette.** Bone paper `#f5f2ed`, aubergine ink `#19131f`, the logo violet `#5b1d86` and one warm accent, ember `#e0854a`. Tokens are defined in `globals.css` `@theme`.
- **Old token names still work.** Legacy names (coral, saffron, cyan, blue and others) are aliases onto the new palette, so no component broke.
- **Contrast.** Every text pair was computed and passes WCAG AA.
- **Typography.** Geist for body and headings, Instrument Serif italic for one emphasised phrase per heading and for numerals, Geist Mono for labels. All three are self-hosted with `next/font`.
- **Glass.** Used only on the header pill, hero search and card, project stack panel, Finder teaser, consent dialog and mobile bar.
- **Removed.** Glows, gradient buttons and the aurora.
- **Track colours.** Muted, and used only as identity dots.

**Images**

All 17 licensed photos are colour-graded with the same treatment by `scripts/grade-photos.cjs`. The output goes to `public/images/graded/`; the masters are untouched. `/credits` states the changes made to each photo.

**3D**

- The hero now shows a procedural circuit board (`CircuitBoard.tsx`, R3F + drei). Signal pulses travel along non-crossing traces into a glass-lidded processor, and the board reacts to the pointer and to scrolling. It replaced the glass orbs.
- It is gated to desktops with at least 4 cores, no reduced-motion setting, no Save-Data and WebGL available, and it starts when the browser is idle.
- At runtime it lowers DPR on frame drops, falls back to a static image below 15 fps in the first 2 s, and pauses when offscreen.
- Measured: 60 fps on the AMD iGPU (D3D11). Under software GL it falls back to the static image in about 2 s.

**Navigation**

- The header is a glass pill. A Motion `layoutId` indicator follows the hovered or active link, and a 2 px scroll-progress line sits under it.
- The footer has an editorial CTA, the three WhatsApp CTAs, a large wordmark and a **Cookie settings** button.

**Pages reworked**

- Home: hero, track index with hover photo reveal, technology grid, dark Finder teaser, learning hub, gallery and journey.
- Also: `PageHero`, project detail, project cards, contact, technologies and the cookie policy.
- The cookie policy now lists the real storage keys.

**Analytics client**

- `src/lib/analytics.ts` and `ConsentAndTracking.tsx`: a consent dialog, page views, engaged time, and click delegation for WhatsApp, call, email and outbound links.
- Conversion and interaction tracking was added to the enquiry form, the custom-request wizard, the Finder, site search and save/compare.

**Admin**

- `/admin/analytics` was rebuilt, with charts built to the dataviz rules: one series colour, a crosshair tooltip that works from the keyboard, a data table under each chart, and no dual axes.
- `/admin/visitors` now polls every 15 s. It previously used an SSE stream that the backend no longer had.

## 2. Backend changes

- **Analytics.** `AnalyticsController` was rewritten, and `Classifier`, `AnalyticsStore` (JdbcTemplate, prepared statements only) and `AnalyticsRetention` are new. The old JPA `AnalyticsEvent` / `AnalyticsRepository` were removed.
- **Rate limiting.** New `RateLimitFilter`:

  | Endpoint | Limit | Window |
  |---|---|---|
  | Login | 10 requests | 5 min |
  | Enquiry | 8 requests | 1 hour |
  | Custom request | 5 requests | 1 hour |
  | Analytics | 300 requests | 5 min |

  It reads the trusted-proxy-aware `X-Forwarded-For`. Header values are never resolved through DNS. It logs a warning if a trusted proxy sends no client address.
- **`SecurityConfig`.**
  - The analytics endpoint is exempt from CSRF, because `sendBeacon` cannot send the token.
  - 401 and 403 responses are now written as JSON directly. Previously, `sendError` re-dispatched to `/error`, which turned every 403 into a 401.
  - The ERROR dispatch is now permitted.
- **Other.** `@EnableScheduling`, new `app.analytics` and `app.rate-limit` config, and the JDBC session timezone forced to UTC. The Database Explorer shows the new tables but not the hashed keys.

## 3. Database changes

- `V2__visitor_analytics.sql` is a **new, additive** Flyway migration. It adds `visitors`, `visitor_sessions`, `page_views` and `visitor_events`, with 5 foreign keys, CHECK constraints and time and path indexes.
- No existing table was altered or dropped.
- The legacy `analytics_events` table is untouched and is excluded from the retention purge.

## 4. Features added

- Consent-gated first-party analytics:
  - visitors (new and returning), sessions, page views and engaged time
  - sources, referrers, UTM campaigns, devices, browsers, OS and country (from the CDN header)
  - 5 conversion events and 5 interaction events
- Admin dashboard for 7, 30, 90 or 365 days, plus a live-visitors view.
- Cookie settings dialog that can be reopened from the footer and the cookie policy.
- Rate limiting.
- Daily data-retention purge.

Privacy guarantees are in `docs/ANALYTICS.md`: no IP stored, no raw user agent, no fingerprinting, HMAC-hashed IDs, admin pages excluded, bots and automated browsers excluded.

## 5. Libraries

**No new dependencies.** Everything was built with what was already installed:

- Frontend: `three`, `@react-three/fiber`, `@react-three/drei`, `motion`, `@tanstack/react-query`, `lucide-react`.
- Backend: Spring JDBC, Flyway, Testcontainers.
- `sharp`, used by the grading script, was already present.

Licences: MIT (three, R3F, drei, motion, TanStack), ISC (lucide), Apache-2.0 (Spring, sharp), OFL-1.1 (fonts).

## 6. Assets

- 17 Wikimedia Commons photos (10 CC0, 5 CC BY-SA, 2 CC BY), now graded. BY-SA adaptations are shared alike, as stated on `/credits`.
- The 3D board is procedural; no models or textures were downloaded.
- No AI-generated images.

Details are in `docs/IMAGE_AND_ASSET_LICENSES.md`.

## 7. Security

- Validation on the analytics endpoint: ID and event regexes, path sanitising, length clipping, bot filtering, a 4 s dedupe and rate limiting.
- Analytics endpoints are admin-only and covered by tests.
- Prepared statements throughout. Dynamic SQL uses column names chosen inside the class only.
- `ANALYTICS_SALT` comes from the environment. If it is missing, a random per-process salt is used and a warning is logged.
- No secrets were added to the frontend or the repository. `.env.example` files contain placeholders only.
- **Finding, verified by experiment:** the Next.js `/backend/*` rewrite does **not** add the client IP to `X-Forwarded-For`. It only passes through what the client sent. Section 11 covers the consequence and the fix.

## 8. Performance

Measured with `scripts/qa-perf.mjs` against `next start`, at 390 px with 4× CPU throttling. These are lab numbers, not field data.

| Route | LCP | CLS | JS |
|---|---:|---:|---:|
| `/` | 816 ms | 0.000 | 143 KB |
| `/projects` | 444 ms | 0.000 | 159 KB |
| `/projects/smart-irrigation-system-esp32` | 364 ms | 0.000 | 143 KB |
| `/finder` | 1048 ms | 0.000 | 157 KB |
| `/technologies` | 428 ms | 0.000 | 143 KB |

On mobile, three.js is never downloaded: the scene is loaded dynamically and gated. A full Lighthouse run was **not** done, because Lighthouse isn't installed and I didn't add it.

## 9. Bugs found and fixed

| # | Bug | Fix |
|---|---|---|
| 1 | 403 responses were reported as 401 (`sendError` → `/error` blocked). | 401/403 now written as JSON directly; ERROR dispatch permitted. |
| 2 | `MysqlMigrationTest` used `@LocalServerPort` without `RANDOM_PORT`, so it was **always skipped**. | Fixed in the new `MysqlTestSupport` base class. |
| 3 | The Java HTTP client user agent was not classed as a bot. | Added to the bot regex. |
| 4 | The rate limiter's trusted-proxy check did DNS lookups on header values. | Exact string matching only. |
| 5 | The retention purge would have deleted rows from the legacy `analytics_events` table. | Legacy table excluded from the purge. |
| 6 | `/admin/visitors` relied on a removed SSE endpoint. | Now polls every 15 s. |
| 7 | The cookie policy listed storage keys that don't exist. | Replaced with the real keys. |
| 8 | Layout: the hero headline wrapped to four lines, the footer wordmark was clipped, and the track list disappeared because of scroll-timeline reveal. | All three fixed. |
| 9 | QA scripts used `127.0.0.1`, which the Next dev server blocks as a cross-origin dev request. | Scripts now use `localhost`. |

## 10. Tests

All results below were actually run.

| Suite | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | clean |
| Production build | `npm run build` | success |
| Playwright e2e | `npx playwright test` | **58 passed**: journeys, WhatsApp links, images, WebGL gating, and axe WCAG 2.2 A/AA on project, technology and guide pages |
| Backend unit + integration | see below | **23 passed, 0 skipped** |
| Analytics through the proxy | manual curl run | passed |
| Visual | `qa-screenshots.mjs`, 7 routes at 1440 px and 390 px | no horizontal overflow, no console errors |

Backend command:

```
IT_DB_URL=jdbc:mysql://127.0.0.1:3317/ps_it?... ./mvnw -o test
```

This ran against a throwaway MySQL 8.0.45 instance. Docker was not running, so Testcontainers was not exercised.

The manual curl run sent hits through `next start` and the Spring API into MySQL, and checked:

- the query string is stripped
- Google is classified as `search`
- country `IN` is taken from the header
- device, browser and OS are reduced to categories
- the conversion is stored
- an unknown event returns 400
- a bot hit is not stored
- only a 64-character digest is stored as the visitor key

The first e2e run showed 34 failures. They were HMR websocket errors: an orphaned **dev** server on port 3101 had been reused instead of the production build. After stopping it, the suite passed 58/58. No tests were changed or weakened.

## 11. Remaining issues and recommendations

1. **Client IP behind the Next proxy.** This is a deployment requirement, documented in `backend/README.md`.
   - **The risk:** if the Next server is exposed directly to the internet, all visitors share one rate-limit bucket. Real customers could then hit the limit of 8 enquiries per hour across the whole site, and clients can forge `X-Forwarded-For` to get round the limits.
   - **The fix:** put nginx, Cloudflare or another CDN in front, configured to *overwrite* `X-Forwarded-For`.
   - **Why not in code:** Next's App Router does not expose the socket address.
2. **Pages not yet restyled.** About, services, learn, `technologies/[slug]` and the admin shell inherit the new tokens through the aliases, and pass the e2e and axe tests. They haven't had the editorial treatment the home and project pages got.
3. **Rate-limit counters are per process.** With several API instances, move rate limiting to the CDN/WAF or a shared store.
4. **No Lighthouse score.** Run it in CI or in PageSpeed Insights after deploying.
5. **Real project media.** Representative photos should be replaced with real project photos through the admin.

## 12. Migration and deployment

1. **Backup.** Back up the production database (`mysqldump`) before deploying.
2. **Migrate.** Deploy the API. Flyway applies `V2__visitor_analytics.sql` automatically at startup. It is additive, and no data is deleted.
3. **Set backend environment variables:**
   - `ANALYTICS_SALT`: random, 32 characters or more, kept secret.
   - `TRUSTED_PROXIES`: the address the Next server connects from.
   - Optional: `ANALYTICS_RETENTION_DAYS` (default 395), `ANALYTICS_TZ_OFFSET` (default +05:30), `RATE_LIMIT_ENABLED`.
4. **Front proxy.** Put a reverse proxy or CDN in front of Next that sets `X-Forwarded-For` to the client address (see item 1 in section 11).
5. **Build the frontend:** `npm ci && npm run build && npm start`. No new frontend environment variables.
6. **Verify after deploying:**
   - Accept analytics in a browser and browse a few pages.
   - Open `/admin/analytics` and confirm today's visitor appears.
   - Confirm `/backend/admin/analytics/summary` returns 401 when logged out.

---

# Addendum: catalogue, project-interest gate and MySQL 8 (second brief)

## A1. What was built

| Area | Result |
|---|---|
| Catalogue import | All 4 PDF catalogues (AI/ML 184, Python 90, Android 147, IoT 200), the second PDF (52) and the 20 live project pages: 693 source rows → **688 projects** (20 detailed, 668 project ideas). Exact duplicates merged with every source reference kept; 16 near-duplicates queued for admin review. Idempotent, dry-run first. See `PROJECT_IMPORT_REPORT.md`. |
| Visuals | Each project gets its own seeded SVG illustration by domain and motif, labelled as an illustration. No fake screenshots. Image metadata stored in `project_media`. |
| Customize My Project | 7-step wizard at `/finder` (old URL kept). IoT is the default and recommended domain. Recommendations come from catalogue records with stated reasons. Submitting creates a custom enquiry. |
| IoT priority | Homepage section "Explore IoT & Embedded Projects" with real counts and themes. IoT leads the default ordering and wins ties, but never outranks a better search match. |
| Interest gate | Full details need the interest form (name, mobile, course, project; optional email, college, year, requirements). Enforced on the server: `/catalogue/projects/{slug}/details` returns 403 until an interest exists. A returning visitor is recognised by an HttpOnly cookie, and the form is prefilled from the server. No personal data is kept in localStorage. The public teaser is the same for people and search engines. |
| Admin | `/admin/leads`: stats, search, filters, detail view, status, notes, CSV export (every action audited). `/admin/catalogue`: import preview/apply, batches, duplicate review, content status. |
| Responsiveness | Text clipping fixed and checked at 360, 375, 390, 430, 768, 1024, 1366 and 1920 px across 25 routes. |
| SEO | Canonicals never point to localhost in production. Topic-only idea pages are `noindex,follow` and left out of the sitemap. |
| Content conflicts | Listed in `CONTENT_CONFLICTS.md`; live contact details unchanged. |

## A2. Database

- Migration `V3__catalogue_leads_and_interests.sql` is additive (new tables, new columns on `projects`, one widened check constraint). It deletes nothing.
- Credentials come only from environment variables. Two accounts: `tps_app` (data only) for the app and `tps_migrator` (DDL) for Flyway, created by `scripts/db/create-app-users.sql`.
- Step-by-step procedure, including backup, the Flyway baseline case, verification and rollback: **`docs/DATABASE_OPERATIONS.md`**.
- **The real `TheProjectSolution` database has not been touched.** Its root credential was not available in this environment. Everything was tested on throwaway MySQL 8 databases (see A3). Run `DATABASE_OPERATIONS.md` steps 1 to 6 on the real server.

## A3. Tests actually run

| Suite | Result |
|---|---|
| Backend (JUnit + MySQL 8, fresh database, includes 5 new catalogue/lead tests) | 28/28 passed |
| Playwright e2e + axe (API offline, teaser fallback) | 69/69 passed |
| Live gate check against the running API, unmocked (`scripts/qa-gate-live.mjs`) | 9/9 passed |
| Import on a database that already had data (3 projects, 1 enquiry, backed up first) | 686 inserted, 2 linked to existing records, 0 overwritten; second run inserted 0 |
| Least privilege (`tps_migrator` migrates, `tps_app` imports, `tps_app` denied CREATE and DROP) | Confirmed |
| Gated detail text in client bundles or teaser HTML | None found |

## A4. Remaining items

1. Run the database procedure on the real server (owner or developer with the root credential).
2. Resolve the items in `CONTENT_CONFLICTS.md` (phone number, unverified claims).
3. Optional: set `ENQUIRY_WEBHOOK_URL` to get a notification for each new enquiry. Without it, enquiries are only in the admin.
4. Review the 16 near-duplicate pairs in Admin → Catalogue.
5. Project ideas have titles and classifications only. Their content status stays "idea" until someone writes real details; nothing was invented.

## A5. Deployment additions

On top of section 12:
1. Set the backend variables `DB_*`, `FLYWAY_USERNAME`, `FLYWAY_PASSWORD` and optionally `LEAD_RETENTION_DAYS` and `ENQUIRY_WEBHOOK_URL`.
2. Set `NEXT_PUBLIC_SITE_URL=https://www.theprojectsolution.in` for the frontend build.
3. Follow `DATABASE_OPERATIONS.md`, then run `node scripts/qa-gate-live.mjs https://www.theprojectsolution.in`.

---

# Addendum B: hydration fix, imagery, navigation, access form (third brief)

## B1. Hydration mismatch — root cause and fix

- **Cause.** The header rendered `NAV.filter((n) => n.href !== "/finder")`, deriving the item list at render time. A browser that still held the JavaScript bundle from before that filter was added rendered the unfiltered list ("Customize My Project" second) against the server's filtered list ("Technologies" second): the reported `Header.tsx:152` mismatch.
- **Fix.** One navigation module, `src/lib/navigation.ts`, holds the exact items (`PRIMARY_NAV`, `NAV_MENUS`, `MOBILE_NAV`) as module constants built only from other constants. Components render them as-is; nothing is filtered or reordered at render time, and nothing depends on `window`, storage, time or randomness. The only varying input is `usePathname()`, which is identical on server and client. Scroll state, hover and the saved count change only after hydration. The old `NAV` in `site.ts` was removed. No `suppressHydrationWarning`, no SSR opt-out.
- **Checked.** After deleting `.next` and restarting: `scripts/qa-hydration.mjs` compares the raw server HTML navigation with the hydrated DOM on 21 routes, fails on any hydration warning and reloads each page. PASS in development and in the production build. The dev console crawl (`scripts/qa-console.mjs`, 38 routes plus interactions) shows no hydration or React warnings.

## B2. Navigation redesign

Floating liquid-glass bar: brand, Explore Projects (menu), Customize My Project (highlighted), Technologies, Services (menu, includes the learning hub, viva preparation, checklist and FAQ), About, Contact, then Search, Saved and WhatsApp. Menus open on hover intent, click or keyboard (ArrowDown/ArrowUp into the panel, arrows/Home/End inside, Escape returns focus to the trigger), close on outside click, Escape or Tab-out, and share one panel that morphs between them. An active marker glides to the current section; the bar firms up on scroll without moving. Mobile: full-height drawer with search, accordion menus, Customize, WhatsApp and Call, focus trap and Escape. Reduced motion is respected throughout.

## B3. Imagery

- **College-lab photos retired.** They were used on How it works steps 1 and 5, the Contact hero, the Services first card and unused per-track pools. All references were removed and the four files moved to `assets-archive/retired-images/` (outside `public/`, not deployed). `/images/graded/college-lab.webp` now returns 404 (tested).
- **Two new sections** on the home page, each with an original illustrated scene drawn in SVG in the brand palette (no stock photo, no imitation screenshot, labelled "Illustration"):
  - *Pick or request a topic*: laptop with an abstract discovery layout, tablet with customisation controls, floating domain glyphs. Animation: cards assemble, the IoT card is selected and lifts toward the tablet, sliders settle.
  - *Viva Preparation & Guide Revisions*: lamp-lit desk with presentation slides, a project report with a guide's red-pen annotations, an annotated flowchart and a checklist. Animation: slides advance, annotations draw in, checklist ticks.
  Different reveal per section (sideways wipe vs rising wipe), gentle parallax, static under reduced motion.
- **Contact** now shows the licensed electronics-workbench photo; **Services** shows the discovery scene.
- **Project images** were already per-project illustrations (motif from the subject, colour from the domain, composition from the slug): Women Safety → SOS phone with location pin; Fruit Disease Detection → fruit with detection boxes; Stock Price Prediction → candlestick forecast; Voice Assistant → waveform; IoT → boards and sensors; Android → phone screens.
- **Inventory:** `docs/IMAGE_INVENTORY.md`, generated by `scripts/image-inventory.mjs` (path, real dimensions, size, where used, licence, decision). Five licensed photos are not used on any page; they are kept for `/credits` and listed as removal candidates.

## B4. Mandatory project-interest form

Already server-enforced (Addendum A). Changes in this round:
- The selected project is shown as a card taken from the catalogue record (illustration, domain, title). It is never typed.
- A progress bar counts the four required items. A spinner shows "Saving securely…". A **confirmation screen** with the reference number appears only after the server stored the enquiry; the details load only from the server afterwards.
- The name rule now matches the server exactly (`src/lib/lead-rules.ts` mirrors `LeadValidation.NAME`). Before, the browser accepted names with digits that the server then rejected.
- Every submission now records its consent (`submission_json.consent`: given, time, wording version `contact-about-this-enquiry/v1`), not only the first one.
- Dialog entrance and confirmation animations; long titles wrap inside the dialog at 360 px.

## B5. Layout

`scripts/qa-layout.mjs` checks 26 routes (including the two longest catalogue titles) at 360, 375, 390, 430, 768, 1024, 1366, 1440 and 1920 px for sideways scrolling, clipped text, overlapping text and overflowing button labels, after scrolling each page so animated content is present, and saves screenshots at 360, 768 and 1440.
Found and fixed: the home "Tracks" list collapsed each domain name to one character per line at 640 px and wider (grid items pinned to row 1 were auto-placed into the wrong columns). The cookie-policy table now stacks into labelled rows on phones instead of scrolling sideways.

## B6. Tests actually run in this round

| Check | Result |
|---|---|
| Hydration and navigation (`qa-hydration.mjs`), dev and production | 21 routes PASS, interactions PASS |
| Project access, real Next + API + MySQL 8 (`qa-project-access.mjs`): Women Safety, IoT, Android, Fruit Disease CNN, Stock LSTM, Voice Assistant | 100/100, run against dev and against the production build |
| Live gate check (`qa-gate-live.mjs`), production build | 9/9 |
| Layout audit, 26 routes × 9 widths | PASS |
| Playwright e2e + axe (API offline) | 72/72 |
| Backend JUnit on fresh MySQL 8 | 28/28 |
| Dev console crawl | no errors; only expected 401/403/404 and one third-party deprecation warning (THREE.Clock inside the 3D library; fixing it means a dependency upgrade, not done automatically) |
| Production build | clean, no warnings |

The project-access test covers each of the brief's 14 steps per project: opening from the domain listing, the form appearing, empty submission blocked, an invalid mobile rejected by the server, a simulated save failure not unlocking, saving, the MySQL row (project, lead, normalised mobile, consent), refresh, direct URL, a separate browser session and a forged cookie (both 403), the next project in the same session reusing the lead with a new interest record, and a project never selected staying locked.

## B7. Remaining

1. The real `TheProjectSolution` database still has not been touched; all of the above ran on a throwaway MySQL 8 server. Follow `docs/DATABASE_OPERATIONS.md`.
2. The locked-details request returns HTTP 403 by design, which browsers log in the console as a failed resource.
3. Five licensed photos are unused (see the inventory). They could illustrate the matching technology pages.

# Addendum C: catalogue-level gate, admin visibility, lab gallery (fourth brief)

## C1. What changed for visitors
- Every project list is locked until the visitor submits one short form: domain pages (`/projects?track=…`), all projects, ideas, home featured and IoT sections, technology pages, related projects, search, Saved and Compare.
- Before the form a list shows its real count, real domain colours and illustrations, and blurred placeholder names. The placeholders are generated filler, not titles. On a domain page the form opens on arrival with that domain preselected.
- One stored submission unlocks every domain and every project's full details. That submission can be the catalogue form, a project-page form or a Customize My Project request.
- Nothing unlocks, and no success is shown, unless the server confirms the save.
- Each project page keeps a public teaser for search engines and visitors arriving from search: the title and a one-sentence summary. Details stay locked.
- The Customize wizard counts and describes matches while locked, and names them after the request is saved.

## C2. How it is enforced (server side)
- `GET /catalogue/projects` without a lead session returns a locked shape: domain, kind, themes, stack and illustration. It has no slug, title or abstract, and is sent with `Cache-Control: no-store, private` and `Vary: Cookie`.
- The same applies to `POST /catalogue/recommend` and to the legacy `GET /projects` and `/projects/{slug}/related` (403 without a session).
- `GET /catalogue/projects/{slug}` stays public (title plus a one-line summary). `GET /catalogue/sitemap` returns slugs only.
- `POST /leads/catalogue` (CSRF, rate limit 20/h, honeypot, timing check, consent recorded) stores a `CATALOGUE` interest with the domain and source page, then issues the HttpOnly session.
- Details need any live session. Every view is counted in `project_views`.
- Server-rendered pages never contain project names. `public/catalogue-titles.json` was removed, the header search index ships no titles, and `llms.txt` lists domains and counts only.
- Trade-off: the sitemap still lists detailed project URLs, so the public teaser pages can be indexed.

## C3. Database (V4, additive)
- `project_interests.kind` now allows `CATALOGUE`. The check constraint was dropped and re-created with the extra value.
- New table `project_views`: one row per lead and project, with a view count and first and last view times. It is deleted with the lead.
- Verified on the existing scratch database `tps_flow`: V4 applied, and the earlier 4 leads and 14 enquiries were intact.

## C4. Admin
`/admin/leads` now shows:
- catalogue unlocks (total and last 7 days), project enquiries, leads who opened projects, and project detail views
- "Most opened projects", "Unlocks by domain" and the existing charts
- a type filter for catalogue unlocks
- per lead: how they came in (unlock, enquiry or custom request), their domains and how many projects they opened
- in the lead panel: the list of projects opened, with counts and dates, and the page each unlock came from

## C5. Lab gallery
"Inside a student lab" is now an organised bento grid, replacing the 300vh scroll-jacked strip:
- each real photo has a domain badge showing its real count and opens that domain's (locked) list
- tiles have a secondary learning link
- there is a credits note

## C6. Tests actually run in this round

| Check | Result |
|---|---|
| Backend tests, fresh MySQL (`ps_it8`), including new catalogue-unlock, locked-shape and admin assertions | 29/29 |
| `scripts/qa-catalogue-gate.mjs`, real stack (`tps_flow`) | 33/33 |
| `scripts/qa-project-access.mjs`, real stack, rewritten for the catalogue rule | 62/62 |
| `scripts/qa-hydration.mjs`, production | PASS, 21 routes |
| `scripts/qa-layout.mjs`, 26 routes × 9 widths | PASS |
| Playwright (API offline; unlocked visitor simulated by mocking `/leads/me` and the list) | 75/75 |
| `next build` | clean |

After those runs, the locked card was made sticky on phones and zero counts were hidden in the home domain list. Playwright (75/75) and the layout audit on the six affected routes × 9 widths (PASS) were re-run after these edits.
