import CustomProjectWizard from "@/components/forms/CustomProjectWizard";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { meta } from "@/lib/seo";
import topicIndex from "@/data/project-topics.json";

export const metadata = meta({ title: "Build Your Project Brief", description: "Tell us what you want to build: share your branch, domain, technologies, hardware and college requirements in a guided project brief.", path: "/custom-project" });

export default async function Page({ searchParams }: { searchParams: Promise<{ base?: string; topic?: string; source?: string }> }) {
  const { base, topic, source } = await searchParams;
  const selectedTopic = topic?.trim() ?? "";
  const sourceRef = selectedTopic ? topicIndex.find((entry) => entry.title === selectedTopic)?.sources.find((entry) => entry.sourceId === source) : undefined;
  return (
    <>
      <Breadcrumbs items={[{ name: "Custom Project", path: "/custom-project" }]} />
      <PageHero eyebrow="Custom project" title="Have an idea of your own? Let's shape it." lead="A guided brief that adapts to your domain. It takes about five minutes." />
      <div className="container-x pb-12">
        {selectedTopic && <aside className="mb-6 rounded-2xl border border-cobalt/20 bg-cobalt/5 p-5" aria-label="Selected source topic">
          <p className="eyebrow !text-cobalt">Starting topic</p>
          <p className="mt-2 font-medium">{selectedTopic}</p>
          {sourceRef && <p className="mt-2 text-sm text-slate-soft">From {sourceRef.sourceFile}, page {sourceRef.sourcePage}, {sourceRef.sourceSection} entry {sourceRef.originalNumber}.</p>}
        </aside>}
        <CustomProjectWizard base={base} initialTopic={selectedTopic} />
      </div>
    </>
  );
}
