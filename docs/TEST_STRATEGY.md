# Test strategy and current evidence

## Checks required for release

1. Run `npm run typecheck` and `npm run build`.
2. Run the PDF importer; assert 621 AI/ML-source occurrences, 52 numbered-source occurrences, 50 exact titles in the numbered PDF, all page references in range, and source numbers retained.
3. Open `/project-topics` directly, hard-refresh, search, filter by category and source, follow pagination, and confirm repeat citations.
4. Choose a topic and confirm its title and source citation appear on `/custom-project`; confirm the wizard does not invent project scope.
5. Check browser console/network at 320, 360, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 px; inspect keyboard and reduced-motion behavior.
6. With a reachable backend, verify consent-gated analytics, form delivery, protected admin data and server-side file validation. A compile cannot replace these checks.
7. Compare hydration in a clean browser profile; capture a successful HMR WebSocket handshake; inspect the Three.js scene visually.

## Evidence boundary

The PDF importer includes deterministic validation checks. The app typecheck and build will be recorded in `FINAL_IMPLEMENTATION_REPORT.md` only after their commands finish. No browser screenshots, accessibility scan, Lighthouse score, backend integration result or successful analytics write should be claimed unless actually captured.
