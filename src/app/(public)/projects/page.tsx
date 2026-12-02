import Link from "next/link";
import { Breadcrumbs, Empty, PageHero, Unavailable } from "@/components/ui/Bits";
import ProjectCard from "@/components/projects/ProjectCard";
import ProjectDiscovery from "@/components/projects/ProjectDiscovery";
import { listBranches, listDegrees, listDomains, listProjectTypes, listProjects, listTechnologies } from "@/lib/api/services";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Engineering Project Discovery", description: "Find published engineering projects by branch, domain, technology and project type, or explore source-backed topic ideas.", path: "/projects" });

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = { q: one(sp.q), category: one(sp.category), branch: one(sp.branch), degree: one(sp.degree), technology: one(sp.technology), type: one(sp.type), sort: one(sp.sort), page: Number(one(sp.page) ?? 1) || 1 };
  const [res, domains, branches, degrees, types, techs] = await Promise.all([listProjects({ ...q, pageSize: 12 }, 30), listDomains(), listBranches(), listDegrees(), listProjectTypes(), listTechnologies()]);

  const href = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ ...q, page: undefined, ...over }).forEach(([k, v]) => v && p.set(k, String(v)));
    return `/projects?${p.toString()}`;
  };
  const active = Object.entries(q).filter(([k, v]) => v && k !== "page" && k !== "sort");

  const Select = ({ name, label, opts, prefix }: { name: string; label: string; opts: { slug: string; name: string }[]; prefix: string }) => (
    <div><label className="label" htmlFor={`f-${prefix}-${name}`}>{label}</label>
      <select id={`f-${prefix}-${name}`} name={name} defaultValue={(q as Record<string, unknown>)[name] as string ?? ""} className="field !min-h-11"><option value="">All</option>{opts.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}</select></div>
  );

  const FilterForm = ({ prefix }: { prefix: string }) => (
    <form method="get" className="space-y-4 rounded-2xl border hairline bg-ivory p-5 lg:sticky lg:top-24">
      <div><label className="label" htmlFor={`f-${prefix}-q`}>Search project records</label><input id={`f-${prefix}-q`} name="q" type="search" defaultValue={q.q ?? ""} placeholder="Title, category or technology" className="field !min-h-11" /></div>
      <Select prefix={prefix} name="category" label="Domain" opts={domains.ok ? domains.data : []} />
      <Select prefix={prefix} name="branch" label="Branch" opts={branches.ok ? branches.data : []} />
      <Select prefix={prefix} name="degree" label="Degree" opts={degrees.ok ? degrees.data : []} />
      <Select prefix={prefix} name="type" label="Project type" opts={types.ok ? types.data : []} />
      <Select prefix={prefix} name="technology" label="Technology" opts={techs.ok ? techs.data.map((t) => ({ slug: t.slug ?? t.name, name: t.name })) : []} />
      <div><label className="label" htmlFor={`f-${prefix}-sort`}>Sort</label>
        <select id={`f-${prefix}-sort`} name="sort" defaultValue={q.sort ?? ""} className="field !min-h-11"><option value="">Relevance</option><option value="newest">Recently added</option><option value="featured">Featured</option></select></div>
      <button className="btn btn-dark w-full">Apply filters</button>
      {active.length > 0 && <Link href="/projects" className="block text-center text-sm underline">Clear all</Link>}
    </form>
  );

  const total = res.ok ? res.data.total : 0;
  const pages = res.ok ? Math.max(1, Math.ceil(res.data.total / res.data.pageSize)) : 1;

  return (
    <>
      <Breadcrumbs items={[{ name: "Projects", path: "/projects" }]} />
      <PageHero eyebrow="Project discovery" title="Find the Right Project for Your Engineering Journey." lead="Explore published project records by branch, domain, technology and project type. Looking for an idea from the supplied topic lists? Every source title has its own searchable catalogue." />
      <ProjectDiscovery branches={branches.ok ? branches.data : []} domains={domains.ok ? domains.data : []} technologies={techs.ok ? techs.data : []} query={q.q ?? ""} />
      <div className="container-x grid gap-10 pb-10 lg:grid-cols-[17rem_1fr]">
        <aside aria-label="Filters">
          <details className="mb-6 rounded-2xl border hairline bg-ivory lg:hidden">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-5 font-medium">Filter project records <span aria-hidden className="font-mono text-cobalt">+</span></summary>
            <div className="border-t hairline p-3"><FilterForm prefix="mobile" /></div>
          </details>
          <div className="hidden lg:block"><FilterForm prefix="desktop" /></div>
        </aside>

        <section aria-live="polite">
          {!res.ok ? <Unavailable what="The project catalogue" /> : res.data.items.length === 0 ? (
            <Empty title="No published projects match these filters.">
              <Link className="underline" href="/projects">Reset the search</Link>
              {q.q && <span> · <Link className="underline" href={`/project-topics?q=${encodeURIComponent(q.q)}`}>Search the supplied topic lists for “{q.q}”</Link></span>}
            </Empty>
          ) : (
            <>
              <p className="mb-6 text-sm text-slate-soft">{total} project{total === 1 ? "" : "s"}{q.q ? ` for “${q.q}”` : ""}</p>
              <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 xl:grid-cols-3">{res.data.items.map((p) => <ProjectCard key={p.slug} p={p} />)}</div>
              {pages > 1 && (
                <nav aria-label="Pagination" className="mt-14 flex items-center justify-between">
                  {q.page > 1 ? <Link className="btn btn-ghost" href={href({ page: String(q.page - 1) })}>← Previous</Link> : <span />}
                  <span className="text-sm text-slate-soft">Page {q.page} of {pages}</span>
                  {q.page < pages ? <Link className="btn btn-ghost" href={href({ page: String(q.page + 1) })}>Next →</Link> : <span />}
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
