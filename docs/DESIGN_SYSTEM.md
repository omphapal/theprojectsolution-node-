# Design system

## Brand foundation

- **Direction:** engineering editorial, clear hierarchy, concrete imagery and restrained motion.
- **Palette:** sampled Project Solution purple and deep purple-charcoal, with white and soft neutral surfaces plus restrained contextual accents. Approved values and contrast notes are in `COLOR_SYSTEM.md`; runtime tokens are in `src/app/globals.css`.
- **Brand logo:** `/brand/project-solution-logo.jpeg` is the supplied full logo for navigation and footer. `/brand/project-solution-mark.png` is its accurately cropped monogram derivative for compact icon contexts; intentional white logo surfaces preserve visibility on dark backgrounds.
- **Typography:** the existing global display/body/font-mono choices; use the hierarchy in `TYPOGRAPHY_SYSTEM.md` and provided heading, eyebrow and body utilities before introducing page-specific font rules.
- **Layout:** `.container-x` defines shared page edges; spacing follows the scale in `SPACING_SYSTEM.md` with optical adjustments where needed.

## Experience structure

- Project discovery groups published records by live branch, domain and technology taxonomy.
- The PDF topic bank remains a distinct source-backed idea list; it never masquerades as completed project records.
- The resource centre links only to resources and content already present in TPS.
- Public project detail pages render only fields supplied by their actual project record and omit empty sections.
- Enquiries remain the path for confirming project scope; public pricing and cost calculators are excluded.

## Interaction and accessibility

- Buttons use `.btn` variants and should keep a visible focus treatment and minimum touch size.
- Forms use `.field`, `.label` and explicit error/status text.
- Motion roles and timings are centralized in `MOTION_TOKENS.md`, `src/lib/motion-tokens.ts` and the CSS custom properties. Honor `prefers-reduced-motion`; reserve continuous movement for meaningful demonstrations.
- Use semantic landmarks, headings, descriptive links and image alt text. API project thumbnails take precedence; category photos are illustrative and credited in `IMAGE_CREDITS.md`.

## Figma handoff

No Figma connection was available. The palette, page spacing, typography, component states and breakpoints in this document and `COMPONENT_SPECIFICATION.md` are implementation-derived handoff guidance, not a claimed Figma file or prototype. Additional rationale is in `REFERENCE_ANALYSIS.md` and usage rules in `BRAND_GUIDELINES.md` and `MOTION_GUIDELINES.md`.
