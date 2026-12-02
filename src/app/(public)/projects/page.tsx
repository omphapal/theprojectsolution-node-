import Link from "next/link";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import ExploreProjects, { type ExploreState } from "@/components/projects/ExploreProjects";
import { getCatalogue } from "@/lib/projects-data";
import { toDiscovery } from "@/lib/catalogue";
import { TECH } from "@/lib/tech";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Explore Final-Year Engineering Projects",
  description: "Search and filter final-year projects by track, branch, technology and build type — Android, Python, Web, AI/ML, IoT and Blockchain, with features and deliverables listed.",
  path: "/projects",
});

type SP = Record<string, string | string[] | undefined>;
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const one = (v: string | string[] | undefined) => many(v)[0] ?? "";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { items, apiOk } = await getCatalogue();
  // Legacy links: ?technology=<name or slug> and ?category=<name>
  const legacyTech = one(sp.technology);
  const techFromLegacy = legacyTech ? TECH.find((t) => t.slug === legacyTech || t.name.toLowerCase() === legacyTech.toLowerCase() || t.match.test(legacyTech))?.slug : undefined;
  const sort = one(sp.sort);
  const initial: ExploreState = {
    q: one(sp.q) || one(sp.category),
    track: many(sp.track),
    branch: many(sp.branch),
    tech: [...many(sp.tech), ...(techFromLegacy ? [techFromLegacy] : [])],
    build: one(sp.build) === "hardware" || one(sp.build) === "software" ? (one(sp.build) as "hardware" | "software") : "",
    sort: (["az", "lean", "features"].includes(sort) ? sort : "default") as ExploreState["sort"],
  };
  const discovery = toDiscovery(items);
  const trackCount = new Set(discovery.map((p) => p.track)).size;
  return (
    <>
      <Breadcrumbs items={[{ name: "Explore projects", path: "/projects" }]} />
      <PageHero eyebrow={`${items.length} projects · ${trackCount} tracks`} title="Explore projects you can build, understand and present.">
        <p className="t-lead mt-5">Filter by track, branch, technology or whether it needs hardware. Can&rsquo;t decide? <Link href="/finder" className="link">Let the Project Finder suggest a match</Link>.</p>
      </PageHero>
      <ExploreProjects items={discovery} initial={initial} apiOk={apiOk} />
    </>
  );
}
