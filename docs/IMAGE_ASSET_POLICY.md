# Image asset policy

## Source and license

- Prefer TPS-owned photographs when the business supplies assets and confirms it has permission to use them.
- Until then, use only individual stock assets whose source page and license have been checked. The current editorial library uses specific photos offered under the Unsplash License; see `IMAGE_MANIFEST.csv` for page-level provenance and `IMAGE_CREDITS.md` for contributor credits.
- Unsplash's license permits free commercial and non-commercial use without attribution, while prohibiting unmodified resale and compiling its images to replicate a similar or competing service. TPS retains attribution as a courtesy. [Unsplash License](https://unsplash.com/license)
- The selected photos contain no identifiable people. One Arduino Uno photo visibly includes the Arduino mark on the genuine board; it is used only to illustrate the supported technology, with no implied affiliation or endorsement.
- No competitor assets, random image-search downloads, watermarked files, or images with unclear source terms are included.

## Project-photo accuracy

- API-provided project media takes precedence over editorial photography.
- If a project record has no image, the category-matched stock fallback carries a visible “Illustrative image” badge and descriptive alt text. It must never be described as that project's completed build, prototype, results, or student demonstration.
- Editorial slot images also display the badge. Actual published article or project media does not receive it.
- Resource/article cards show an image only when the content API supplies one. They do not use an unrelated stock thumbnail to imply article content.
- Project-only content remains governed by the actual API record. No specifications, diagrams, testimonials, stats, or deliverables are inferred from stock imagery.

## File, optimization, and accessibility

- Keep approved image files inside `public/images/`, organized by placement.
- Store a local WebP rendition with each source page, author, license, retrieval date, purpose, dimensions, and alt text in `IMAGE_MANIFEST.csv`.
- Curated stock assets are local and rendered through `next/image`; `sizes` matches their main page layout. Next.js is configured to deliver AVIF/WebP variants where supported.
- API media remains backend-controlled and is not copied into the editorial library. Configure `MEDIA_HOST` before using the Next image optimizer for that host.
- Write alt text that describes visible content and marks illustrative images as such. Decorative UI art uses empty alt text or is hidden from assistive technology.
- Review desktop and mobile crops in a browser before release. Browser/device screenshots were unavailable for this asset pass, so crop QA is not claimed.

## AI-generated images

No image-generation tool was available in this session, so no generated images were created or claimed. The selected, source-checked stock photos implement the fallback authorized by the supplied brief. If a generation tool becomes available, generated files must be marked as generated and include the tool, date, prompt, purpose, and output filename in the manifest.

