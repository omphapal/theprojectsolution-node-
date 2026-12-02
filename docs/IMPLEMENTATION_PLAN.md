# Implementation plan and status

| Workstream | Delivered in frontend workspace | Remaining dependency / verification |
|---|---|---|
| Brand and visual direction | Supplied logo use, image-led hero, photo credit ledger, responsive navigation and restrained transitions | Browser screenshots at 320–1920 px and visual refinements |
| Discovery and information architecture | Branch/technology mega menu, dynamic technology routes, branch/domain cards, responsive catalogue filters, resource centre and richer engineering workspace hero | Backend search-field support plus browser review |
| PDF topic migration | Source PDFs, repeatable extractor, occurrence inventory, category mapping and duplicate report | Admin write/publish workflow requires matching Spring endpoints |
| Topic discovery | `/project-topics` search, category/source filters, pagination, source citations and project-brief prefill | Browser interaction review and optional analytics events after backend is verified |
| Public forms and catalogue | Existing typed API flows preserved | Successful submission requires reachable Spring service |
| Admin and visitor analytics | Existing protected route structure remains | Full content controls, role enforcement and actual visitor records must be verified/implemented in backend |
| Analytics 500 | Failure boundary and diagnostic path documented | Requires backend logs, API and MySQL access |
| Hydration and HMR | No suppression workaround introduced; Turbopack root remains constrained | Clean-browser hydration and WS handshake observation |
| Three.js | Removed shadow alias replaced | Fiber's internal Clock warning remains until a compatible upstream release |
| Quality | Typecheck/build and deterministic PDF count checks are planned for final validation | Browser, accessibility, Lighthouse and end-to-end checks require local server/browser access |

Do not mark backend-dependent work complete based on frontend-only changes.
