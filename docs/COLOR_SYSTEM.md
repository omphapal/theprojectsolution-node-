# Project Solution color system

The runtime palette is defined in `src/app/globals.css` under Tailwind's `@theme`. The primary purple was sampled from the supplied official logo JPEG; the main sampled RGB value is `88, 0, 112` (`#580070`).

## Brand palette

| Role | Token | Value | Use |
|---|---|---:|---|
| Page background | `paper` | `#f7f5f8` | Main public canvas |
| Raised surface | `ivory` | `#ffffff` | Logo surfaces, cards and forms |
| Primary text | `ink` | `#17131a` | Body and headings |
| Deep brand surface | `navy` | `#211026` | Hero, footer and dark sections |
| Layered deep surface | `navy-2` | `#32163c` | Dark surface variation |
| Primary brand/action | `brand-purple` | `#580070` | Actions, links and focus on light surfaces |
| Hover/deep purple | `brand-purple-dark` | `#430055` | Hover and active states |
| Light purple | `brand-purple-light` | `#a878b6` | Decoration and dark-surface highlights |
| Pale purple | `brand-lilac` | `#e4d3ea` | Light accents and dark-surface details |
| Accent on light | `signal` | `#5b2b66` | Small labels and accent text on light surfaces |
| Accent on dark | `signal-vivid` | `#d2a9dc` | Accent text and decoration on dark surfaces |
| Border | `stone` | `#e6e1d8` | Dividers and timeline markers |
| Secondary text | `slate-soft` | `#5b6270` | Supporting text on light surfaces |

`cobalt` and `cobalt-dark` are compatibility aliases to the sampled purple values. Prefer `brand-purple` names in new components. Orange remains only as a limited contextual engineering accent, not a competing primary identity.

## Contrast checks

Ratios are calculated from current sRGB token values with the WCAG relative-luminance formula. These are token-pair checks, not a full page accessibility audit.

| Pair | Ratio | Guidance |
|---|---:|---|
| Ink on paper | 16.93:1 | Suitable for normal text |
| Slate on paper | 5.65:1 | Suitable for normal supporting text |
| Purple on paper | 11.75:1 | Suitable for normal link and action text |
| White on purple | 12.74:1 | Suitable for primary button text |
| Signal on paper | 9.77:1 | Suitable for normal accent text |
| White on navy | 18.00:1 | Suitable for dark-surface text |
| Lilac on navy | 12.69:1 | Suitable for accent text |
| Vivid signal on navy | 8.96:1 | Suitable for accent text |

Recheck combinations if values change. Preserve visible focus indicators and verify contrast in the rendered component, including opacity and overlays.

## Implementation rules

- Use Tailwind utilities backed by the tokens above; avoid one-off brand hex values in components.
- Use purple for primary actions and focus on light surfaces; use white focus outlines on dark sections.
- Keep body copy ink or slate. Use lighter purple tones for decoration rather than small text on light backgrounds.
- Keep the official logo on an intentional white surface when the surrounding area is dark.
- Use `@theme` for utility-generating color tokens and CSS variables for non-utility roles.
