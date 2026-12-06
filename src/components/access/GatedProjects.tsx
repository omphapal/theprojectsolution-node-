"use client";
import Link from "next/link";
import { Cpu } from "lucide-react";
import ProjectCard from "@/components/projects/ProjectCard";
import ProjectVisual from "@/components/projects/ProjectVisual";
import LockedCatalogue, { type Preview } from "@/components/access/LockedCatalogue";
import { useCatalogueItems } from "@/components/access/CatalogueAccess";
import { inScope, themeName, type DiscoveryItem, type Scope } from "@/lib/catalogue";

/**
 * A project list that only shows names once the catalogue is unlocked.
 * The server passes the real count and placeholder art; the readable records come from the visitor's own session.
 *
 * Selection, in order of precedence: an explicit list of slugs, projects related to one project, or a scope filter.
 */
export type Related = { slug: string; domain: string; themes: string[]; technologies: string[] };

function pick(items: DiscoveryItem[], { slugs, related, scope, limit }: { slugs?: string[]; related?: Related; scope?: Scope; limit: number }) {
  if (slugs?.length) return slugs.map((s) => items.find((p) => p.slug === s)).filter((p): p is DiscoveryItem => !!p).slice(0, limit);
  if (related) {
    return items.filter((x) => x.slug !== related.slug)
      .map((x) => ({ x, score: (x.domain === related.domain ? 3 : 0) + (x.secondaryDomains.includes(related.domain) ? 1 : 0) + x.themes.filter((th) => related.themes.includes(th)).length * 2 + x.technologies.filter((a) => related.technologies.includes(a)).length + (x.kind === "detailed" ? 1 : 0) }))
      .filter((r) => r.score > 2).sort((a, b) => b.score - a.score).slice(0, limit).map((r) => r.x);
  }
  return items.filter((p) => inScope(p, scope ?? {})).slice(0, limit);
}

export default function GatedProjects({ count, label, domain, previews, slugs, related, scope, limit = 6, layout = "grid", moreHref, moreLabel }: {
  count: number; label: string; domain?: string; previews: Preview[]; slugs?: string[]; related?: Related; scope?: Scope; limit?: number;
  layout?: "grid" | "bento" | "dark"; moreHref?: string; moreLabel?: string;
}) {
  const { items, state, retry } = useCatalogueItems();
  const dark = layout === "dark";

  if (state === "locked") return <LockedCatalogue count={count} label={label} domain={domain} previews={previews} tone={dark ? "dark" : "light"} cols={dark ? 2 : 3} />;
  if (state === "error") {
    return (
      <div role="status" className={`rounded-2xl border p-6 ${dark ? "border-white/15 text-white" : "border-line bg-card"}`}>
        <p className="font-semibold">The project list couldn&rsquo;t be loaded.</p>
        <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={retry}>Try again</button>
      </div>
    );
  }
  if (state === "loading" || !items) {
    return <ul aria-busy="true" aria-label="Loading projects" className={`grid gap-4 ${dark ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>{previews.slice(0, dark ? 4 : 6).map((_, i) => <li key={i} className={`h-72 animate-pulse rounded-[20px] ${dark ? "bg-white/[.06]" : "sheet"}`} />)}</ul>;
  }

  const list = pick(items, { slugs, related, scope, limit });
  if (!list.length) return null;
  const more = moreHref ? <Link href={moreHref} className={`btn ${dark ? "btn-glass" : "btn-ghost"} mt-6`}>{moreLabel ?? "See all"}</Link> : null;

  if (layout === "dark") {
    return (
      <div data-gated tabIndex={-1} className="outline-none">
        <ul className="grid min-w-0 gap-3 sm:grid-cols-2">
          {list.map((p, i) => (
            <li key={p.slug} className="min-w-0">
              <Link href={`/projects/${p.slug}`} data-gated-focus={i === 0 ? "" : undefined} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-white/12 bg-white/[.04] transition-colors hover:border-white/50">
                <span className="relative block aspect-[16/9] overflow-hidden"><ProjectVisual slug={p.slug} domain={p.domain} visual={p.visual} tone="dark" /></span>
                <span className="flex flex-1 flex-col p-4">
                  <span className="t-meta text-white/55">{p.kind === "topic" ? "Project idea" : "Full project"}{p.themes[0] ? ` · ${themeName(p.themes[0])}` : ""}</span>
                  <span className="mt-1.5 font-semibold leading-snug [overflow-wrap:anywhere] group-hover:underline">{p.title}</span>
                  {p.technologies.length > 0 && <span className="t-meta mt-auto flex items-center gap-1.5 pt-3 text-white/55"><Cpu size={13} aria-hidden />{p.technologies.slice(0, 3).join(" · ")}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {more}
      </div>
    );
  }

  if (layout === "bento") {
    return (
      <div data-gated tabIndex={-1} className="outline-none">
        <span data-gated-focus tabIndex={-1} className="sr-only">Featured projects, unlocked</span>
        <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12">
          {list.map((p, i) => (
            <li key={p.slug} className={i === 0 ? "md:col-span-2 lg:col-span-7 lg:row-span-2" : i < 3 ? "lg:col-span-5" : "lg:col-span-4"}>
              {i === 0 ? <ProjectCard p={p} variant="feature" /> : i < 3 ? <ProjectCard p={p} variant="split" /> : <ProjectCard p={p} />}
            </li>
          ))}
        </ul>
        {more}
      </div>
    );
  }

  return (
    <div data-gated tabIndex={-1} className="outline-none">
      <span data-gated-focus tabIndex={-1} className="sr-only">{label}, unlocked</span>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((x) => <li key={x.slug} className="min-w-0"><ProjectCard p={x} /></li>)}</ul>
      {more}
    </div>
  );
}
