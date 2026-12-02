# Design system — "Liquid Glass Lab"

Source of truth: `src/app/globals.css` (tokens in `@theme`, base styles in `@layer base`, component classes in `@layer components`, so Tailwind utilities always win).

## Concept

A creative student technology lab after dark. Deep indigo-plum stages lit by drifting aurora light; frosted glass panels floating over real photographs of boards, robots and college labs; expressive uppercase display type with one gradient phrase per section; light lavender sections between dark ones so the page alternates rhythm instead of being one colour.

## Colour

Brand anchor from the live site and logo: **plum `#702b70`** and **logo purple `#580070`**. The live palette's cobalt, coral and saffron are pushed brighter, and violet, cyan and pink are added for energy.

| Role | Token | Value |
|---|---|---|
| Canvas / sunken / card | `paper` / `paper-2` / `card` | `#f5f3fc` / `#ebe7f8` / `#ffffff` |
| Lines | `line` / `line-strong` | `#e4def3` / `#cdc3e6` |
| Text | `ink` / `ink-2` / `muted` | `#17112b` / `#3c3557` / `#5b5476` |
| Brand | `plum` / `plum-deep` | `#702b70` / `#580070` |
| Violet (primary accent) | `violet` / `violet-ink` / `violet-soft` | `#7b3fe4` / `#6528d4` / `#efe7fe` |
| Electric blue | `blue` / `blue-ink` | `#3b6cff` / `#2448c8` |
| Indigo | `indigo` | `#4b3fd6` |
| Cyan | `cyan` / `cyan-ink` | `#22c7e8` / `#08718f` |
| Coral / pink | `coral` / `coral-ink` / `pink` | `#ff6a63` / `#b3322f` / `#f2508f` |
| Saffron | `saffron` / `saffron-soft` | `#f5c04e` / `#fdf2d8` |
| Stages | `night` / `night-2` / `night-3` | `#0b0820` / `#161036` / `#22184d` |
| WhatsApp | `wa` / `wa-hover` | `#0e7a41` / `#0b6334` |

**Gradients** (each used for a specific role, never everywhere):
- `--grad-brand` (plum → violet → blue): primary buttons and brand text.
- `--grad-sunrise` (coral → pink → violet): the Project Finder panel.
- `--grad-aqua` (blue → cyan): technology accents.
- `--grad-text` (multi-hue): one emphasised phrase per section.

**Track colours** (`TRACKS` in `src/lib/catalogue.ts`): Android coral, Python saffron, Web blue, AI/ML violet, IoT cyan, Blockchain indigo. Each has a soft tint, an AA text tone and a gradient used on tiles and card accents.

### Contrast (computed, WCAG relative luminance)

| Pair | Ratio |
|---|---:|
| ink / ink-2 / muted on paper | 16.59 / 10.39 / 6.42 |
| violet-ink on paper / on violet-soft | 6.81 / 6.24 |
| white on violet / plum-deep | 5.72 / 12.74 |
| white on gradient blue end `#2f5bea` | 5.52 |
| white on WhatsApp `#0e7a41` | 5.41 |
| blue-ink on cobalt-soft · cyan-ink on white · coral-ink on coral-soft | 6.33 · 5.57 · 5.29 |
| 70% white / cyan / lilac `#c9b4ff` on night | 9.49 / 9.72 / 10.71 |

Two first-draft values failed (`#128c4b` WhatsApp green 4.30; `#3b6cff` gradient end 4.40) and were darkened. axe audits on 9 routes pass with no serious or critical violations.

## Glass

| Class | Use | Recipe |
|---|---|---|
| `.glass` | Over dark stages and photos | 16%→5% white gradient, `backdrop-filter: blur(18px) saturate(165%)`, inset top highlight, deep shadow |
| `.glass-light` | Over the light canvas | 82%→58% white, blur + saturate, violet-tinted shadow |
| rim (`::before`) | Both | 1px masked gradient border, brighter top-left like caught light |
| `[data-spotlight]` | Selected panels and cards | A cursor-following radial highlight (`--mx/--my`), driven by one delegated listener (`<Spotlight/>`) |
| `.ring-grad` | Feature cards | Animated conic-gradient border on hover/focus |

Where glass is used: the floating header pill, hero chip, search, project preview and photo frames, the discovery band, menus, Finder panels, project-page stack panel, footer contact panel, and the mobile contact bar. Where it isn't: content cards, forms and long-form text stay on solid surfaces for readability.

**Fallbacks:** blur drops to 10px under 768px. `@supports not (backdrop-filter)` and `prefers-reduced-transparency` switch to solid surfaces. SVG-displacement "liquid" refraction was evaluated and rejected: it works only in Chromium and is experimental.

## Typography

Bricolage Grotesque (display, `wdth` 85 for the uppercase hero), DM Sans (body, the live site's face), JetBrains Mono (labels). `.t-display` is uppercase at up to 7.4rem; `.t-kicker` is a tracked mono label. The display size cap was tuned after review to stop five-line wraps.

## Motion and 3D

| Effect | Tech | Notes |
|---|---|---|
| Hero word reveal, entrances | CSS keyframes | Blur-and-rise per word, staggered |
| Hero pointer parallax | CSS variables updated in `requestAnimationFrame` | No React re-render per move; `pointer: fine` only |
| Hero / project-page scroll parallax | Motion `useScroll` / `useTransform` | Layers move at different rates |
| Liquid-glass objects | React Three Fiber + drei (`MeshPhysicalMaterial` transmission + iridescence, Lightformer environment) | Desktop only, after idle, WebGL check, paused offscreen, pointer-reactive; not on mobile, low-core devices, Save-Data or reduced motion |
| Pinned horizontal gallery | Motion `useScroll` + CSS sticky | Native swipe carousel on touch screens |
| Sticky storytelling | Motion progress line + `whileInView` (transform only; text never hidden) | — |
| Magnetic CTAs, 3D card tilt, spotlight | One delegated pointer listener | Off on touch and reduced motion |
| Aurora light, marquee, gradient text pan | CSS | Transform/background only |
| Scroll progress bar | CSS `animation-timeline: scroll()` | Progressive enhancement |

One framework for JS motion (Motion). GSAP was reconsidered and not reinstalled: Motion already covers parallax and pinning.

## Components

`Hero`, `HeroOrbs`, `LabGallery`, `Journey`, `ParallaxPhoto`, `Spotlight`/`Magnetic`, `WhatsAppCTA` + `WhatsAppProvider`, `ProjectCard` (default / feature / split / compact), contact dock (desktop floating button + mobile bar).
