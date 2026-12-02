# Repair audit

## Findings

- The app is Next.js 16 / React 19 with a Spring Boot API client and existing projects, services, admin and 3D routes.
- The shared `Photo` component deliberately showed a blueprint placeholder when there was no local image or API image. No general engineering images were present under `public/images`.
- The homepage already had a technology marquee, scroll-reveal component, Motion domain tabs, a GSAP process timeline and a React Three Fiber robotic arm. The home hero showed the 3D scene instead of photography, while smaller screens intentionally fell back to a technical SVG.
- The header switched to desktop navigation at `lg`, leaving little space at tablet widths.
- The floating assistant occupied the lower-right corner; no site-wide WhatsApp action existed.
- Page-view tracking posts to `/analytics/events` after analytics consent. The configured API base is `http://localhost:8080/api` unless `API_BASE_URL` is set.
- The Spring API was not listening on port 8080 in this environment, and no backend repository is present in the supplied workspace. The reported HTTP 500 cannot be traced to a Spring controller, service, repository or database exception here.
- The installed React Three Fiber 9 distribution still creates `THREE.Clock` internally. Its stable 9.x API is the source of that remaining console warning; the v10 line is prerelease and would be a breaking renderer change. The app now requests the supported percentage/PCF shadow mode rather than Fiber's deprecated soft-shadow alias.

## Repairs in this pass

The homepage hero now leads with photography and the engineering-innovation message. Service, domain and category panels use curated Unsplash photographs. Project records use their own API thumbnail when supplied, or a clearly labelled illustrative category photograph. Header breakpoints and floating actions have been adjusted for mobile.

## Not verifiable here

Analytics persistence, Spring exception details, admin visitor records, form delivery and the final production bundle require a reachable Spring Boot service and its runtime configuration. Do not treat the HTTP 500 as resolved until backend logs and the database write path have been checked.
