import { Breadcrumbs } from "@/components/ui/Bits";
import TechExplorer from "@/components/tech/TechExplorer";
import { getCatalogueShape } from "@/lib/projects-data";
import { countScope } from "@/lib/catalogue";
import { GROUPS, TECH } from "@/lib/tech";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Technology Explorer — Learn the Stack Behind Projects",
  description: "Explore Python, Java, Android, React, MySQL, TensorFlow, OpenCV, Arduino, ESP32, Raspberry Pi, Blockchain and more — what to learn, what to install, viva questions and related projects.",
  path: "/technologies",
});

export default async function TechnologiesPage() {
  // Counts only: the catalogue is locked, so these come from records that carry no names.
  const { items } = await getCatalogueShape();
  const groups = GROUPS.map((g) => ({
    name: g,
    items: TECH.filter((t) => t.group === g).map((t) => ({
      slug: t.slug, name: t.name, group: t.group, summary: t.summary,
      projects: countScope(items, { tech: t.slug, kind: "detailed" }).total,
      ideas: countScope(items, { tech: t.slug, kind: "topic" }).total,
    })),
  }));
  return (
    <>
      <Breadcrumbs items={[{ name: "Technologies", path: "/technologies" }]} />
      <TechExplorer groups={groups} totalProjects={countScope(items, { kind: "detailed" }).total} />
    </>
  );
}
