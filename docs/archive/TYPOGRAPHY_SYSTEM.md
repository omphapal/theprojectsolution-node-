# TPS typography system

Reviewed 2026-12-01. Current font and type rules are in `src/app/globals.css`.

## Font roles

| Role | Runtime stack | Use |
|---|---|---|
| Sans | Inter, Segoe UI, system UI, Helvetica Neue, Arial, sans-serif | Body, headings, buttons, navigation |
| Mono | Platform monospace stack with SF Mono/JetBrains Mono fallbacks | Short technical identifiers, numbered steps, metadata |

Inter is currently a preferred system font name, not a self-hosted font asset. Where Inter is unavailable, the CSS falls back to the operating system's sans family. No remote font request is added by this design pass.

## Hierarchy

| Role | Current treatment | Guidance |
|---|---|---|
| Display | `.display`; `clamp(2.5rem, 6.2vw, 5.6rem)`, line-height `.98`, weight `600` | One clear page idea; keep the line length intentional |
| Section title | `.h2`; `clamp(1.9rem, 3.8vw, 3.25rem)`, line-height `1.04` | Major content section |
| Standard heading | `h1`–`h4` global `600` weight and `-.025em` tracking | Keep semantic heading order |
| Eyebrow | `.eyebrow`; `.72rem` monospace, `.14em` tracking | Short category labels, not filler |
| Body | `1rem` base with existing Tailwind sizing and line-height utilities | Readable paragraph width; do not use mono for long prose |
| Controls | Buttons `.95rem`; form inputs `1rem` | Keep inputs at least 16px on mobile to avoid browser zoom |

## Usage

- Use sentence case for headings and controls. Reserve uppercase for compact technical labels already styled with `.eyebrow`.
- Let real topic names, project records and technical guidance carry the visual interest; do not invent display labels or telemetry.
- Use responsive `clamp()` sizes only for the established display and section-title roles. Let utility classes handle local component scale.
- Keep paragraphs comfortably readable and avoid full-width long prose.
- Do not add a second type family without a specific brand or legibility reason.
- If a bundled Inter variable font is introduced later, record its source and license and compare the resulting weight and layout before adoption.
