import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { getCatalogueShape } from "@/lib/projects-data";
import { previewsFor } from "@/lib/catalogue";
import SavedListsGate from "@/components/access/SavedListsGate";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Compare Projects", description: "Compare final-year projects side by side — technologies, build type, features and what you receive.", path: "/compare", noindex: true });

export default async function ComparePage() {
  const { items } = await getCatalogueShape();
  return (
    <>
      <Breadcrumbs items={[{ name: "Compare projects", path: "/compare" }]} />
      <PageHero eyebrow="Compare" title="Two good options? Put them side by side." lead="See the technologies, hardware, features and deliverables of up to three projects at once." />
      <div className="container-x pb-10"><SavedListsGate view="compare" count={items.length} previews={previewsFor(items, {}, 3)} /></div>
    </>
  );
}
