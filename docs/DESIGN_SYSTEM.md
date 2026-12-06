# Design system: "Editorial Lab"

The source of truth is `src/app/globals.css`:

- Tokens live in `@theme`.
- Base styles live in `@layer base`.
- Component classes live in `@layer components`, so Tailwind utilities always override them.

This replaces the earlier "Liquid Glass Lab" direction. That direction used multi-hue gradients, aurora light, uppercase display type and rainbow track colours. It read as a generic AI template and fought the logo.

## Concept

The look is a well-made engineering notebook: warm bone paper, aubergine ink, and one violet taken straight from the logo.

- Emphasis comes from **typography**, not colour. A single serif-italic phrase is allowed per heading.
- Dark "stages" are used sparingly:
  - the hero
  - the Finder teaser
  - the project page header
  - the contact header
  - the footer
- Glass appears only where something floats over imagery or a stage.

## Colour

The anchor is the logo, which samples at `#530470`. It is used as **violet `#5b1d86`**, nudged slightly lighter so it holds up at small sizes. A single warm accent, **ember `#e0854a`**, is used for live dots, ticks and serif emphasis on dark backgrounds. It is never used as a background fill.

| Role | Token | Value |
|---|---|---|
| Canvas / sunken / card | `paper` / `paper-2` / `card` | `#f5f2ed` / `#ece7df` / `#fffdfa` |
| Lines | `line` / `line-strong` | `#e4ddd2` / `#cdc3b6` |
| Text | `ink` / `ink-2` / `muted` | `#19131f` / `#403846` / `#645b69` |
| Brand | `violet` / `violet-deep` / `violet-ink` | `#5b1d86` / `#45065e` / `#4f1675` |
| Brand tints | `violet-soft` / `violet-line` / `violet-light` | `#efe8f3` / `#dbcbe5` / `#c4a6dd` |
| Accent | `ember` / `ember-ink` / `ember-soft` / `ember-light` | `#e0854a` / `#94461a` / `#f7e7d8` / `#f1b487` |
| Support | `moss` / `slate` (+ `-soft` / `-wash`) | `#3f6b52` / `#3d5578` |
| Stages | `night` / `night-2` / `night-3` | `#141017` / `#1d1722` / `#2a2231` |
| WhatsApp | `wa` / `wa-hover` | `#0e7a41` / `#0b6334` |

**Legacy aliases.** Older class names still compile and point at the new palette, so no component broke during the change:

| Legacy name | Now maps to |
|---|---|
| `plum`, `indigo`, `brand-purple` | `violet` |
| `coral`, `saffron`, `cyan`, `pink` | `ember` |
| `blue`, `cobalt` | `slate` |
| `navy` | `night` |

New code should use the new names.

**No decorative gradients.** The remaining gradient-like effects are deliberate:

- `.stage`: night with one soft violet light and one faint warm light.
- Feathered masks on the hero canvas.
- Photo scrims for legibility.

`.aurora` is disabled.

**Track colours** (`TRACKS` in `src/lib/catalogue.ts`) are muted, so they act as small identity dots rather than tile fills:

| Track | Colour |
|---|---|
| Android | `#4a7a5c` |
| Python | `#b07a2e` |
| Web | `#3f5f86` |
| AI/ML | `#6b2e93` |
| IoT | `#2f7272` |
| Blockchain | `#5f5b91` |

### Contrast

All ratios below are computed with the WCAG relative-luminance formula, not eyeballed.

| Pair | Ratio |
|---|---:|
| ink / ink-2 / muted on paper | 16.29 / 10.05 / 5.80 |
| muted on card | 6.38 |
| violet on paper | 9.57 |
| white on violet | 10.69 |
| violet-ink on violet-soft | 10.27 |
| ember-ink on paper / on ember-soft | 5.97 / 5.52 |
| white on WhatsApp green | 5.41 |
| white on moss | 6.11 |
| slate on paper | 6.79 |
| ember-light / violet-light / ember on night | 10.41 / 8.82 / 6.83 |
| chart series `#7d3fb0` on white | 6.54 |

Every text pair passes WCAG AA (4.5:1). Ember `#e0854a` is only used as text on dark stages. On light surfaces it is decorative only (dots, rules).

## Typography

| Use | Face | Notes |
|---|---|---|
| Body, headings | Geist (`--font-body`) | `.t-display` is sentence case at weight 560 with tight tracking. `.t-h1`–`.t-h3` follow a fluid scale. |
| Emphasis | Instrument Serif italic (`--font-accent`) | `.em`, `.text-grad`, `.text-grad-brand`. One phrase per heading, violet on light and ember-light on dark. |
| Numerals | Instrument Serif italic | `.t-num`, for facts strips and stats. |
| Labels | Geist Mono (`--font-code`) | `.t-kicker` (with a leading rule), `.t-meta`, tags. |

