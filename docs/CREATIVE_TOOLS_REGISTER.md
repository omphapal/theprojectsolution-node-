# Creative tools register

Research snapshot: 2026-12-01. Package versions are the declared versions in the current `package.json`; status is based on this repository, not a global developer installation.

| Category | Resource | Current project status | License/compatibility notes | Decision |
|---|---|---|---|---|
| Design skill | Anthropic Frontend Design | Reviewed, not installed | Per-skill Apache-2.0 file; no code dependency | Use its craft principles with the TPS identity; defer installation |
| UI audit skill | Vercel Web Design Guidelines | Reviewed, not installed | Skill says its guideline snapshot is pinned; repository license not confirmed from inspected source | Suitable for a later focused audit; review exact license before install |
| UI/UX skill | UI UX Pro Max | Reviewed, not installed | MIT root; bundled `ui-styling` license metadata conflict noted in upstream issue | Defer until the bundled license conflict is resolved |
| Motion components | Motion Primitives | Not installed | MIT; repo describes itself as beta; sample app manifest inspected with Next 15/React 18/Motion 11 vs this app's Next 16/React 19/Motion 14 | Borrow ideas only after per-component review; do not install a package or copy broad sections |
| Accessible UI base | shadcn/ui | Not installed | MIT, source components are copied/adapted locally; official Next installation is available | Keep TPS components; take a single primitive only when a real component gap appears |
| Animated UI examples | Magic UI | Not installed | MIT; effects rely on the existing Motion/Tailwind family | Pattern reference only; current app already has custom motion pieces |
| Animated UI examples | React Bits | Not installed | `MIT + Commons Clause`; use is allowed in products but redistribution/sale of components/tools is restricted | Skip to avoid additional component-level restrictions |
| Animated UI examples | Aceternity UI | Not installed | Exact component/template terms were not verified; some content is all-access | Do not copy assets or components until the exact license is established |
| Motion | Motion for React | `motion` `^14.14.0`; used in header, search, drawer, and domain tabs | Next/React compatibility is already proven by current typecheck/build; reduced-motion behavior still needs browser review | Keep for discrete React interaction transitions |
| Timelines | GSAP + `@gsap/react` | `gsap` `^3.15.1`, `@gsap/react` `^2.1.2`; used by `ProcessTimeline` | Current Standard License permits ordinary web UI use, with a restriction on competing no-code animation-builder products | Keep only for the scroll-scrubbed process line |
| Smooth scrolling | Lenis | `lenis` `^1.3.29`; used in public provider | Disabled for admin and reduced-motion users | Keep only if browser input/anchor testing stays reliable |
| 3D | React Three Fiber + Drei | `@react-three/fiber` `^9.8.2`, `@react-three/drei` `^10.7.9`, `three` `^0.187.0` | R3F v9 pairs with React 19; v10 docs identify v10 as alpha | Keep current model/robot demonstrations with static fallbacks; avoid postprocessing without a specific need |
| 3D effects | React Postprocessing | Not installed | Additional rendering/visual complexity | Reject for now; no effect is necessary to communicate current project records |
| Vector animation | dotLottie Web | Not installed | MIT; adds a WebAssembly player and needs a suitable authored asset | Defer until TPS has a small process illustration that benefits from Lottie |
| Component workshop | Storybook | Not installed | MIT, active project | Defer until several components need isolated state/visual review |
| Browser automation | Playwright | Added as a dev-only runner; `npm run test:e2e` builds the app and checks it through `next start` | Apache-2.0; this machine has Google Chrome available, so local checks run without Playwright's blocked CDN browser download | Use for viewport/interaction regressions; CI should install its pinned browser with Playwright |
| Icons | Lucide React | `lucide-react` `^1.85.0`; used throughout | Existing tree-shakable icon use | Keep; no emoji substitutes |
| Framework | Next.js | `next` `^16.4.6`; App Router | Current official docs identify v16.4.6; project production build passed previously | Keep current architecture |
| Styling | Tailwind CSS | `tailwindcss` `^4.3.5`; CSS `@theme` is the design token source | Official Tailwind v4 theme variables support color/font/spacing utility generation | Keep; no parallel runtime token package |
| SVG background design | Haikei | Reviewed as a tool; no exported assets | Generates SVG/PNG; tool terms were not established from the inspected page | No dependency. Add a background only if it supports a real section and output terms are confirmed |
| Palette preview | Realtime Colors | Reviewed as a web tool | Non-runtime tool; no exported palette was used in this pass | Optional for visual design review, not a source of runtime truth |
| Design tokens | Figma Variables | No connected Figma file | Current CSS/Tailwind tokens serve as the implementation source | No Figma work is claimed; docs provide a handoff until a design workspace is connected |

## Selected architecture

- CSS owns local feedback and section presentation.
- Motion owns state-driven React transitions.
- GSAP owns one scoped scroll-linked timeline.
- Lenis owns public smooth scrolling, subject to reduced-motion and browser verification.
- R3F owns the small number of meaningful interactive 3D demonstrations.
- No new creative runtime dependency was added in this audit. Playwright is a dev-only dependency because the user specifically requested real browser checks. Reassess creative runtime packages only when a concrete interface requirement cannot be met by the existing stack.

## Official references

- [Next.js Image](https://nextjs.org/docs/app/api-reference/components/image)
- [Tailwind theme variables](https://tailwindcss.com/docs/theme)
- [React Three Fiber introduction and version pairing](https://r3f.docs.pmnd.rs/getting-started/introduction)
- [GSAP Standard License](https://gsap.com/community/standard-license/)
- [Motion Primitives repository](https://github.com/ibelick/motion-primitives)
- [Motion Primitives license](https://github.com/ibelick/motion-primitives/blob/main/LICENCE.md)
