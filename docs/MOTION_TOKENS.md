# TPS motion tokens

Reviewed 2026-12-01. Runtime values are mirrored between `src/app/globals.css` and `src/lib/motion-tokens.ts` so CSS transitions, Motion, GSAP, and Lenis can use the same named roles.

## Timing roles

| Role | CSS | JavaScript seconds | Use |
|---|---:|---:|---|
| Fast | `150ms` | `0.15` | Small menu state and feedback |
| Standard | `220ms` | `0.22` | Tabs, controls, timeline markers |
| Slow | `420ms` | `0.42` | Staggered supporting panels |
| Reveal | `700ms` | `0.7` | One-time section entrance |
| Hero | `800ms` | `0.8` | Headline entrance |
| Hero visual | `1000ms` | `1.0` | Primary editorial photo entrance |
| Drawer | Motion only | `0.28` | Mobile navigation panel |
| Smooth scroll | Lenis only | `1.05` | Public-page wheel/anchor smoothing |

The hero supporting-panel offset is `500ms`. The marquee's 45-second loop is a single decorative/functional ticker, pauses on hover or focus, and is disabled for reduced-motion users.

## Easing

- Standard ease-out: `cubic-bezier(0.22, 1, 0.36, 1)` / `[0.22, 1, 0.36, 1]`.
- Enter ease: `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Scroll-linked GSAP drawing uses linear progress so the line follows scroll position.

## Engine boundaries

- CSS handles button/input feedback, hero entry, marquees, and the IntersectionObserver reveal.
- Motion handles navigation, drawer, search-panel, and domain-tab transitions.
- GSAP/ScrollTrigger handles the existing scroll-drawn process timeline only. `useGSAP` scopes cleanup to the component.
- Lenis is used for smooth public-page scrolling; it is disabled for admin routes and reduced-motion preferences.
- React Three Fiber is reserved for actual 3D demonstrations. The existing scene mode has static, mobile, low-power, save-data, WebGL, and reduced-motion fallbacks.
- Do not animate one element with multiple engines.

## Accessibility and performance

- Honor `prefers-reduced-motion`; content and controls remain visible without reveals or scrolling choreography.
- Keep animation to opacity/transform where possible. Avoid forced scroll, continuous decorative motion, and motion-only states.
- Browser smoke check completed in local Chrome: mobile drawer Escape/focus restoration, reduced-motion hero, and desktop/mobile scroll-reveal visibility passed. Tab keyboard QA and a broader accessibility audit are still outstanding.
- Timings are centralized, but browser-based animation QA is still required after any new animation.
