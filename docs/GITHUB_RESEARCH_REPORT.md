# GitHub research report

Reviewed 2026-12-01. Research focused on the current Next.js 16 / React 19 / Tailwind CSS 4 application and the concrete gaps found in its source. Candidate version numbers below are snapshots, not permanent compatibility promises.

## Existing project fit

The current application already has Motion for React, GSAP/ScrollTrigger, Lenis, Lucide, React Three Fiber, Drei, and Three.js in `package.json`. Its source uses Motion for navigation/search/domain tabs, GSAP for the process timeline, Lenis for public-page smooth scrolling, and R3F for model and robot demonstrations. CSS plus IntersectionObserver handles section reveals. A second component/motion framework would duplicate existing responsibilities.

## Candidates reviewed

| Repository/tool | Maintenance and compatibility snapshot | License and risk | Decision |
|---|---|---|---|
| [Motion Primitives](https://github.com/ibelick/motion-primitives) | Active source examples; the project explicitly says beta. Its inspected package manifest uses Next 15, React 18 and Motion 11, while TPS declares Next 16, React 19 and Motion 14. It presents components as copyable source. | MIT. Beta changes and version drift make unreviewed copying risky. | Not adopted. Use as an example reference only; adapt one interaction at a time if a concrete gap appears. |
| [shadcn/ui](https://github.com/shadcn-ui/ui) | Maintained source-component approach with official Next.js App Router instructions; current components can be copied and then owned by this codebase. | MIT. Copied code still needs local keyboard, contrast, and dependency review. | Not retrofitted: TPS already has its own buttons, drawer, tabs, forms, tables, and menu. Select a primitive only to solve a documented gap. |
| [Magic UI](https://github.com/magicuidesign/magicui) | Active collection of copy/paste marketing components using React, Tailwind and Motion patterns. | MIT. Effects may carry extra code or visual weight. | Pattern reference only. No matching missing interaction justified adding its source today. |
| [React Bits](https://github.com/DavidHDev/react-bits) | Active React/Next component catalog, including canvas/visual effects. | Current `LICENSE.md` is MIT + Commons Clause; it allows use in products but restricts selling or redistributing the components/tools themselves. | Not adopted to avoid extra component-level restrictions and another animation vocabulary. |
| [Aceternity UI](https://ui.aceternity.com/) | Large React/Tailwind/Motion catalog with both free and all-access sections. | Exact component/template license was not verified from the pages inspected. | No copying until exact terms for a selected component and its assets are established. |
| [GSAP](https://github.com/greensock/GSAP) | Established timeline/ScrollTrigger system already used in one component. | The current Standard “No Charge” license permits ordinary website/web-app use but restricts visual no-code animation-builder products competing with Webflow. | Keep its scope to the scroll-driven process line; don't recreate every CSS or Motion interaction in GSAP. |
| [React Three Fiber](https://github.com/pmndrs/react-three-fiber) + [Drei](https://github.com/pmndrs/drei) | Official docs say R3F v9 pairs with React 19; current v10 documentation is alpha. TPS uses v9 and has static/low-power fallbacks. | R3F repository lists MIT. 3D adds runtime/GPU cost; test fallback and canvas failure paths. | Keep existing model/robot features. Do not add postprocessing or WebGPU paths without a real product need. |
| [React Postprocessing](https://github.com/pmndrs/react-postprocessing) | Not currently installed; no targeted effect requirement found. | Adds another rendering layer and performance dimensions. | Rejected for the current design. |
| [dotLottie Web](https://github.com/LottieFiles/dotlottie-web) | Active WebAssembly Lottie player with recent releases; supports multiple render backends. | MIT player license; animation-file licensing is separate and must be checked per asset. | Defer: current site has no suitable authored animation asset that merits a player runtime. |
| [Storybook](https://github.com/storybookjs/storybook) | Active isolated component workshop with React/Next options. | MIT; adds configuration and a second preview workflow. | Defer until TPS components are owned as a shared library or component states are being worked on in parallel. |
| [Playwright](https://github.com/microsoft/playwright) | Active cross-browser automation for Chromium, Firefox and WebKit. | Apache-2.0; browser binaries and CI runtime add storage/build cost. | Added `@playwright/test` as a dev dependency and created desktop/mobile smoke checks. The Playwright Chromium CDN was unreachable, so this machine's installed Chrome is used for the local run; CI should install Playwright's pinned browser. |
| [Lucide](https://github.com/lucide-icons/lucide) | Existing React icon package is used across public and admin navigation/components. | Existing icon dependencies should remain tree-shaken and icon use consistent. | Keep the installed icon vocabulary; no emoji or second icon set. |

## Skills reviewed

- [Anthropic Frontend Design](https://github.com/anthropics/skills/tree/main/skills/frontend-design): per-skill Apache-2.0; reviewed for brand-specific typography, subject-matter-led layout, and avoiding generic metrics. Not installed.
- [Vercel Web Design Guidelines](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines): reviewed `SKILL.md`; it instructs the agent to read its bundled, pinned guideline snapshot before an audit. Repository license was not confirmed from the inspected source path. Not installed.
- [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill): root declares MIT, but an upstream discussion reports conflicting license metadata in a bundled subskill. Not installed while that conflict remains.

No installation scripts, project templates, or third-party runtime packages were executed during research.

## Other creative tools reviewed

- [Haikei](https://haikei.app/) creates exportable SVG/PNG patterns. No asset was generated because the site already uses sourced engineering photography and the inspected page did not establish export terms; avoid adding decorative waves without a section-level reason.
- [Realtime Colors](https://www.realtimecolors.com/) previews palettes on sample compositions. It is not a runtime dependency. The existing TPS palette was retained and checked as actual token pairs; no external palette export is claimed.
- Figma Variables would be suitable if a connected TPS design file exists. No Figma connection is available, so CSS/Tailwind variables remain the implemented source of truth.
- Official [Tailwind theme docs](https://tailwindcss.com/docs/theme) support using `@theme` for the color/type/spacing tokens already present in this app.
- Official [Next.js image docs](https://nextjs.org/docs/app/api-reference/components/image) support the local responsive image implementation already used in the project.

## Chosen direction

Use one engine per job: CSS for simple feedback and presentation, Motion for discrete React state transitions, GSAP only for the process scroll timeline, Lenis only for public smooth scrolling, and R3F for meaningful 3D. The strongest visual innovation already has product fit: the photo-led engineering hero, source-backed topic catalogue, real taxonomy browser, and project-process timeline. Additional AI, constellation, compare, shader, or 3D features should wait for verified backend fields or actual model assets rather than inventing data.
