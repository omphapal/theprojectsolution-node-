import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs, JsonLd } from "@/components/ui/Bits";
import { GUIDES, STAGES, guideBySlug } from "@/lib/guides";
import { abs } from "@/lib/site";
import { meta } from "@/lib/seo";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const g = guideBySlug(slug);
  if (!g) notFound();
  return meta({ title: g.title, description: g.summary, path: `/learn/${g.slug}` });
}

export default async function GuidePage({ params }: P) {
  const { slug } = await params;
  const g = guideBySlug(slug);
  if (!g) notFound();
  const stageIdx = STAGES.findIndex((s) => s.key === g.stage);
  const idx = GUIDES.findIndex((x) => x.slug === g.slug);
  const next = GUIDES[idx + 1];
  const prev = GUIDES[idx - 1];

  return (
    <>
      <Breadcrumbs items={[{ name: "Learning Hub", path: "/learn" }, { name: g.title, path: `/learn/${g.slug}` }]} />
      <article className="container-x grid gap-12 pb-10 pt-8 lg:grid-cols-[1fr_16rem]">
        <div className="max-w-3xl">
          <p className="t-meta text-plum">Stage {stageIdx + 1} · {STAGES[stageIdx].label} · {g.minutes} min read</p>
          <h1 className="t-h1 mt-4">{g.title}</h1>
          <p className="t-lead mt-5">{g.summary}</p>
          <div className="mt-10 space-y-10">
            {g.sections.map((s) => (
              <section key={s.heading} aria-labelledby={`s-${s.heading}`}>
                <h2 id={`s-${s.heading}`} className="t-h3">{s.heading}</h2>
                {s.body && <p className="mt-3 text-[1.05rem] leading-relaxed text-ink-2">{s.body}</p>}
                {s.points && <ul className="mt-4 space-y-2.5">{s.points.map((p) => <li key={p} className="flex gap-3 text-[1.02rem]"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-plum" aria-hidden />{p}</li>)}</ul>}
                {s.steps && <ol className="mt-4 space-y-2.5">{s.steps.map((p, i) => <li key={p} className="flex gap-3 rounded-xl border border-line bg-card px-4 py-3"><span className="font-mono text-sm text-plum">{i + 1}</span>{p}</li>)}</ol>}
              </section>
            ))}
          </div>
          <nav aria-label="More guides" className="mt-14 grid gap-3 border-t border-line pt-8 sm:grid-cols-2">
            {prev ? <Link href={`/learn/${prev.slug}`} className="sheet lift p-4"><span className="t-meta text-muted">← Previous</span><span className="mt-1 block font-semibold">{prev.title}</span></Link> : <span />}
            {next && <Link href={`/learn/${next.slug}`} className="sheet lift p-4 sm:text-right"><span className="t-meta text-muted">Next →</span><span className="mt-1 block font-semibold">{next.title}</span></Link>}
          </nav>
        </div>
        <aside className="space-y-5 lg:pt-20">
          {g.related?.length ? (
            <div className="rounded-2xl border border-line bg-card p-5">
              <p className="t-meta mb-2 text-muted">Use it now</p>
              <ul className="space-y-1">{g.related.map((r) => <li key={r.href}>{r.href.startsWith("http") ? <a href={r.href} target="_blank" rel="noopener noreferrer" className="link">{r.label} ↗</a> : <Link href={r.href} className="link">{r.label}</Link>}</li>)}</ul>
            </div>
          ) : null}
          <Link href="/checklist" className="block rounded-2xl bg-night p-5 text-white">
            <p className="font-display font-semibold">Track your progress</p>
            <p className="mt-1 text-sm text-white/75">Tick off each stage in the preparation checklist.</p>
          </Link>
        </aside>
      </article>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.summary, url: abs(`/learn/${g.slug}`), publisher: { "@type": "Organization", name: "The Project Solution" } }} />
    </>
  );
}