All three are self-hosted through `next/font`, so there are no runtime requests to Google.

## Buttons

All buttons are pills:

| Class | Look |
|---|---|
| `.btn-primary` | Solid violet. On dark stages it becomes white with ink text. |
| `.btn-light` | Light surface. |
| `.btn-ghost` | Outlined. |
| `.btn-quiet` | Low emphasis. |
| `.btn-glass` | For use over imagery. |
| `.btn-wa` | WhatsApp green, the only green action. |

There are no glows or gradient fills.

## Glass

Glass is used only where a surface floats over imagery or a stage:

- the header pill
- the hero search and catalogue preview card
- the project page's stack panel
- the Finder teaser card
- the consent dialog
- the mobile contact bar

Content cards, forms and long text use solid `card` surfaces.

| Class | Recipe |
|---|---|
| `.glass` | Thin white tint, `backdrop-filter: blur() saturate()`, hairline rim and an inset top highlight. |
| `.glass-light` | Brighter variant for light canvases. |

**Fallbacks:**

- Blur is reduced on small screens.
- `@supports not (backdrop-filter)` and `prefers-reduced-transparency` switch glass to solid surfaces.

## Photography

All 17 licensed photos share one grade, applied by `scripts/grade-photos.cjs` (sharp). The output goes to `public/images/graded/`; the masters in `public/images/photos/` are never modified.

The grade:

1. Saturation is set to 0.56, with per-photo trims for strong colour casts.
2. A gentle contrast curve: `linear(1.1, -10)`.
3. Shadows are toned with a soft-light aubergine `#3a1450` at 42%.
4. Highlights are warmed with a screen `#f0d5b4` at 13%.

Re-run the script after adding a photo. Credits and the adaptation notice are on `/credits`.

## Motion and 3D

| Effect | Tech | Notes |
|---|---|---|
| Hero headline | CSS `.line-mask` / `.word` | Words rise from a mask, staggered 70 ms. |
| Hero scroll parallax | Motion `useScroll` / `useTransform` | Text drifts and fades; the card moves the other way. |
| **Circuit board** (`src/components/three/CircuitBoard.tsx`) | React Three Fiber + drei | Procedural PCB. Instanced, non-crossing traces carry ember/lilac signal pulses towards a glass-lidded processor. It tilts towards the pointer and with scroll. See the details below. |
| Nav indicator | Motion `layoutId` | The pill follows the hovered or active link. |
| Scroll progress | 2 px violet line in the header | — |
| Pinned gallery, journey line | Motion + CSS sticky | On touch screens this becomes a native swipe carousel. |
| Magnetic CTA, spotlight | One delegated pointer listener | Off on touch screens and with reduced motion. |

The circuit board only runs when all of these are true:

- the screen is at least 1024 px wide
- the device has at least 4 cores
- Save-Data is off
- reduced motion is not requested
- WebGL is available
- the browser is idle

It also protects itself at runtime:

- Rendering pauses when the board is offscreen.
- `PerformanceMonitor` drops the DPR when frame rate falls, and falls back to the static image on sustained low fps.
- A start-up probe swaps to the static graded image if fewer than 15 fps are reached in the first 2 s.

Measured results:

| Renderer | Result |
|---|---|
| AMD Radeon iGPU (D3D11) | 60 fps |
| SwiftShader software GL | Falls back to the static image in about 2 s |

## Data visualisation (admin)

The charts live in `src/components/admin/charts.tsx`:

- One series colour, `#7d3fb0`. It is checked against the lightness band and has 6.54:1 contrast on white.
- Line charts: 2 px lines, a 10% area wash and hairline grids.
- A crosshair tooltip that also works with the arrow keys.
- A `<details>` data table under every chart.
- No dual axes. Metrics are switched with a toggle.

## Components

| Area | Components |
|---|---|
| Home and layout | `Hero`, `CircuitBoard`, `LabGallery`, `Journey`, `Header` (with `NavPill`), `Footer` (with a large wordmark) |
| Cards and calls to action | `ProjectCard` (default / feature / split / compact), `WhatsAppCTA`, `ConsentAndTracking` (consent dialog and `CookieSettingsButton`) |
| Page building blocks | `PageHero`, `ContentPage` |
| Admin | `StatTile`, `TrendChart`, `BarList` |
