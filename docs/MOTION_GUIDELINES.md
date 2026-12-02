# Motion guidelines

## Motion language

- Use brief entrance motion to establish page hierarchy; do not animate every section continuously.
- Use existing Motion for React for navigation/tab state and CSS for small presentation transitions. Reserve GSAP for the existing process timeline/scroll narrative. Avoid adding a second system to the same interaction.
- Keep image scaling subtle and hover-only; do not make essential content depend on hover.
- Keep movement transform/opacity-based to reduce layout shift.
- Respect `prefers-reduced-motion`; all important content stays visible without animation.
- Use the duration and easing roles in `MOTION_TOKENS.md` and `src/lib/motion-tokens.ts`; CSS equivalents are defined in `src/app/globals.css`.

## Current hero sequence

The engineering workspace photo fades/scales in, the headline rises into place, then the two illustrative project panels enter with a small stagger. On narrow screens the diagram panel and compact workflow strip are hidden; the main photo, title and CTAs remain.

## Interaction requirements

- Menus open on pointer or explicit button activation, and remain usable with keyboard focus.
- Provide a visible active/pressed/focus state without relying on movement alone.
- Avoid scroll-jacking, parallax on touch devices, uncontrolled loops and layout-shifting animation.
- Verify the reduced-motion stylesheet and all animated routes in a browser before release; this pass could not perform browser-based motion QA.
