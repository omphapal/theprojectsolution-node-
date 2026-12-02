import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProjectCard from "@/components/projects/ProjectCard";
import { Breadcrumbs, Empty, PageHero, Unavailable } from "@/components/ui/Bits";
import { listProjects, listTechnologies } from "@/lib/api/services";
import { meta } from "@/lib/seo";
import { slugify } from "@/lib/site";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const result = await listTechnologies();
  const item = result.ok ? result.data.find((technology) => technology.slug === slug || slugify(technology.name) === slug) : undefined;
  return meta({ title: item ? `${item.name} Projects` : "Project Technology", description: item ? `Browse published project records tagged with ${item.name}.` : "Browse technology-tagged project records.", path: `/technologies/${slug}`, noindex: !result.ok || !item });
}

export default async function TechnologyDetailPage({ params }: Params) {
  const { slug } = await params;
  const taxonomy = await listTechnologies();
  const item = taxonomy.ok ? taxonomy.data.find((technology) => technology.slug === slug || slugify(technology.name) === slug) : undefined;
  if (taxonomy.ok && !item) notFound();
  const label = item?.name ?? slug.replace(/-/g, " ");
  const technologyFilter = item?.slug || slugify(label);
  const projects = await listProjects({ technology: technologyFilter, pageSize: 12 });

  return (
    <>
      <Breadcrumbs items={[{ name: "Technologies", path: "/technologies" }, { name: label, path: `/technologies/${slug}` }]} />
      <PageHero eyebrow="Technology projects" title={`${label} projects`} lead={item?.description ?? `Published project records tagged with ${label}. Project requirements and available details depend on each record.`} />
      <section className="container-x pb-16" aria-live="polite">
        {!taxonomy.ok ? <Unavailable what="Technology details" /> : !projects.ok ? <Unavailable what="Published projects" /> : projects.data.items.length === 0 ? (
          <Empty title={`No published projects are tagged ${label} yet.`}><Link href="/project-topics" className="underline">Browse source-backed topic ideas</Link></Empty>
        ) : (
          <>
            <p className="mb-6 text-sm text-slate-soft">{projects.data.total} published project record{projects.data.total === 1 ? "" : "s"}</p>
            <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 xl:grid-cols-3">{projects.data.items.map((project) => <ProjectCard key={project.slug} p={project} />)}</div>
            {projects.data.total > projects.data.items.length && <p className="mt-10"><Link className="btn btn-dark" href={`/projects?technology=${encodeURIComponent(technologyFilter)}`}>See all {projects.data.total} records</Link></p>}
          </>
        )}
      </section>
    </>
  );
}
