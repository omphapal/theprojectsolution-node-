import Link from "next/link";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { GUIDES, STAGES } from "@/lib/guides";
import { listArticles } from "@/lib/api/services";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Learning Hub — Final-Year Project Guides",
  description: "Short guides on choosing a topic, writing an abstract and synopsis, database design, UML, Git, the project report, PPT, demonstration and viva questions.",
  path: "/learn",
});

const STAGE_BG = ["bg-plum-soft", "bg-saffron-soft", "bg-emerald-soft", "bg-coral-soft"];

export default async function LearnPage() {
  const articles = await listArticles(1);
  const published = articles.ok ? articles.data.items : [];
  return (
    <>
      <Breadcrumbs items={[{ name: "Learning Hub", path: "/learn" }]} />
      <PageHero eyebrow={`Learning Hub · ${GUIDES.length} guides`} title="Everything between “pick a topic” and “thank you, examiners”." lead="Short, practical guides organised by the stage you're in. Formats differ between universities — confirm templates with your guide." />

      <nav aria-label="Stages" className="container-x mb-12">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STAGES.map((s, i) => (
            <li key={s.key}><a href={`#${s.key.toLowerCase()}`} className={`flex h-full flex-col rounded-2xl p-5 transition-transform hover:-translate-y-0.5 ${STAGE_BG[i]}`}>
              <span className="t-meta text-ink-2">Stage {i + 1}</span>
              <span className="mt-1 font-display text-xl font-semibold">{s.label}</span>
              <span className="mt-1 text-sm text-ink-2">{s.text}</span>
            </a></li>
          ))}
        </ol>
      </nav>

      <div className="container-x space-y-14">
        {STAGES.map((s, i) => (
          <section key={s.key} id={s.key.toLowerCase()} aria-labelledby={`st-${s.key}`} className="scroll-mt-28">
            <h2 id={`st-${s.key}`} className="t-h3 mb-5"><span className="t-meta mr-3 text-plum">0{i + 1}</span>{s.label}</h2>
            <ul className="grid gap-4 md:grid-cols-2">
              {GUIDES.filter((g) => g.stage === s.key).map((g) => (
                <li key={g.slug}>
                  <Link href={`/learn/${g.slug}`} className="sheet lift group flex h-full flex-col p-6">
                    <span className="font-display text-xl font-semibold leading-snug group-hover:text-plum">{g.title}</span>
                    <span className="mt-2 flex-1 text-ink-2">{g.summary}</span>
                    <span className="t-meta mt-4 text-muted">{g.minutes} min read</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="container-x mt-16 grid gap-5 md:grid-cols-2" aria-label="Tools">
        <Link href="/checklist" className="night on-dark group rounded-[18px] p-7">
          <p className="t-meta text-saffron">Tool</p>
          <p className="t-h3 mt-2">Project preparation checklist</p>
          <p className="mt-2 text-white/75">Twelve stages from topic selection to viva — tick them off as you go. Progress stays in your browser.</p>
          <p className="mt-4 font-semibold text-saffron group-hover:underline">Open the checklist →</p>
        </Link>
        <Link href="/technologies" className="sheet lift group p-7">
          <p className="t-meta text-plum">Tool</p>
          <p className="t-h3 mt-2">Technology explorer</p>
          <p className="mt-2 text-ink-2">What each technology is, what to install, and the viva questions examiners ask about it.</p>
          <p className="mt-4 font-semibold text-plum group-hover:underline">Explore technologies →</p>
        </Link>
      </section>

      {published.length > 0 && (
        <section className="container-x mt-16" aria-labelledby="articles-h">
          <div className="flex items-end justify-between gap-4"><h2 id="articles-h" className="t-h3">Articles</h2><Link href="/knowledge" className="link">All articles →</Link></div>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">{published.slice(0, 6).map((a) => <li key={a.slug}><Link href={`/articles/${a.slug}`} className="sheet lift block p-5"><span className="font-display text-lg font-semibold">{a.title}</span>{a.excerpt && <span className="mt-2 line-clamp-2 block text-sm text-ink-2">{a.excerpt}</span>}</Link></li>)}</ul>
        </section>
      )}
    </>
  );
}
