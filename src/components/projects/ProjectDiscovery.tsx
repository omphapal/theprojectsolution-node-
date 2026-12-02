import Link from "next/link";
import { Bot, Code2, Cpu, ArrowUpRight } from "lucide-react";
import type { Taxonomy, Technology } from "@/lib/api/types";
import { slugify } from "@/lib/site";
import topicIndex from "@/data/project-topics.json";

function CategoryIcon({ name }: { name: string }) {
  if (/robot|automation/i.test(name)) return <Bot size={19} aria-hidden />;
  if (/computer|software|IT|web|program/i.test(name)) return <Code2 size={19} aria-hidden />;
  return <Cpu size={19} aria-hidden />;
}

function TaxonomyList({ title, href, items }: { title: string; href: string; items: Taxonomy[] }) {
  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Link href={href} className="text-sm font-medium text-cobalt underline-offset-4 hover:underline">View all</Link>
      </div>
      {items.length ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {items.slice(0, 6).map((item) => (
            <li key={item.slug}>
              <Link href={`${href}/${item.slug}`} className="group flex min-h-16 items-center gap-3 border-b hairline py-3 transition-colors hover:text-cobalt">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-cobalt"> <CategoryIcon name={item.name} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{item.name}</span>
                  {typeof item.projectCount === "number" && <span className="mt-0.5 block font-mono text-[0.68rem] text-slate-soft">{item.projectCount} published projects</span>}
                </span>
                <ArrowUpRight size={16} className="shrink-0 text-slate-soft transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-slate-soft">No published categories are available right now.</p>}
    </section>
  );
}

export default function ProjectDiscovery({ branches, domains, technologies, query }: { branches: Taxonomy[]; domains: Taxonomy[]; technologies: Technology[]; query: string }) {
  const topicHref = `/project-topics${query ? `?q=${encodeURIComponent(query)}` : ""}`;
  return (
    <section className="container-x pb-12" aria-label="Browse projects by branch and technology">
      <div className="grid gap-10 rounded-3xl border hairline bg-ivory p-6 md:p-8 lg:grid-cols-2 lg:p-10">
        <TaxonomyList title="Browse by branch" href="/branches" items={branches} />
        <TaxonomyList title="Browse by domain" href="/domains" items={domains} />
        <section className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-lg font-semibold">Browse by technology</h2><p className="mt-1 text-sm text-slate-soft">Technology names are drawn from the published project taxonomy.</p></div>
            <Link href="/technologies" className="text-sm font-medium text-cobalt underline-offset-4 hover:underline">All technologies</Link>
          </div>
          {technologies.length ? <ul className="flex flex-wrap gap-2">{technologies.slice(0, 12).map((item) => {
            const slug = item.slug || slugify(item.name);
            return <li key={slug}><Link href={`/technologies/${slug}`} className="inline-flex min-h-10 items-center rounded-full border hairline bg-white px-4 text-sm transition-colors hover:border-cobalt hover:text-cobalt">{item.name}</Link></li>;
          })}</ul> : <p className="text-sm text-slate-soft">No published technologies are available right now.</p>}
        </section>
      </div>

      <Link href={topicHref} className="group mt-5 flex flex-col gap-4 border-b hairline py-5 sm:flex-row sm:items-center sm:justify-between">
        <span><span className="block text-lg font-semibold">Looking for a topic idea?</span><span className="mt-1 block text-sm text-slate-soft">Search {topicIndex.length.toLocaleString("en-IN")} distinct titles from the supplied project lists, with page and original entry references.</span></span>
        <span className="font-medium text-cobalt underline-offset-4 group-hover:underline">Open the source-backed topic bank ↗</span>
      </Link>
    </section>
  );
}
