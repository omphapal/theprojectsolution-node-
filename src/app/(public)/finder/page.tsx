import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import CustomizeWizard from "@/components/finder/CustomizeWizard";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Unlock Projects — Find the Final-Year Project That Fits You",
  description: "Choose your domain (IoT recommended), course and technology, describe your college requirements and get matching projects from our catalogue — or a fully custom build.",
  path: "/finder",
});

/** /finder is kept as the route so existing links and bookmarks still work. */
export default async function FinderPage({ searchParams }: { searchParams: Promise<{ domain?: string; base?: string }> }) {
  const { domain, base } = await searchParams;
  return (
    <>
      <Breadcrumbs items={[{ name: "Unlock Projects", path: "/finder" }]} />
      <PageHero eyebrow="Unlock Projects · 7 steps · about 3 minutes" title="Tell us what you need. We'll match it — or build it."
        lead="Pick a domain, tell us about your course and college requirements, and see real projects that fit — each with the reasons it matches. Submit, and a mentor replies on WhatsApp." />
      <div className="container-x pb-10"><CustomizeWizard initialDomain={domain} base={base} /></div>
    </>
  );
}
