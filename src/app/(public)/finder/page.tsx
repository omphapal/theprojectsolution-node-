import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import ProjectFinder from "@/components/finder/ProjectFinder";
import { getCatalogue } from "@/lib/projects-data";
import { toDiscovery } from "@/lib/catalogue";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Project Finder — Which Final-Year Project Suits You?",
  description: "Answer six quick questions about your course, branch, skills and interests to see which final-year projects fit you — with the reasons for every match.",
  path: "/finder",
});

export default async function FinderPage({ searchParams }: { searchParams: Promise<{ level?: string }> }) {
  const { level } = await searchParams;
  const { items } = await getCatalogue();
  return (
    <>
      <Breadcrumbs items={[{ name: "Project Finder", path: "/finder" }]} />
      <PageHero eyebrow="Project Finder · 6 questions · about a minute" title="Let's find a project that fits you." lead="Tell us about your course, branch and what you enjoy. We'll match you with projects from the catalogue and show exactly why each one fits." />
      <div className="container-x pb-10"><ProjectFinder items={toDiscovery(items)} initialLevel={level} /></div>
    </>
  );
}
