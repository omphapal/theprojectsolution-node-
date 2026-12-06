import CustomizeProjectForm from "@/components/customize/CustomizeProjectForm";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { meta } from "@/lib/seo";
import topicIndex from "@/data/project-topics.json";

export const metadata = meta({
  title: "Request a Project",
  description: "Tell us about the project you need in four short steps: your idea, domain and technology, requirements and files, and how to reach you. Get a reference number and a requirement summary, then talk to a mentor on WhatsApp.",
  path: "/custom-project",
});

export default async function Page({ searchParams }: { searchParams: Promise<{ base?: string; topic?: string; source?: string }> }) {
  const { base, topic, source } = await searchParams;
  const selectedTopic = topic?.trim().slice(0, 300) ?? "";
  const baseSlug = base && /^[a-z0-9-]{1,160}$/.test(base) ? base : undefined;
  const sourceRef = selectedTopic ? topicIndex.find((entry) => entry.title === selectedTopic)?.sources.find((entry) => entry.sourceId === source) : undefined;
  return (
    <>
      <Breadcrumbs items={[{ name: "Customize My Project", path: "/custom-project" }]} />
      <PageHero eyebrow="Request a project" title="Your idea, your code, your college's rules." lead="Four short steps: your project, its domain, what you need, and how to reach you. Check everything, send once, and get a reference number with a clear requirement summary." />
      <div className="container-x pb-12">
        {selectedTopic && <aside className="mb-6 rounded-2xl border border-cobalt/20 bg-cobalt/5 p-5" aria-label="Selected source topic">
          <p className="eyebrow !text-cobalt">Starting topic</p>
          <p className="mt-2 font-medium">{selectedTopic}</p>
          {sourceRef && <p className="mt-2 text-sm text-slate-soft">From {sourceRef.sourceFile}, page {sourceRef.sourcePage}, {sourceRef.sourceSection} entry {sourceRef.originalNumber}.</p>}
        </aside>}
        <CustomizeProjectForm base={baseSlug} initialTopic={selectedTopic || undefined} />
      </div>
    </>
  );
}
