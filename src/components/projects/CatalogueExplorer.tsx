"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import ExploreProjects, { type ExploreState } from "@/components/projects/ExploreProjects";
import LockedCatalogue, { type Preview } from "@/components/access/LockedCatalogue";
import { useCatalogueAccess, useCatalogueItems } from "@/components/access/CatalogueAccess";
import { TRACKS } from "@/lib/catalogue";
import { track } from "@/lib/analytics";

/**
 * /projects (every domain page, e.g. /projects?track=iot).
 * Locked: the domain's real count, a domain switcher and blurred placeholders; the short form opens once on arrival.
 * Unlocked: the full explorer with search, filters, compare and save, over the records the visitor's session can read.
 */
export default function CatalogueExplorer({ initial, scopeCount, domainCounts, previews, label, domain }: {
  initial: ExploreState; scopeCount: number; domainCounts: Record<string, number>; previews: Preview[]; label: string; domain?: string;
}) {
  const { status, openUnlock } = useCatalogueAccess();
  const { items, state, retry } = useCatalogueItems();
  const prompted = useRef(false);

  // Which categories are popular (counted only for visitors who accepted analytics; no personal data).
  const viewed = initial.track.length === 1 ? initial.track[0] : undefined;
  useEffect(() => { if (viewed && TRACKS[viewed]) track("category_view", viewed); }, [viewed]);

  // Compulsory: arriving on a locked list opens the short form once. Closing it leaves the locked list and its button.
  useEffect(() => {
    if (status === "locked" && !prompted.current) { prompted.current = true; openUnlock(domain); }
  }, [status, openUnlock, domain]);

  if (state === "ready" && items) return <ExploreProjects items={items} initial={initial} apiOk />;

  const active = new Set(initial.track);
  return (
    <section className="container-x pb-20" aria-labelledby="locked-h">
      <h2 id="locked-h" className="sr-only">{label}</h2>
      <nav aria-label="Domains" className="-mx-1 mb-8 overflow-x-auto px-1 pb-1">
        <ul className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
          <li><Link href="/projects" className="chip" aria-current={!active.size ? "page" : undefined}>All domains<span className="t-meta text-muted">{Object.values(domainCounts).reduce((a, b) => a + b, 0)}</span></Link></li>
          {Object.values(TRACKS).filter((t) => (domainCounts[t.key] ?? 0) > 0).map((t) => (
            <li key={t.key}>
              <Link href={`/projects?track=${t.key}`} className="chip" aria-current={active.size === 1 && active.has(t.key) ? "page" : undefined}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} aria-hidden />{t.label}<span className="t-meta text-muted">{domainCounts[t.key]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {state === "error"
        ? <div role="status" className="rounded-2xl border border-line bg-card p-6"><p className="font-semibold">The project list couldn&rsquo;t be loaded.</p><button type="button" className="btn btn-ghost btn-sm mt-3" onClick={retry}>Try again</button></div>
        : state === "loading"
          ? <ul aria-busy="true" aria-label="Loading projects" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <li key={i} className="sheet h-72 animate-pulse" />)}</ul>
          : <LockedCatalogue count={scopeCount} label={label} domain={domain} previews={previews} />}
    </section>
  );
}
