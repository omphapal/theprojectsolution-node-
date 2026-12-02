# Design audit

## Current system

The design direction is The Project Solution's cobalt/navy/orange identity with editorial engineering layouts, real subject photography, strong typography and restrained motion. It borrows broad storytelling patterns from Vexora without copying their brand or pages. The implementation is documented in `DESIGN_PLAN.md` and `DESIGN_SYSTEM.md`.

| Issue | Where and cause | Change | Verification still required |
|---|---|---|---|
| Hero lacked photographic impact | Public homepage led with a 3D scene and used a technical fallback on smaller screens | Reworked the hero around engineering photography and a clearer value statement | Desktop/mobile visual QA and image loading checks |
| Service cards had large empty panels | Six-column bento grid stretched each card to the tallest implicit grid row | Align grid items to the start of their tracks so each service card follows its content height | Desktop and mobile production screenshots now show compact cards |
| Several image slots showed placeholders | No suitable local photography was available for generic categories | Added curated, credited engineering photos; API thumbnails still take precedence for actual projects | Confirm remote image delivery and crop at each breakpoint |
| Tablet header became crowded | Desktop navigation began too early | Moved the full navigation breakpoint to wide screens and retained a touch-friendly drawer | Keyboard and viewport checks at 768–1280 px |
| Topic discovery had no source context | PDF-only titles were not in the site catalogue | Added a topic bank with category/search/source filters, citation lines and prefilled project brief links | Check mobile reading density and pagination in a browser |
| Motion needs a consistent restraint | Existing Motion, GSAP and CSS patterns coexist | Reuse existing libraries; preserve reduced-motion handling; avoid adding another animation dependency | Confirm reduced-motion behavior across representative routes |

No Figma workspace was connected. The implementation and written tokens are Figma-ready handoff material; no Figma edits or prototypes are claimed.

## Master redesign implementation · 2026-12-02

- Updated the homepage hero to a concise engineering-project message with a navy/cobalt/cyan/violet technical backdrop, existing credited robotics photography, two actions, and working project search.
- Reworked the primary navigation around Projects, Engineering Domains, Technologies, Services, Resources, About and Contact. The saved shortlist remains reachable from the project menu. Desktop navigation now gives the full row space at wide viewports; smaller screens retain the accessible drawer.
- Added an editorial lead-project showcase with two supporting project cards. It renders published records returned by the existing API and does not create sample projects. The API was unavailable in this environment, so the catalogue empty state was observed instead of populated cards.
- Improved domain image selection for software/IT, AI, Android, embedded/electronics and robotics. Added a clear project-guidance call to action above the existing full footer.
- Fixed service-card height stretching while retaining reveal wrappers. Made reveal content visible before client hydration, then progressively animate it after setup, so delayed JavaScript does not leave text hidden.
- Updated Playwright to use a dedicated production-test port (3101 by default). Port 3000 was already occupied by a dev server with a failed HMR handshake; reusing it had caused the earlier interaction checks to run against the wrong server.
- `npm run typecheck` passed. `npm run test:e2e` passed all five Chromium tests after this isolation: desktop homepage, mobile overflow and drawer/focus restoration, reduced motion, topic catalogue, and project catalogue desktop/mobile rendering.
- Fresh captures are in `artifacts/visual-review/`; the previous desktop/mobile/topic captures are retained under `artifacts/visual-review/before-master-redesign/`.

The live Spring Boot/MySQL service was not available to the frontend test server. Project cards, project details, authenticated admin workflows, submissions and stored catalogue search were therefore not exercised with real records. No Figma workspace was connected and no backend source was present in this app checkout.
