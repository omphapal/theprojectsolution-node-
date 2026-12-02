import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Photo, { projectPhotoSlot } from "@/components/ui/Photo";
import FaqList from "@/components/ui/Faq";
import { Breadcrumbs, JsonLd, Unavailable } from "@/components/ui/Bits";
import ProjectCard from "@/components/projects/ProjectCard";
import ModelStage from "@/components/three/ModelStage";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { getProject, normalizeList } from "@/lib/api/services";
import type { Project } from "@/lib/api/types";
import { faqJsonLd, meta } from "@/lib/seo";
import { abs, slugify } from "@/lib/site";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const r = await getProject(slug);
  if (!r.ok) return { title: "Project", robots: { index: false } };
  const p = r.data;
  const description = p.metaDescription ?? p.abstract ?? `Details, technology stack and requirements for ${p.title}.`;
  return {
    ...meta({ title: p.seoTitle ?? p.title, description, path: `/projects/${p.slug}`, image: p.thumbnailUrl }),
    ...(p.canonicalUrl ? { alternates: { canonical: p.canonicalUrl } } : {}),
  };
}

function List({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) return null;
  return (<section><h2 className="text-2xl">{title}</h2><ul className="mt-4 space-y-2.5">{items.map((i) => <li key={i} className="flex gap-3 text-slate-soft"><span className="mt-2.5 h-1 w-3 shrink-0 bg-signal" aria-hidden />{i}</li>)}</ul></section>);
}

