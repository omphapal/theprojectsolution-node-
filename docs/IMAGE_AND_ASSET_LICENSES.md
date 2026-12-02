# Image and asset licences

## Summary

The redesign ships **no third-party photographs and no AI-generated images.** No image-generation tool was available in the environment used for this redesign, so none was used or claimed. All project visuals are original SVG illustrations generated in code.

## Assets in use

| Asset | Location | Origin | Licence / rights | Notes |
|---|---|---|---|---|
| Official logo | `public/brand/project-solution-logo.jpeg` | Supplied by The Project Solution | Owned by the business | Unchanged |
| Monogram mark (favicon, header, footer) | `public/brand/project-solution-mark.png` | Cropped from the official logo (`scripts/generate-brand-derivatives.cjs`) | Owned by the business | Unchanged |
| Apple touch icon | `public/brand/apple-touch-icon.png` | Derived from the logo | Owned by the business | Unchanged |
| Social preview | `public/brand/project-solution-social.png` | Logo on white canvas | Owned by the business | Unchanged |
| Project illustrations | `src/components/ui/ProjectArt.tsx` | Original SVG, written for this project | Part of this codebase | Six motifs (phone, neural network, circuit, browser, terminal, block chain) varied per project by a slug seed. Labelled "Illustration — not a screenshot of the delivered project" on detail pages |
| Icons | `lucide-react` | Open source | ISC | npm dependency |
| WhatsApp glyph | inline SVG in `WhatsAppButton.tsx` | Simple path of the WhatsApp mark | Used only to identify the WhatsApp contact action, consistent with WhatsApp brand guidance for linking to a chat | — |
| Fonts | Bricolage Grotesque, DM Sans, JetBrains Mono via `next/font/google` | Google Fonts | SIL Open Font License 1.1 | Self-hosted at build time |

## Removed assets

| Removed | Source | Why |
|---|---|---|
| `public/images/hero/robotics-lab.webp` | Unsplash (Homa Appliances) | Industrial robot unrelated to student projects; used as homepage hero |
| `public/images/domains/circuit-board.webp` | Unsplash (Vishnu Mohanan) | Reused for AI, custom projects and fallbacks — not representative |
| `public/images/domains/arduino-prototype.webp` | Unsplash (Vishnu Mohanan) | Reused in 4 places |
| `public/images/services/code-screen.webp` | Unsplash (Taras Shypka) | Generic |
| `public/images/services/compute-lab.webp` | Unsplash (Eric Stoynov) | Server racks — unrelated to student AI projects |
| `public/images/services/mobile-coding.webp` | Unsplash (Bayu Syaits) | Generic |
| `public/images/services/white-smartphone.webp` | Unsplash (Edho Pratama) | Generic |
| `public/images/resources/blueprint-drafting.webp` | Unsplash (Lucas Kepner) | Architectural drawings — unrelated to project documentation |

These were Unsplash-licensed (no attribution required). Their previous records are archived in `docs/archive/IMAGE_CREDITS.md` and `docs/archive/IMAGE_MANIFEST.csv`.

The live site's own project art (`/assets/img/project-art/*.svg`) was evaluated but not reused: 7 of 20 files return 404, and the rest use the retired green palette.

## Why illustrations instead of stock photos

The catalogue projects have no authentic photographs or screenshots available. A stock photo of "a phone" or "a circuit" shown beside a specific project implies it is that project. Original, clearly labelled illustrations are honest, consistent with the brand palette, ~1 KB each and need no licence tracking.

## Adding real media later

Real screenshots, demo videos and hardware photos are the best upgrade. Upload them through the admin (`thumbnailUrl`, `gallery`, `videoUrl`, `modelUrl` on a project). Detail pages and cards show real media automatically, in place of the illustration. For each file record here: source, creator, licence, attribution requirement and filename. Set `MEDIA_HOST` in `.env` for remote images.
