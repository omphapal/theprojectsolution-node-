import ShortlistPage from "@/components/projects/ShortlistPage";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import CompareTray from "@/components/projects/CompareTray";
import { getCatalogue } from "@/lib/projects-data";
import { toDiscovery } from "@/lib/catalogue";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Saved Projects", description: "Projects you have saved in this browser.", path: "/shortlist", noindex: true });

export default async function Page() {
  const { items } = await getCatalogue();
  return (
    <>
      <Breadcrumbs items={[{ name: "Saved projects", path: "/shortlist" }]} />
      <PageHero eyebrow="Saved on this device" title="Your saved projects" />
      <div className="container-x pb-10"><ShortlistPage items={toDiscovery(items)} /></div>
      <CompareTray items={items} />
    </>
  );
}
