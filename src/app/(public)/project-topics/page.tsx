import Link from "next/link";
import topicIndex from "@/data/project-topics.json";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Final-Year Engineering Project Topic Bank",
  description: "Search 668 distinct engineering project topics transcribed from the supplied AI/ML and final-year project lists, with source citations.",
  path: "/project-topics",
});

type SearchParams = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

const sources = [
  { value: "ai", label: "AI&ML TOPICS FINAL YEAR.pdf", file: "AI&ML TOPICS FINAL YEAR.pdf" },
  { value: "final", label: "Final year topic Project.pdf", file: "Final year topic Project.pdf" },
];

function sourceLabel(file: string) {
  return file.startsWith("AI&ML") ? "AI&ML TOPICS FINAL YEAR.pdf" : "Final year topic Project.pdf";
}

export default async function ProjectTopicsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = (one(params.q) ?? "").trim();
  const category = one(params.category) ?? "";
  const source = one(params.source) ?? "";
  const requestedPage = Math.max(1, Number(one(params.page) ?? 1) || 1);
  const categories = [...new Set(topicIndex.flatMap((topic) => topic.categories))].sort((a, b) => a.localeCompare(b));

  const filtered = topicIndex.filter((topic) => {
    const matchesQuery = !q || `${topic.title} ${topic.categories.join(" ")}`.toLocaleLowerCase().includes(q.toLocaleLowerCase());
    const matchesCategory = !category || topic.categories.includes(category);
    const matchesSource = !source || topic.sources.some((entry) => entry.sourceFile === sources.find((item) => item.value === source)?.file);
    return matchesQuery && matchesCategory && matchesSource;
  });
  const pageSize = 24;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  const href = (nextPage: number) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (category) query.set("category", category);
    if (source) query.set("source", source);
    if (nextPage > 1) query.set("page", String(nextPage));
    const suffix = query.toString();
    return `/project-topics${suffix ? `?${suffix}` : ""}`;
  };

  return (
    <>
      <Breadcrumbs items={[{ name: "Project topic bank", path: "/project-topics" }]} />
      <PageHero
        eyebrow="Source-backed topic bank"
        title="Start with a topic. Shape the project around your requirements."
        lead="Search topics transcribed from the supplied final-year lists. Each entry keeps its source file, page, section and original number. The titles do not imply a defined scope or guaranteed implementation."
      />

      <section className="container-x pb-20" aria-labelledby="topic-bank-heading">
        <div className="mb-8 rounded-2xl border hairline bg-ivory p-5 sm:p-6">
          <h2 id="topic-bank-heading" className="text-xl font-semibold">Browse {topicIndex.length} distinct topics</h2>
          <form action="/project-topics" method="get" className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(15rem,1fr)_minmax(13rem,0.8fr)_minmax(13rem,0.8fr)_auto] lg:items-end">
            <div>
              <label htmlFor="topic-search" className="label">Search titles or categories</label>
              <input id="topic-search" name="q" type="search" defaultValue={q} placeholder="e.g. smart helmet, IoT, Python" className="field !min-h-11" />
            </div>
            <div>
              <label htmlFor="topic-category" className="label">Category</label>
              <select id="topic-category" name="category" defaultValue={category} className="field !min-h-11">
                <option value="">All categories</option>
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="topic-source" className="label">Source document</label>
              <select id="topic-source" name="source" defaultValue={source} className="field !min-h-11">
                <option value="">Both documents</option>
                {sources.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
            <button type="submit" className="btn btn-dark">Search topics</button>
          </form>
          <p className="mt-4 text-sm text-slate-soft" aria-live="polite">{filtered.length} matching topic{filtered.length === 1 ? "" : "s"}. Exact repeated titles appear once, with every original citation retained.</p>
        </div>

        {visible.length ? (
          <>
            <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((topic) => (
                <li key={topic.id} className="flex min-h-full flex-col rounded-2xl border hairline bg-paper p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_45px_-28px_rgba(11,27,58,0.42)]">
                  <div className="flex flex-wrap gap-2">
                    {topic.categories.map((item) => <span key={item} className="rounded-full bg-cobalt/8 px-3 py-1 font-mono text-[0.68rem] tracking-wide text-cobalt">{item}</span>)}
                  </div>
                  <h3 className="mt-4 flex-1 text-lg font-medium leading-snug tracking-tight">{topic.title}</h3>
                  <div className="mt-5 border-t hairline pt-4">
                    <p className="mb-2 font-mono text-[0.65rem] uppercase tracking-[0.16em] text-slate-soft">Source reference{topic.sources.length > 1 ? "s" : ""}</p>
                    <ul className="space-y-1 text-xs leading-relaxed text-slate-soft">
                      {topic.sources.map((entry) => (
                        <li key={entry.sourceId}>{sourceLabel(entry.sourceFile)} · p. {entry.sourcePage} · {entry.sourceSection} #{entry.originalNumber}</li>
                      ))}
                    </ul>
                  </div>
                  <Link href={`/custom-project?topic=${encodeURIComponent(topic.title)}&source=${encodeURIComponent(topic.sources[0].sourceId)}`} className="btn btn-ghost mt-5 min-h-10 w-full !justify-center !px-3 text-sm">
                    Use this as a starting topic
                  </Link>
                </li>
              ))}
            </ol>
            <nav aria-label="Topic bank pages" className="mt-10 flex items-center justify-between gap-4">
              {page > 1 ? <Link className="btn btn-ghost" href={href(page - 1)}>← Previous</Link> : <span />}
              <span className="text-sm text-slate-soft">Page {page} of {pageCount}</span>
              {page < pageCount ? <Link className="btn btn-ghost" href={href(page + 1)}>Next →</Link> : <span />}
            </nav>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed hairline p-8 text-slate-soft">
            <p className="font-medium text-ink">No topics match those filters.</p>
            <Link href="/project-topics" className="mt-3 inline-block underline">Clear search and filters</Link>
          </div>
        )}
      </section>
    </>
  );
}
