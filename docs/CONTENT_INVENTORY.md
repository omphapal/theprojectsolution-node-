# Content inventory

## Existing frontend content

- Static business content, navigation, services, process, challenges and default technology/domain labels: `src/lib/site.ts`.
- Homepage, about, services, branches, domains, projects, topic bank, technology explorer, resource centre, showcase, custom project, knowledge/articles, FAQs, contact, policies and terms: `src/app/(public)/**`.
- Published project/domain/branch/article and site-setting content is requested from the Spring API; the frontend displays unavailable states when requests fail.
- Admin content modules and visitor pages are under `src/app/admin/**` and depend on authenticated backend data.

The resource centre links to the real topic bank, published articles, FAQ, engineering showcase and custom brief flow. It does not advertise templates/downloads that are not present. Technology detail routes retrieve the actual technology taxonomy and only show project records returned by the API.

Curated editorial photographs are local, license-tracked WebP assets. The `Photo` component favors API project/article media and displays a visible illustrative label for stock fallbacks. Article cards remain text-led when their published content has no image. See `docs/IMAGE_ASSET_POLICY.md`, `docs/IMAGE_PLACEMENT_MAP.md` and `docs/IMAGE_MANIFEST.csv`.

## Imported source material

Both supplied PDFs are preserved unchanged under `docs/source-pdfs/`. The page-aware extractor and repeatable generator are `scripts/import_project_pdfs.py`.

| PDF | Physical pages | Topic occurrences | Exact-unique titles | Exact repeat occurrences |
|---|---:|---:|---:|---:|
| AI&ML TOPICS FINAL YEAR.pdf | 20 | 621 | 618 | 3 |
| Final year topic Project.pdf | 2 | 52 | 50 | 2 |

The AI/ML PDF topics are sectioned as AI & Machine Learning (184), Python (90), Android (147), and IoT (200). The 52 numbered entries retain their original numbering, including repeated entries 3/5 and 11/18. Full occurrence data, category rules and duplicate review are in `docs/import/`. The public topic bank presents 668 exact-title cards and exposes every occurrence citation on its card.

The PDFs are source lists, not project specifications. No deliverables, hardware, algorithms, results or feasibility claims were inferred from titles. The marketing content on page 1 of the AI/ML PDF is not treated as project evidence.
