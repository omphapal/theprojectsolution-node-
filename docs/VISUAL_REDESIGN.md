# Visual redesign — "Liquid Glass Lab" (2 December 2026)

Checkpoint before this work: git tag `pre-glass-redesign`.

## 1. Visual audit: why the previous version looked boring

| Problem | Evidence in the previous build |
|---|---|
| Muted palette | Warm beige canvas (`#f6f1e9`) with plum as the only strong hue; accents used only for small labels |
| No photography | Every project shown as a flat SVG illustration; no people, boards or labs anywhere |
| Flat depth | Solid white cards with one shared shadow; no layering, transparency or light |
| Quiet hero | Three tilted cards on beige; no atmosphere, no 3D, no scroll response |
| Repetitive grids | Most sections were rows of identical white cards |
| Weak WhatsApp presence | One floating button and the project page; none on cards, header, services or Finder results; message wording generic |
| Little motion | One entrance animation by design; no parallax or storytelling |
| Same-looking pages | Inner pages shared one plain header style |

The live PHP site has the same issues plus truncated project pages and broken thumbnails (see `WEBSITE_AUDIT.md`).

## 2. Direction

**A creative student technology lab after dark.** Dark aurora-lit stages alternate with bright lavender sections. Frosted glass floats over real photos of student hardware. Uppercase display type carries one gradient phrase per section. WhatsApp is reachable from every surface.

## 3. What changed

| Area | Before | After |
|---|---|---|
| Palette | Beige + plum | Plum/violet/electric blue/cyan/coral/saffron with role-specific gradients (see `DESIGN_SYSTEM.md`) |
| Header | Solid bar | Floating glass pill, gradient wordmark, WhatsApp + Finder CTAs, gradient scroll-progress line |
| Hero | Cards on beige | Full-bleed aurora stage; "BIG IDEAS START WITH A PROJECT." word reveal; photo constellation in glass frames; live catalogue preview; floating tech badges; pointer + scroll parallax; WebGL liquid-glass objects (desktop) |
| Imagery | SVG illustrations | 17 licensed photos (Indian college labs, Arduino, ESP32, NodeMCU, Raspberry Pi, robotic hand, line-follower, drone prototype…) |
| Project cards | One white template | Four compositions: feature (full-bleed photo + glass panel + animated gradient ring), split, default (photo header + glass chips), compact; spotlight, image zoom, track gradient accents; WhatsApp on every card |
| Homepage | Calm sections | Glass discovery band → photo bento → gradient track tiles (3D tilt) → pinned horizontal "student lab" gallery → technology mesh → sunrise Finder teaser → sticky journey with progress line → pastel learning bento → glass idea marquee |
| Project page | Light header | Cinematic hero: parallax photo + track gradient + glass stack/features panel; WhatsApp as the primary action |
| Contact | Form-first | Dark stage with three WhatsApp chat types, a glass photo frame and a glass enquiry form |
| Footer | Dark plain | Aurora stage with a glass WhatsApp panel (three contexts) |
| Mobile | Floating button | Sticky glass contact bar (WhatsApp · Find · Call); compare tray sits above it |

## 4. WhatsApp system

`src/lib/whatsapp.ts` (messages and URL) + `src/components/whatsapp/WhatsApp.tsx` (`WhatsAppProvider`, `WhatsAppCTA`).
- **Number:** admin site setting → `NEXT_PUBLIC_WHATSAPP_NUMBER` → `917030464000`, verified on the live site (2026-12-02).
- **Contexts:** general, project (title), customise (optional title), support, service, finder (matched titles), technology, topic. The wording matches the brief.
- **Links:** always `https://wa.me/<number>?text=<encodeURIComponent(message)>` in a real anchor with `target="_blank" rel="noopener noreferrer"`. Visible text plus a screen-reader suffix ("…about X (opens WhatsApp)"); icon-only buttons use `aria-label`.
- **Placements:** header · hero · floating button (contextual on project pages) · every project card · project page (ask + customise, two places) · contact (three types) · services (every card + detail) · Finder results · footer (three types) · mobile bar · journey section · Idea Lab · FAQ · enquiry-failure fallback.
- **Verified by e2e tests:** every link on the homepage is a direct chat with a message; every card names its own project; each context message is checked.

## 5. Library research and decisions

| Candidate | Finding | Decision |
|---|---|---|
| GLINCKER/glinui | MIT, 43★, Radix + Tailwind 3.4, SVG `feDisplacementMap` in Chromium only | Not adopted (Tailwind 3 target, young project); technique studied |
| tweeedlex/react-magic-ui | MIT, 34★, Chromium-only rim refraction | Not adopted |
| dinakars777/react-glass-ui | MIT, 2★, three components | Not adopted (immature) |
| royroki/react-glass-rim | MIT, 0★, masked conic-gradient rim | Technique reproduced in ~10 lines of CSS instead |
| nicohodt/claude-code-ui-ux-skill | MIT design-guidance CLI that writes into the project | Not installed |
| React Bits | MIT + Commons Clause | Not used (licence restriction for a commercial site) |
| GSAP / ScrollTrigger | Free incl. commercial (per README) | Not reinstalled; Motion covers parallax and pinning — one motion framework |
| Motion | Installed | Used for scroll-linked effects |
| Three.js + React Three Fiber + drei | Installed | Used for the hero glass objects with strict device gating |

Liquid-glass refraction via `backdrop-filter: url(#svg)` works in Chromium only and is described as experimental by its author. The cross-browser `blur()+saturate()` glass with gradient rims is what ships.

## 6. Performance and accessibility safeguards

Hero WebGL loads only on desktop (≥1024px, ≥4 cores, WebGL, no Save-Data, no reduced motion), after idle, and stops rendering offscreen. Mobile homepage JS stays at 143 KB. Glass blur is reduced on mobile and has solid fallbacks. All animation is transform/opacity/background-position. Pointer effects are off on touch devices. Reduced motion disables parallax, tilt, magnetism, aurora drift and word reveals. Text is never hidden waiting for scroll.
