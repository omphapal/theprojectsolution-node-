import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import topicIndex from "@/data/project-topics.json";
import ProjectCard from "@/components/projects/ProjectCard";
import { Breadcrumbs, Empty } from "@/components/ui/Bits";
import { getCatalogue } from "@/lib/projects-data";
import { toDiscovery } from "@/lib/catalogue";
import { TECH, techBySlug } from "@/lib/tech";
import { GUIDES } from "@/lib/guides";
import { meta } from "@/lib/seo";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const t = techBySlug(slug);
  if (!t) notFound();
  return meta({ title: `${t.name} for Final-Year Projects`, description: `${t.summary} What to learn, what to install, viva questions and projects that use ${t.name}.`, path: `/technologies/${slug}` });
}

export default async function TechnologyPage({ params }: Params) {
  const { slug } = await params;
  const t = techBySlug(slug);
  if (!t) notFound();
  const { items } = await getCatalogue();
  const projects = toDiscovery(items).filter((p) => p.techSlugs.includes(t.slug));
  const ideas = t.topicMatch ? topicIndex.filter((x) => t.topicMatch!.test(`${x.title} ${x.categories.join(" ")}`)) : [];
  const siblings = TECH.filter((x) => x.group === t.group && x.slug !== t.slug);
  const guides = GUIDES.filter((g) => ["set-up-your-environment", "understand-source-code", "viva-preparation", ...(t.group === "Databases" ? ["design-a-database"] : [])].includes(g.slug));

  return (
    <>
      <Breadcrumbs items={[{ name: "Technologies", path: "/technologies" }, { name: t.name, path: `/technologies/${t.slug}` }]} />
      <header className="container-x grid gap-8 pb-12 pt-8 lg:grid-cols-[1.3fr_1fr] lg:items-end">
        <div>
          <p className="t-meta text-plum">{t.group}</p>
          <h1 className="t-h1 mt-3">{t.name}</h1>
          <p className="t-lead mt-5">{t.summary}</p>
        </div>
        <dl className="grid auto-cols-fr grid-flow-col gap-px overflow-hidden rounded-2xl border border-line bg-line">
          <div className="bg-card p-5"><dt className="t-meta text-muted">Catalogue projects</dt><dd className="mt-1 font-display text-4xl font-bold">{projects.length}</dd></div>
          {ideas.length > 0 && <div className="bg-card p-5"><dt className="t-meta text-muted">Topic ideas mentioning it</dt><dd className="mt-1 font-display text-4xl font-bold">{ideas.length}</dd></div>}
        </dl>
      </header>

      <div className="container-x grid gap-6 pb-16 md:grid-cols-2">
        <section className="sheet p-6" aria-labelledby="learn-h">
          <h2 id="learn-h" className="t-h3">What you&rsquo;ll learn</h2>
          <ul className="mt-4 space-y-2">{t.learn.map((x) => <li key={x} className="flex gap-2.5"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-plum" aria-hidden />{x}</li>)}</ul>
        </section>
        <section className="sheet p-6" aria-labelledby="before-h">
          <h2 id="before-h" className="t-h3">Before you start</h2>
          <ul className="mt-4 flex flex-wrap gap-2">{t.before.map((x) => <li key={x} className="rounded-lg bg-saffron-soft px-3 py-1.5">{x}</li>)}</ul>
          <h3 className="t-meta mt-6 text-muted">What to install</h3>
          <ul className="mt-2 space-y-1.5">{[...t.setup, ...(t.kit ?? [])].map((x) => <li key={x} className="flex gap-2.5"><span aria-hidden className="text-emerald">✓</span>{x}</li>)}</ul>
          <a href={t.docs.url} target="_blank" rel="noopener noreferrer" className="link mt-5 inline-block">{t.docs.label} ↗</a>
        </section>
        <section className="night on-dark rounded-[18px] p-6 md:col-span-2" aria-labelledby="viva-h">
          <h2 id="viva-h" className="t-h3">Viva questions about {t.name}</h2>
          <ol className="mt-5 grid gap-3 md:grid-cols-2">{t.viva.map((q, i) => <li key={q} className="flex gap-3 rounded-xl border border-white/12 bg-white/[0.04] p-4"><span className="font-mono text-saffron">{String(i + 1).padStart(2, "0")}</span>{q}</li>)}</ol>
        </section>
      </div>

      <section className="container-x pb-16" aria-labelledby="proj-h">
        <h2 id="proj-h" className="t-h2 mb-8">Projects using {t.name}</h2>
        {projects.length ? (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{projects.map((p) => <li key={p.slug}><ProjectCard p={p} /></li>)}</ul>
        ) : (
          <Empty title={`No catalogue project lists ${t.name} yet.`}>
            <Link href="/custom-project" className="link">Request a {t.name} project</Link>{ideas.length > 0 && <> or browse the topic ideas below.</>}
          </Empty>
        )}
      </section>

      {ideas.length > 0 && (
        <section className="container-x pb-16" aria-labelledby="ideas-h">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 id="ideas-h" className="t-h3">Topic ideas mentioning {t.name}</h2>
            {ideas.length > 12 && t.topicMatch && <Link href={`/project-topics?q=${encodeURIComponent(t.name.split(/[ (/]/)[0])}`} className="link">See more in the Idea Lab →</Link>}
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ideas.slice(0, 12).map((x) => <li key={x.id} className="rounded-xl border border-line bg-card px-4 py-3 text-[0.95rem]">{x.title.replace(/\.$/, "")}</li>)}
          </ul>
        </section>
      )}

      <section className="container-x grid gap-8 pb-10 md:grid-cols-2" aria-label="Keep learning">
        <div>
          <h2 className="t-meta mb-3 text-muted">Related guides</h2>
          <ul className="space-y-1">{guides.map((g) => <li key={g.slug}><Link href={`/learn/${g.slug}`} className="link">{g.title}</Link></li>)}</ul>
        </div>
        {siblings.length > 0 && (
          <div>
            <h2 className="t-meta mb-3 text-muted">More in {t.group}</h2>
            <ul className="flex flex-wrap gap-2">{siblings.map((s) => <li key={s.slug}><Link href={`/technologies/${s.slug}`} className="chip">{s.name}</Link></li>)}</ul>
          </div>
        )}
      </section>
    </>
  );
}
