import Link from "next/link";
import { Search } from "lucide-react";
import topicIndex from "@/data/project-topics.json";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Idea Lab — 668 Final-Year Project Topic Ideas",
  description: "Browse 668 final-year project topic ideas by real-world problem (healthcare, agriculture, transport, energy) and technology (AI/ML, IoT, Android, Python, Arduino).",
  path: "/project-topics",
});

type SearchParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const PROBLEM_AREAS = ["Healthcare & Assistive Technology", "Agriculture Technology", "Automotive & Transportation", "Electrical & Renewable Energy", "Industrial Automation", "Cybersecurity", "RFID & Automation", "Robotics"];
const PAGE = 30;

export default async function IdeaLab({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = (one(params.q) ?? "").trim();
  const category = one(params.category) ?? "";
  const requested = Math.max(1, Number(one(params.page) ?? 1) || 1);
  const counts = topicIndex.reduce<Record<string, number>>((acc, t) => { t.categories.forEach((c) => { acc[c] = (acc[c] ?? 0) + 1; }); return acc; }, {});
  const techCats = Object.keys(counts).filter((c) => !PROBLEM_AREAS.includes(c)).sort((a, b) => counts[b] - counts[a]);
  const problemCats = PROBLEM_AREAS.filter((c) => counts[c]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = topicIndex.filter((t) => {
    const hay = `${t.title} ${t.categories.join(" ")}`.toLowerCase();
    return (!words.length || words.every((w) => hay.includes(w))) && (!category || t.categories.includes(category));
  });
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const page = Math.min(requested, pages);
  const visible = filtered.slice((page - 1) * PAGE, page * PAGE);
  const href = (over: { q?: string; category?: string; page?: number }) => {
    const p = new URLSearchParams();
    const nq = over.q ?? q; const nc = over.category ?? category;
    if (nq) p.set("q", nq);
    if (nc) p.set("category", nc);
    if (over.page && over.page > 1) p.set("page", String(over.page));
    const s = p.toString();
    return `/project-topics${s ? `?${s}` : ""}`;
  };

  const CatLink = ({ c }: { c: string }) => (
    <li><Link href={href({ category: c === category ? "" : c, page: 1 })} aria-current={c === category ? "true" : undefined}
      className={`chip ${c === category ? "!border-ink !bg-ink !text-white" : ""}`}>{c} <span className={`t-meta ${c === category ? "text-white/70" : "text-muted"}`}>{counts[c]}</span></Link></li>
  );

  return (
    <>
      <Breadcrumbs items={[{ name: "Idea Lab", path: "/project-topics" }]} />
      <PageHero eyebrow={`Idea Lab · ${topicIndex.length} topic ideas`} title="Start from a problem worth solving." lead="Topic titles from The Project Solution's final-year topic lists. A title is a starting point, not a finished specification — pick one and we'll help you shape the scope with your guide." />

      <div className="container-x pb-16">
        <form action="/project-topics" method="get" role="search" className="flex max-w-2xl items-center gap-2 rounded-2xl border-[1.5px] border-line-strong bg-card p-1.5 focus-within:border-plum">
          <Search size={19} className="ml-3 shrink-0 text-muted" aria-hidden />
          <label htmlFor="idea-q" className="sr-only">Search topic ideas</label>
          <input id="idea-q" name="q" type="search" defaultValue={q} placeholder="e.g. helmet, crop, attendance, ESP32" className="h-12 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted" />
          {category && <input type="hidden" name="category" value={category} />}
          <button className="btn btn-ink shrink-0">Search</button>
        </form>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="pa-h"><h2 id="pa-h" className="t-meta mb-3 text-muted">By real-world problem</h2><ul className="flex flex-wrap gap-2">{problemCats.map((c) => <CatLink key={c} c={c} />)}</ul></section>
          <section aria-labelledby="tc-h"><h2 id="tc-h" className="t-meta mb-3 text-muted">By technology</h2><ul className="flex flex-wrap gap-2">{techCats.map((c) => <CatLink key={c} c={c} />)}</ul></section>
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-line pt-6">
          <p className="font-display text-lg font-semibold" aria-live="polite">{filtered.length} idea{filtered.length === 1 ? "" : "s"}{q && <> for “{q}”</>}{category && <> in {category}</>}</p>
          {(q || category) && <Link href="/project-topics" className="link text-sm">Clear</Link>}
        </div>

        {visible.length ? (
          <>
            <ol className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3" start={(page - 1) * PAGE + 1}>
              {visible.map((t) => (
                <li key={t.id} className="group flex flex-col rounded-2xl border border-line bg-card p-5 transition-colors hover:border-line-strong">
                  <p className="t-meta text-plum">{t.categories.join(" · ")}</p>
                  <h3 className="mt-2 flex-1 font-display text-[1.08rem] font-semibold leading-snug">{t.title.replace(/\.$/, "")}</h3>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <Link href={`/custom-project?topic=${encodeURIComponent(t.title)}&source=${encodeURIComponent(t.sources[0].sourceId)}`} className="link text-sm">Start with this idea →</Link>
                    <details className="relative">
                      <summary className="t-meta cursor-pointer list-none text-muted hover:text-ink">Source</summary>
                      <div className="absolute bottom-full right-0 z-10 mb-2 w-64 rounded-xl bg-ink p-3 text-xs text-white shadow-xl">
                        {t.sources.map((s) => <p key={s.sourceId}>{s.sourceFile.replace(/\.pdf$/, "")} · p. {s.sourcePage} · {s.sourceSection} #{s.originalNumber}</p>)}
                      </div>
                    </details>
                  </div>
                </li>
              ))}
            </ol>
            {pages > 1 && (
              <nav aria-label="Idea pages" className="mt-10 flex items-center justify-between gap-4">
                {page > 1 ? <Link className="btn btn-ghost" href={href({ page: page - 1 })}>← Previous</Link> : <span />}
                <span className="text-sm text-muted">Page {page} of {pages}</span>
                {page < pages ? <Link className="btn btn-ghost" href={href({ page: page + 1 })}>Next →</Link> : <span />}
              </nav>
            )}
          </>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-line-strong bg-card p-8">
            <p className="font-display text-xl font-semibold">No topic ideas match.</p>
            <p className="mt-2 text-ink-2">Try a broader word, or describe your own idea and we&rsquo;ll help shape it.</p>
            <div className="mt-5 flex flex-wrap gap-2"><Link href="/project-topics" className="btn btn-ghost btn-sm">Clear search</Link><Link href="/custom-project" className="btn btn-primary btn-sm">Share your own idea</Link></div>
          </div>
        )}
      </div>
    </>
  );
}
