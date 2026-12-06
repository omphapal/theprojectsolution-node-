import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { getCatalogueShape } from "@/lib/projects-data";
import { previewsFor } from "@/lib/catalogue";
import SavedListsGate from "@/components/access/SavedListsGate";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Saved Projects", description: "Projects you have saved in this browser.", path: "/shortlist", noindex: true });

export default async function Page() {
  const { items } = await getCatalogueShape();
  return (
    <>
      <Breadcrumbs items={[{ name: "Saved projects", path: "/shortlist" }]} />
      <PageHero eyebrow="Saved on this device" title="Your saved projects" />
      <div className="container-x pb-10"><SavedListsGate view="shortlist" count={items.length} previews={previewsFor(items, {}, 3)} /></div>
    </>
  );
}
