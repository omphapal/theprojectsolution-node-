import Link from "next/link";
import Photo from "@/components/ui/Photo";
import ProjectCard from "@/components/projects/ProjectCard";
import { Breadcrumbs, Empty, PageHero, Unavailable } from "@/components/ui/Bits";
import { listProjects, listTaxonomy } from "@/lib/api/services";

type Kind = { base: "domains" | "branches"; path: string; label: string; filter: "category" | "branch" };

function photoSlot(name: string) {
  if (/robot|automation/i.test(name)) return "domains/robotics";
  if (/iot|embedded|electronics|instrumentation|electrical/i.test(name)) return "domains/embedded-systems";
  if (/ai|machine|data|computer|software|it/i.test(name)) return "domains/artificial-intelligence";
  return "home/engineering-lab";
}

export async function TaxonomyIndex({ kind }: { kind: Kind }) {
  const r = await listTaxonomy(kind.path);
  return (
    <>
      <Breadcrumbs items={[{ name: kind.label, path: `/${kind.base}` }]} />
      <PageHero eyebrow={kind.label} title={kind.base === "domains" ? "Project domains" : "Engineering branches"} lead="Choose an area to see its published projects." />
      <div className="container-x pb-12">
        {!r.ok ? <Unavailable what={kind.label} /> : r.data.length === 0 ? <Empty title={`No ${kind.label.toLowerCase()} have been published yet.`} /> : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {r.data.map((d) => (
              <li key={d.slug}>
                <Link href={`/${kind.base}/${d.slug}`} className="group block">
                  <div className="overflow-hidden rounded-2xl"><div className="transition-transform duration-700 group-hover:scale-105"><Photo src={d.imageUrl} slot={photoSlot(d.name)} alt={d.imageUrl ? d.name : `Illustrative editorial engineering photo accompanying the ${d.name} category`} subject={d.name} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" ratio="aspect-[16/10]" /></div></div>
                  <h2 className="mt-4 text-2xl group-hover:underline underline-offset-4">{d.name}</h2>
                  {d.description && <p className="mt-2 line-clamp-2 text-slate-soft">{d.description}</p>}
                  {typeof d.projectCount === "number" && <p className="mt-2 font-mono text-xs text-slate-soft">{d.projectCount} projects</p>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export async function TaxonomyDetail({ kind, slug }: { kind: Kind; slug: string }) {
  const [all, projects] = await Promise.all([listTaxonomy(kind.path), listProjects({ [kind.filter]: slug, pageSize: 12 })]);
  const item = all.ok ? all.data.find((d) => d.slug === slug) : undefined;
  return { item, node: (
    <>
      <Breadcrumbs items={[{ name: kind.label, path: `/${kind.base}` }, { name: item?.name ?? slug, path: `/${kind.base}/${slug}` }]} />
      <section className="container-x grid gap-8 py-8 md:grid-cols-[1fr_0.9fr] md:items-center md:py-12">
        <div>
          <p className="eyebrow mb-4">{kind.label}</p>
          <h1 className="h2 max-w-3xl !text-[clamp(2.2rem,5vw,4.2rem)]">{item?.name ?? slug}</h1>
          {item?.description && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-soft">{item.description}</p>}
          {!item?.description && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-soft">Browse published project records in this {kind.label.toLowerCase().slice(0, -1)}. Each listing shows only the information supplied with its project record.</p>}
        </div>
        <Photo src={item?.imageUrl} slot={photoSlot(item?.name ?? slug)} alt={item?.imageUrl ? item.name : `Illustrative editorial engineering photo accompanying the ${item?.name ?? slug} category`} subject={item?.name ?? slug} sizes="(min-width:768px) 45vw, 100vw" ratio="aspect-[16/10]" className="rounded-3xl" />
      </section>
      <div className="container-x pb-12">
        {!projects.ok ? <Unavailable what="Projects" /> : projects.data.items.length === 0 ? <Empty title="No published projects here yet." /> : (
          <>
            <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{projects.data.items.map((p) => <ProjectCard key={p.slug} p={p} />)}</div>
            {projects.data.total > projects.data.items.length && <p className="mt-12"><Link className="btn btn-dark" href={`/projects?${kind.filter}=${slug}`}>See all {projects.data.total} projects</Link></p>}
          </>
        )}
      </div>
    </>
  ) };
}
