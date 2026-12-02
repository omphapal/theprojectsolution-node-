# TPS spacing system

Reviewed 2026-12-01. Layout uses Tailwind CSS 4's default spacing utilities plus a small number of shared layout values.

## Base rhythm and layout values

| Role | Value | Source/use |
|---|---:|---|
| Utility spacing base | `0.25rem` (4px at a 16px root) | Tailwind spacing scale; prefer utilities such as `gap-4`, `p-6`, and `py-12` |
| Page maximum | `1280px` | `.container-x` |
| Page gutter | `clamp(1rem, 4vw, 2.5rem)` | `.container-x` inline padding |
| Header | `72px` | `--header-h` |
| Main button and input minimum height | `48px` | `.btn`, `.field` |
| Chip minimum height | `40px` | `.chip`; increase for especially frequent touch controls |

## Rules

- Use the Tailwind spacing scale for component and section gaps. Keep related groups on a consistent 4px rhythm; use optical adjustments only when alignment or legibility benefits.
- Use `.container-x` for shared page edges and the existing `max-w-*` utilities for readable text width.
- Keep touch controls at least 44px high where possible; the shared `.btn` and `.field` exceed this baseline.
- Use responsive spacing utilities at existing layout breakpoints. Avoid fixed viewport heights for content sections.
- Treat one-off absolute offsets as diagram geometry, not as a substitute for layout spacing.
- Revisit spacing after adding a new content type; do not patch each page with a new unrelated scale.

Tailwind 4 derives spacing utilities from its theme variables and the standard scale: https://tailwindcss.com/docs/theme
