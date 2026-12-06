import Link from "next/link";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import type { ExploreState } from "@/components/projects/ExploreProjects";
import CatalogueExplorer from "@/components/projects/CatalogueExplorer";
import { getCatalogueShape } from "@/lib/projects-data";
import { countScope, previewsFor, themeName, TRACKS } from "@/lib/catalogue";
import { TECH } from "@/lib/tech";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Explore Final-Year Engineering Projects",
  description: "Search 680+ final-year project ideas and detailed projects — IoT & embedded, robotics, AI/ML, Android, Python, Web and Blockchain — filtered by domain, theme and technology.",
  path: "/projects",
});

type SP = Record<string, string | string[] | undefined>;
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const one = (v: string | string[] | undefined) => many(v)[0] ?? "";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { items } = await getCatalogueShape();
  // Legacy links: ?technology=<name or slug> and ?category=<name>
  const legacyTech = one(sp.technology);
  const techFromLegacy = legacyTech ? TECH.find((t) => t.slug === legacyTech || t.name.toLowerCase() === legacyTech.toLowerCase() || t.match.test(legacyTech))?.slug : undefined;
  const sort = one(sp.sort);
  const initial: ExploreState = {
    q: one(sp.q) || one(sp.category),
    track: many(sp.track),
    theme: many(sp.theme),
    kind: one(sp.kind) === "topic" || one(sp.kind) === "detailed" ? (one(sp.kind) as "topic" | "detailed") : "",
    branch: many(sp.branch),
    tech: [...many(sp.tech), ...(techFromLegacy ? [techFromLegacy] : [])],
    build: one(sp.build) === "hardware" || one(sp.build) === "software" ? (one(sp.build) as "hardware" | "software") : "",
    sort: (["az", "lean", "detailed"].includes(sort) ? sort : "default") as ExploreState["sort"],
  };
  // Real counts for this view, computed from records that carry no names (the catalogue is locked server-side).
  const scope = { track: initial.track, theme: initial.theme, kind: initial.kind, build: initial.build, branch: initial.branch, tech: initial.tech[0] };
  const inView = countScope(items, scope);
  const all = countScope(items);
  const trackLabels = initial.track.map((t) => TRACKS[t]?.label).filter(Boolean);
  const label = [
    trackLabels.length ? trackLabels.join(" & ") : "",
    initial.theme.length ? initial.theme.map(themeName).join(", ") : "",
    initial.kind === "topic" ? "project ideas" : initial.kind === "detailed" ? "full projects" : trackLabels.length ? "projects" : "projects and ideas",
  ].filter(Boolean).join(" ");
  const iot = (all.domains.iot ?? 0) + (all.domains.embedded ?? 0);
  return (
    <>
      <Breadcrumbs items={[{ name: "Explore projects", path: "/projects" }]} />
      <PageHero eyebrow={`${all.total} projects · ${Object.keys(all.domains).length} domains · ${iot} IoT & embedded`}
        title={trackLabels.length ? `${inView.total} ${label}` : "Explore projects you can build, understand and present."}>
        <p className="t-lead mt-5">Filter by domain, theme, technology or whether it needs hardware. Fill in one short form to open every project in every domain. Need something specific? <Link href="/finder" className="link">Unlock Projects</Link> matches you in 7 questions, or <Link href="/custom-project" className="link">Customize My Project</Link> with your own idea, code or files.</p>
      </PageHero>
      <CatalogueExplorer initial={initial} scopeCount={inView.total} domainCounts={all.domains} previews={previewsFor(items, scope, 9)} label={label} domain={initial.track[0]} />
    </>
  );
}
