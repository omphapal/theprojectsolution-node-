import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Check } from "lucide-react";
import Photo from "@/components/ui/Photo";
import { Breadcrumbs } from "@/components/ui/Bits";
import ProjectCard from "@/components/projects/ProjectCard";
import { SERVICES, PROCESS } from "@/lib/site";
import { listProjects } from "@/lib/api/services";
import { meta } from "@/lib/seo";

export function generateStaticParams() { return SERVICES.map((s) => ({ slug: s.slug })); }
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const s = SERVICES.find((x) => x.slug === slug);
  return s ? meta({ title: s.title, description: s.summary, path: `/services/${s.slug}` }) : {};
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = SERVICES.find((x) => x.slug === slug);
  if (!s) notFound();
  const examples = await listProjects({ q: s.tech[0], pageSize: 3 });
  const related = SERVICES.filter((x) => x.slug !== s.slug).slice(0, 3);
  return (
    <>
      <Breadcrumbs items={[{ name: "Services", path: "/services" }, { name: s.title, path: `/services/${s.slug}` }]} />
      <header className="container-x grid gap-10 py-12 lg:grid-cols-2 lg:items-center">
        <div>
          <p className="eyebrow">Service {s.n}</p>
          <h1 className="h2 mt-4 !text-[clamp(2.2rem,5vw,4rem)]">{s.title}</h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-soft">{s.summary}</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link href="/custom-project" className="btn btn-primary">Request Consultation</Link><Link href="/projects" className="btn btn-ghost">Browse Projects</Link></div>
        </div>
        <Photo slot={`services/${s.slug}`} alt={s.photo} subject={s.photo} sizes="(min-width:1024px) 45vw, 100vw" ratio="aspect-[4/3]" className="rounded-3xl" eager />
      </header>
      <div className="container-x grid gap-14 py-12 lg:grid-cols-2">
        <section><h2 className="text-2xl">What&rsquo;s covered</h2><ul className="mt-5 space-y-3">{s.benefits.map((b) => <li key={b} className="flex gap-3"><Check size={18} className="mt-1 shrink-0 text-cobalt" aria-hidden />{b}</li>)}</ul></section>
        <section><h2 className="text-2xl">Technologies</h2><ul className="mt-5 flex flex-wrap gap-2">{s.tech.map((t) => <li key={t} className="rounded-full border hairline px-4 py-1.5">{t}</li>)}</ul></section>
      </div>
      {examples.ok && examples.data.items.length > 0 && (
        <section className="container-x py-12"><h2 className="mb-8 text-2xl">Example projects</h2><div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{examples.data.items.map((p) => <ProjectCard key={p.slug} p={p} />)}</div></section>
      )}
      <section className="container-x py-12"><h2 className="text-2xl">How it works</h2><ol className="mt-6 grid gap-px overflow-hidden rounded-2xl border hairline bg-ink/10 sm:grid-cols-2 lg:grid-cols-3">{PROCESS.map(([n, t, d]) => <li key={n} className="bg-ivory p-6"><span className="font-mono text-xs text-signal">{n}</span><h3 className="mt-2 text-lg">{t}</h3><p className="mt-1 text-sm text-slate-soft">{d}</p></li>)}</ol></section>
      <section className="container-x py-12"><h2 className="text-2xl">Related services</h2><ul className="mt-5 grid gap-4 md:grid-cols-3">{related.map((r) => <li key={r.slug}><Link href={`/services/${r.slug}`} className="block rounded-2xl border hairline bg-ivory p-6 hover:border-ink"><span className="font-mono text-xs text-signal">{r.n}</span><p className="mt-2 text-lg font-medium">{r.title}</p></Link></li>)}</ul></section>
    </>
  );
}