export default async function ProjectDetail({ params }: P) {
  const { slug } = await params;
  const r = await getProject(slug);
  if (!r.ok) {
    if (r.status === 404) notFound();
    return <div className="container-x py-24"><Unavailable what="This project" /></div>;
  }
  const p = r.data;
  const rel = await api.get<unknown>(E.relatedProjects(p.slug));
  const related = rel.ok ? normalizeList<Project>(rel.data).slice(0, 3) : [];

  return (
    <>
      <Breadcrumbs items={[{ name: "Projects", path: "/projects" }, ...(p.category && p.categorySlug ? [{ name: p.category, path: `/domains/${p.categorySlug}` }] : []), { name: p.title, path: `/projects/${p.slug}` }]} />
      <div className="container-x grid gap-12 py-10 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="eyebrow !text-cobalt">{[p.category, p.projectType, p.degree].filter(Boolean).join(" · ")}</p>
          <h1 className="h2 mt-3 !text-[clamp(2rem,4.4vw,3.6rem)]">{p.title}</h1>
          {p.abstract && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-soft">{p.abstract}</p>}
          <div className="mt-8"><Photo src={p.thumbnailUrl} slot={!p.thumbnailUrl ? projectPhotoSlot(p.category) : undefined} alt={p.thumbnailUrl ? p.thumbnailAlt || `${p.title} project` : `Illustrative ${p.category || "engineering"} image for ${p.title}`} subject={p.thumbnailUrl ? p.category : `Illustrative · ${p.category || "Engineering"}`} ratio="aspect-[16/9]" className="rounded-3xl" eager sizes="(min-width:1024px) 60vw, 100vw" /></div>
        </div>
        <aside className="lg:pt-14">
          <div className="rounded-2xl border hairline bg-ivory p-6 lg:sticky lg:top-24">
            <h2 className="text-xl">Interested in this project?</h2>
            <p className="mt-2 text-sm text-slate-soft">Discuss customisation, requirements and technical guidance with our team.</p>
            <Link href={`/contact?project=${encodeURIComponent(p.slug)}`} className="btn btn-primary mt-5 w-full">Discuss This Project</Link>
            <Link href={`/custom-project?base=${encodeURIComponent(p.slug)}`} className="btn btn-ghost mt-3 w-full">Request Customisation</Link>
            {!!p.technologies?.length && (<><p className="eyebrow mb-3 mt-7">Technologies</p><ul className="flex flex-wrap gap-1.5">{p.technologies.map((t) => <li key={t}><Link href={`/technologies/${slugify(t)}`} className="inline-flex min-h-9 items-center rounded-full border hairline px-3 py-1 text-sm hover:border-cobalt hover:text-cobalt">{t}</Link></li>)}</ul></>)}
            {p.branch && <p className="mt-6 text-sm"><span className="text-slate-soft">Branch: </span>{p.branch}</p>}
          </div>
        </aside>
      </div>

      <div className="container-x grid gap-14 pb-20 lg:grid-cols-2">
        {p.description && <section className="lg:col-span-2"><h2 className="text-2xl">Overview</h2><div className="mt-4 max-w-3xl space-y-4 leading-relaxed text-slate-soft">{p.description.split(/\n{2,}/).map((t, i) => <p key={i}>{t}</p>)}</div></section>}
        {p.problemStatement && <section><h2 className="text-2xl">Problem statement</h2><p className="mt-4 leading-relaxed text-slate-soft">{p.problemStatement}</p></section>}
        {p.proposedSolution && <section><h2 className="text-2xl">Proposed solution</h2><p className="mt-4 leading-relaxed text-slate-soft">{p.proposedSolution}</p></section>}
        {p.systemArchitecture && <section><h2 className="text-2xl">System architecture</h2><p className="mt-4 whitespace-pre-line leading-relaxed text-slate-soft">{p.systemArchitecture}</p></section>}
        {p.workingPrinciple && <section><h2 className="text-2xl">Working principle</h2><p className="mt-4 whitespace-pre-line leading-relaxed text-slate-soft">{p.workingPrinciple}</p></section>}
        <List title="Objectives" items={p.objectives} />
        <List title="Applications" items={p.applications} />
        <List title="Components" items={p.components} />
        <List title="Tools" items={p.tools} />
        <List title="Programming languages" items={p.programmingLanguages} />
        <List title="Expected learning outcomes" items={p.learningOutcomes} />
        <List title="Features" items={p.features} />
        <List title="Modules" items={p.modules} />
        <List title="Software requirements" items={p.software} />
        <List title="Hardware requirements" items={p.hardware} />
      </div>

      {!!p.documentation?.length && <section className="container-x pb-20"><h2 className="mb-5 text-2xl">Project documentation</h2><ul className="grid gap-3 sm:grid-cols-2">{p.documentation.map((document, index) => <li key={`${document.url}-${index}`} className="rounded-xl border hairline bg-white p-4"><a className="font-medium text-cobalt underline-offset-4 hover:underline" href={document.url} target="_blank" rel="noopener noreferrer">{document.title}</a>{document.kind && <p className="mt-1 text-sm text-slate-soft">{document.kind}{document.sizeBytes ? ` · ${(document.sizeBytes / 1024 / 1024).toFixed(1)} MB` : ""}</p>}</li>)}</ul></section>}
      {p.modelUrl && <section className="container-x pb-20"><h2 className="mb-6 text-2xl">Interactive 3D model</h2><ModelStage url={p.modelUrl} label={p.title} poster={p.thumbnailUrl} /></section>}
      {!!p.gallery?.length && <section className="container-x pb-20"><h2 className="mb-6 text-2xl">Gallery</h2><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{p.gallery.map((g, i) => <figure key={i}><Photo src={g.url} alt={g.alt ?? `${p.title} image ${i + 1}`} className="rounded-2xl" />{g.caption && <figcaption className="mt-2 text-sm text-slate-soft">{g.caption}</figcaption>}</figure>)}</div></section>}
      {p.videoUrl && <section className="container-x pb-20"><h2 className="mb-6 text-2xl">Demonstration</h2><video controls preload="none" className="w-full rounded-2xl" src={p.videoUrl} /></section>}
      {!!p.faqs?.length && <section className="container-x pb-20"><h2 className="mb-6 text-2xl">Project FAQ</h2><div className="max-w-3xl"><FaqList faqs={p.faqs} /></div><JsonLd data={faqJsonLd(p.faqs)} /></section>}
      {related.length > 0 && <section className="container-x pb-20"><h2 className="mb-8 text-2xl">Related projects</h2><div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{related.map((x) => <ProjectCard key={x.slug} p={x} />)}</div></section>}
      <JsonLd data={{ "@context": "https://schema.org", "@type": "CreativeWork", name: p.title, description: p.abstract, url: abs(`/projects/${p.slug}`), ...(p.updatedAt ? { dateModified: p.updatedAt } : {}), keywords: p.technologies?.join(", ") }} />
    </>
  );
}
