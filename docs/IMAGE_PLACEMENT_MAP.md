# Image placement map

| Area | Image treatment | Source of truth |
|---|---|---|
| Homepage hero | Wide industrial robotics photo with a visible illustrative label; editorial visual only | `hero/robotics-lab.webp` |
| Homepage service mosaic | Eight distinct editorial images: code monitor, research compute racks, unbranded phone, laptop coding, Arduino/breadboard, robot line, technical drawings, PCB | Curated slots in `src/components/ui/Photo.tsx` |
| Homepage engineering/domain story | Arduino/breadboard photo; domain tabs select a matching computing, robotics, or embedded visual | Curated slots; API taxonomy still supplies the labels/descriptions |
| Project catalogue cards | Published API thumbnails first; category-matched stock fallback is visibly marked illustrative | Project API record, then `projectPhotoSlot()` |
| Project detail hero and gallery | Published project media only; editorial fallback is labeled and not represented as the actual build | Project API record, then `projectPhotoSlot()` |
| Branch, domain, and technology pages | API images first; labeled editorial fallback where an API image is absent | Taxonomy/project APIs, then curated slots |
| Knowledge and resource articles | Show the article's published image only; remain text-led if no image is provided | Article API |
| About and contact | No unrelated stock portrait or fabricated office/team photo | Add TPS-owned photos only when rights are confirmed |
| Admin | Data tables, charts, and controls; no decorative stock photography | Actual admin APIs |

All local stock image sources, contributor names, terms, output sizes, and alt text are listed in `IMAGE_MANIFEST.csv`. The selected Unsplash pages describe the assets and their license; the [Unsplash license](https://unsplash.com/license) permits commercial use, with attribution optional. The source page for every asset is linked directly in the CSV.

