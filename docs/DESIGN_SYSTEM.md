# Design system — "Student Lab Notebook"

Source of truth: `src/app/globals.css` (tokens in `@theme`, components in `@layer components`).

## Concept

A student's lab notebook crossed with a technology publication: a warm dotted-paper canvas (echoing the live site), spec-sheet project cards, monospace technical labels, one saffron highlighter stroke, and deep-plum "night" sections for technology content. Expressive editorial headlines; calm, readable body text.

## Colour

Extracted from the live site's final `:root` block and the official logo (see `docs/source-live/live-palette-excerpt.css`). Shades were refined for contrast; no unrelated hues were introduced.

| Role | Token | Value | Live source |
|---|---|---|---|
| Canvas | `paper` | `#f6f1e9` | `--bg #f5efe5` |
| Sunken canvas | `paper-2` | `#ede4d8` | — |
| Card surface | `card` | `#fffcf7` | `--surface #fffaf2` |
| Border / strong | `line` / `line-strong` | `#e3d7d6` / `#cdbacb` | `--border-strong #cdbacb` |
| Text | `ink` / `ink-2` / `muted` | `#241d2b` / `#463d49` / `#5e5662` | `--text`, `--text-secondary` |
| **Primary** | `plum` | `#702b70` | `--accent` |
| Primary hover | `plum-hover` | `#511b55` | `--accent-hover` |
| Logo purple | `plum-deep` | `#580070` | logo sample |
| Tints | `plum-soft` / `plum-line` | `#f4e5f2` / `#d8b6d2` | `--accent-soft/-border` |
| Dark surfaces | `night` / `night-2` | `#1d1023` / `#2b1832` | derived from plum |
| Accent: coral | `coral` / `coral-ink` / `coral-soft` | `#e66c4f` / `#a3402a` / `#fdebe4` | `--warm` |
| Accent: emerald | `emerald` / `emerald-soft` | `#087f66` / `#ddf1ea` | `--brand-emerald` |
| Accent: cobalt | `cobalt` / `cobalt-ink` / `cobalt-soft` | `#345fe9` / `#2346b8` / `#e6ecfd` | `--brand-cobalt` |
| Highlight: saffron | `saffron` / `saffron-soft` | `#e7b943` / `#fbf1d6` | `--brand-saffron` |

Legacy token names used by the admin (`ivory`, `navy`, `brand-purple`, `signal`, `slate-soft`…) are aliased to these values.

### Colour carries meaning

Project **tracks** have fixed colours (`TRACKS` in `src/lib/catalogue.ts`): Android = coral, Python = saffron-gold, Web = cobalt, AI/ML = plum, IoT = emerald, Blockchain = deep ink. The same colour appears on the card label, illustration, filter dot and menu. The page is never one big gradient.

### Contrast (WCAG relative luminance, computed)

| Pair | Ratio | Use |
|---|---:|---|
| ink on paper | 14.53 | body |
| ink-2 on paper | 9.23 | secondary text |
| muted on paper / paper-2 / card | 6.26 / 5.59 / 6.88 | captions, meta |
| plum on paper | 8.23 | links, labels |
| white on plum | 9.26 | primary button |
| coral-ink on coral-soft | 5.47 | tags |
| `#066552` on emerald-soft | 5.97 | IoT label |
| cobalt-ink on cobalt-soft | 6.74 | Web label |
| `#7a5608` on saffron-soft | 5.90 | Python label |
| saffron on night | 9.92 | dark-section accent |
| ink on saffron | 8.88 | saffron buttons |
| white on WhatsApp green `#15803d` | 5.02 | WhatsApp button |

**Do not use:** emerald `#087f66` as small text on paper (4.41) or white text on coral (3.17). Both are decoration-only.

## Typography

| Role | Family | Why |
|---|---|---|
| Display & headings | **Bricolage Grotesque** (variable, `wdth` + `opsz`) | Expressive, youthful and editorial without being a novelty face; width axis lets headlines tighten |
| Body & UI | **DM Sans** (variable, `opsz`) | The live site's body face — brand continuity; very legible at small sizes |
| Technical metadata | **JetBrains Mono** 400/500 | Stacks, step numbers, labels — reads as "lab notes" |

Evaluated and not chosen: Space Grotesk (overused in tech templates), Inter (neutral, no personality), Manrope/Outfit/Plus Jakarta (close to DM Sans; a second geometric sans adds nothing), Lora (the live heading serif — feels formal rather than student-energetic). All three fonts are self-hosted by `next/font` (no requests to Google from the browser).

| Class | Size | Use |
|---|---|---|
| `.t-display` | `clamp(2.6rem, 6.2vw, 5.5rem)`, lh .96, wdth 92 | Home hero only |
| `.t-h1` | `clamp(2.2rem, 5vw, 4rem)` | Page titles |
| `.t-h2` | `clamp(1.8rem, 3.6vw, 3rem)` | Section titles |
| `.t-h3` | `clamp(1.25rem, 1.8vw, 1.55rem)` | Card / block titles |
| `.t-lead` | `clamp(1.05rem, 1.4vw, 1.25rem)`, max 62ch | Intros |
| `.t-meta` | 0.74rem mono | Labels that carry information (counts, stacks, stages) |
| `.ink-mark` | saffron highlighter | One phrase on the home hero — nowhere else |

Inputs are ≥16px so iOS does not zoom.

## Components (CSS)

`.btn` + `.btn-primary | -ink | -ghost | -wa | -sm` (min 48px / 40px touch targets) · `.field`, `.label`, `.err` · `.chip` (filter toggles, `aria-pressed`) · `.tag` (mono technology tag) · `.sheet` (spec-sheet card) · `.lift` (hover elevation, hover-capable devices only) · `.night` (dark dotted section) · `.grid-paper` · `.link`.

## Components (React)

| Component | Purpose |
|---|---|
| `ProjectArt` | Original deterministic SVG illustration per track, varied by slug seed |
| `ProjectCard` | Spec-sheet card with track label, branch/build meta, tags, save/compare |
| `ProjectActions` | Save + compare toggles (persisted locally) |
| `HeroDeck` | Three real projects dealt as cards with pointer-driven CSS 3D tilt |
| `TrackExplorer` | WAI-ARIA tabs of projects by track |
| `ExploreProjects` | Search, suggestions, filters, sort, URL state, pagination |
| `CompareTray`, `CompareView` | Comparison flow |
| `ProjectFinder` | 6-step matcher with reasons |
| `SiteSearch` | Combobox dialog (`/`, Ctrl/⌘K) |
| `Checklist` | 12-stage tracker |

## Motion

Stack: **Motion** (`motion/react`) for menus, drawers, tab/step transitions; **CSS** for the hero entrance, the card "deal", hover lifts, marquee and a scroll-driven progress bar (CSS `animation-timeline: scroll()`, progressive enhancement). No GSAP, no Lenis.

Rules: one orchestrated moment (hero); everything else responds to user action. All animations are transform/opacity only. `prefers-reduced-motion` removes animation and the pointer tilt. Pointer tilt runs only on `pointer: fine` devices.

## Layout

Container 1280px, fluid gutters `clamp(1rem, 4vw, 2.5rem)`, sections `clamp(4rem, 9vw, 7.5rem)`. Grids that contain truncating text use `grid-cols-1` (`minmax(0,1fr)`) to avoid mobile overflow.
