"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useId } from "react";
import { SlidersHorizontal, X, Search } from "lucide-react";
import ProjectCard from "@/components/projects/ProjectCard";
import CompareTray from "@/components/projects/CompareTray";
import { TRACKS, type DiscoveryItem } from "@/lib/catalogue";
import { TECH } from "@/lib/tech";

export type ExploreState = { q: string; track: string[]; branch: string[]; tech: string[]; build: "" | "software" | "hardware"; sort: "default" | "az" | "lean" | "features" };

const SORTS: { v: ExploreState["sort"]; label: string }[] = [
  { v: "default", label: "Catalogue order" },
  { v: "az", label: "Title A–Z" },
  { v: "lean", label: "Fewest technologies first" },
  { v: "features", label: "Most listed features" },
];
const PAGE = 12;

function haystack(p: DiscoveryItem) {
  return [p.title, p.abstract, p.category, p.branch, ...p.technologies, ...p.features].join(" ").toLowerCase();
}

/** A query word can match text, or a technology by name (e.g. "esp32", "ml"). */
function matches(p: DiscoveryItem, words: string[], hay: string) {
  return words.every((w) => hay.includes(w) || TECH.some((t) => p.techSlugs.includes(t.slug) && (t.slug.includes(w) || t.name.toLowerCase().includes(w))) || (w === "ml" && p.track === "ai-ml") || (w === "ai" && p.track === "ai-ml"));
}

export default function ExploreProjects({ items, initial, apiOk }: { items: DiscoveryItem[]; initial: ExploreState; apiOk: boolean }) {
  const [s, setS] = useState<ExploreState>(initial);
  const [shown, setShown] = useState(PAGE);
  const [panel, setPanel] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const sugId = useId();
  const resultsRef = useRef<HTMLHeadingElement>(null);

  // Keep the URL shareable without a navigation.
  useEffect(() => {
    const p = new URLSearchParams();
    if (s.q) p.set("q", s.q);
    s.track.forEach((v) => p.append("track", v));
    s.branch.forEach((v) => p.append("branch", v));
    s.tech.forEach((v) => p.append("tech", v));
    if (s.build) p.set("build", s.build);
    if (s.sort !== "default") p.set("sort", s.sort);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `/projects?${qs}` : "/projects");
  }, [s]);

  const indexed = useMemo(() => items.map((p) => ({ p, hay: haystack(p) })), [items]);
  const branches = useMemo(() => [...new Set(items.map((p) => p.branch).filter(Boolean) as string[])], [items]);
  const techOptions = useMemo(() => TECH.filter((t) => items.some((p) => p.techSlugs.includes(t.slug))), [items]);
  const tracks = useMemo(() => Object.values(TRACKS).filter((t) => items.some((p) => p.track === t.key)), [items]);

  const filtered = useMemo(() => {
    const words = s.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const out = indexed.filter(({ p, hay }) =>
      (!words.length || matches(p, words, hay)) &&
      (!s.track.length || s.track.includes(p.track)) &&
      (!s.branch.length || (p.branch && s.branch.includes(p.branch))) &&
      (!s.tech.length || s.tech.every((t) => p.techSlugs.includes(t))) &&
      (!s.build || (s.build === "hardware") === p.hardware),
    ).map((x) => x.p);
    if (s.sort === "az") out.sort((a, b) => a.title.localeCompare(b.title));
    if (s.sort === "lean") out.sort((a, b) => a.technologies.length - b.technologies.length || a.order - b.order);
    if (s.sort === "features") out.sort((a, b) => b.features.length - a.features.length || a.order - b.order);
    return out;
  }, [indexed, s]);

  const suggestions = useMemo(() => {
    const q = s.q.toLowerCase().trim();
    if (q.length < 2) return [];
    const techs = TECH.filter((t) => t.name.toLowerCase().includes(q) || t.slug.includes(q)).slice(0, 3).map((t) => ({ kind: "Technology", label: t.name, act: () => update({ tech: [...new Set([...s.tech, t.slug])], q: "" }) }));
    const projects = items.filter((p) => p.title.toLowerCase().includes(q)).slice(0, 5).map((p) => ({ kind: "Project", label: p.title, href: `/projects/${p.slug}` }));
    return [...techs, ...projects] as { kind: string; label: string; act?: () => void; href?: string }[];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.q, s.tech, items]);

  function update(patch: Partial<ExploreState>) { setS((cur) => ({ ...cur, ...patch })); setShown(PAGE); }
  const toggleIn = (key: "track" | "branch" | "tech", v: string) => update({ [key]: s[key].includes(v) ? s[key].filter((x) => x !== v) : [...s[key], v] } as Partial<ExploreState>);
  const activeCount = s.track.length + s.branch.length + s.tech.length + (s.build ? 1 : 0);
  const clearAll = () => update({ q: "", track: [], branch: [], tech: [], build: "" });

  const Filters = (
    <div className="space-y-7">
      <fieldset>
        <legend className="t-meta mb-3 text-muted">Track</legend>
        <div className="flex flex-wrap gap-2">
          {tracks.map((t) => (
            <button key={t.key} type="button" className="chip" aria-pressed={s.track.includes(t.key)} onClick={() => toggleIn("track", t.key)}>
              <span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{t.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="t-meta mb-3 text-muted">Build type</legend>
        <div className="flex flex-wrap gap-2">
          {([["", "Any"], ["software", "Software only"], ["hardware", "Hardware + software"]] as const).map(([v, l]) => (
            <button key={v} type="button" className="chip" aria-pressed={s.build === v} onClick={() => update({ build: v })}>{l}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="t-meta mb-3 text-muted">Branch</legend>
        <div className="flex flex-wrap gap-2">
          {branches.map((b) => <button key={b} type="button" className="chip" aria-pressed={s.branch.includes(b)} onClick={() => toggleIn("branch", b)}>{b}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="t-meta mb-3 text-muted">Technology <span className="normal-case">(projects must use all selected)</span></legend>
        <div className="flex flex-wrap gap-2">
          {techOptions.map((t) => <button key={t.slug} type="button" className="chip !min-h-9 !text-[0.82rem]" aria-pressed={s.tech.includes(t.slug)} onClick={() => toggleIn("tech", t.slug)}>{t.name}</button>)}
        </div>
      </fieldset>
    </div>
  );

  return (
    <div className="container-x pb-24">
      {/* Search + sort bar */}
      <div className="glass-light sticky top-[calc(var(--header-h)+0.25rem)] z-30 mb-8 !rounded-2xl px-3 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-64">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <label htmlFor="explore-q" className="sr-only">Search projects</label>
            <input id="explore-q" type="search" value={s.q} onChange={(e) => { update({ q: e.target.value }); setSuggest(true); }}
              onFocus={() => setSuggest(true)} onBlur={() => setTimeout(() => setSuggest(false), 150)}
              onKeyDown={(e) => { if (e.key === "Escape") setSuggest(false); if (e.key === "Enter") { setSuggest(false); resultsRef.current?.focus(); } }}
              placeholder="Search title, technology, feature…" autoComplete="off" aria-describedby={`${sugId}-hint`}
              className="field !min-h-12 !pl-10" />
            <span id={`${sugId}-hint`} className="sr-only">Results update as you type.</span>
            {suggest && suggestions.length > 0 && (
              <ul className="sheet absolute inset-x-0 top-full z-40 mt-2 overflow-hidden p-1.5" aria-label="Suggestions">
                {suggestions.map((x) => (
                  <li key={x.kind + x.label}>
                    {x.href ? (
                      <Link href={x.href} className="flex min-h-11 items-center gap-3 rounded-lg px-3 hover:bg-plum-soft"><span className="t-meta w-20 text-muted">{x.kind}</span>{x.label}</Link>
                    ) : (
                      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { x.act?.(); setSuggest(false); }} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-plum-soft">
                        <span className="t-meta w-20 text-muted">{x.kind}</span>Filter by <strong>{x.label}</strong>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label htmlFor="explore-sort" className="sr-only">Sort</label>
          <select id="explore-sort" value={s.sort} onChange={(e) => update({ sort: e.target.value as ExploreState["sort"] })} className="field !min-h-12 !w-auto">
            {SORTS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
          </select>
          <button type="button" onClick={() => setPanel(true)} className="btn btn-ghost !min-h-12 lg:hidden" aria-expanded={panel} aria-controls="filter-panel">
            <SlidersHorizontal size={17} aria-hidden /> Filters{activeCount ? ` (${activeCount})` : ""}
          </button>
        </div>
      </div>

      <div className="grid gap-10 lg:grid-cols-[18rem_1fr]">
        <aside aria-label="Filters" className="hidden lg:block">
          <div className="sticky top-[calc(var(--header-h)+6.5rem)]">{Filters}</div>
        </aside>

        {panel && (
          <div className="fixed inset-0 z-[65] lg:hidden" role="dialog" aria-modal="true" aria-label="Filters" id="filter-panel">
            <div className="absolute inset-0 bg-ink/45" onClick={() => setPanel(false)} aria-hidden />
            <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-paper p-5 pb-8">
              <div className="mb-5 flex items-center justify-between">
                <p className="font-display text-xl font-bold">Filters</p>
                <button type="button" onClick={() => setPanel(false)} aria-label="Close filters" className="grid h-11 w-11 place-items-center rounded-xl border border-line-strong bg-card"><X size={18} /></button>
              </div>
              {Filters}
              <div className="sticky bottom-0 mt-6 flex gap-2 bg-paper pt-3">
                <button type="button" className="btn btn-ghost flex-1" onClick={clearAll}>Clear</button>
                <button type="button" className="btn btn-primary flex-[2]" onClick={() => setPanel(false)}>Show {filtered.length} project{filtered.length === 1 ? "" : "s"}</button>
              </div>
            </div>
          </div>
        )}

        <section aria-labelledby="results-heading">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <h2 id="results-heading" ref={resultsRef} tabIndex={-1} className="mr-2 font-display text-lg font-semibold outline-none" aria-live="polite">
              {filtered.length} of {items.length} project{items.length === 1 ? "" : "s"}
            </h2>
            {s.track.map((v) => <Pill key={v} onClear={() => toggleIn("track", v)}>{TRACKS[v]?.label ?? v}</Pill>)}
            {s.branch.map((v) => <Pill key={v} onClear={() => toggleIn("branch", v)}>{v}</Pill>)}
            {s.tech.map((v) => <Pill key={v} onClear={() => toggleIn("tech", v)}>{TECH.find((t) => t.slug === v)?.name ?? v}</Pill>)}
            {s.build && <Pill onClear={() => update({ build: "" })}>{s.build === "hardware" ? "Hardware + software" : "Software only"}</Pill>}
            {(activeCount > 0 || s.q) && <button type="button" onClick={clearAll} className="link ml-1 min-h-9 text-sm">Clear all</button>}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong bg-card p-8 md:p-10">
              <p className="font-display text-xl font-semibold">No catalogue project matches {s.q ? <>“{s.q}”</> : "these filters"}.</p>
              <p className="mt-2 text-ink-2">The catalogue is curated, so a narrow search can come up empty. Try one of these:</p>
              <ul className="mt-5 flex flex-wrap gap-2">
                {activeCount > 0 && <li><button type="button" onClick={() => update({ track: [], branch: [], tech: [], build: "" })} className="btn btn-ghost btn-sm">Remove filters</button></li>}
                {s.q && <li><Link href={`/project-topics?q=${encodeURIComponent(s.q)}`} className="btn btn-ghost btn-sm">Search 668 topic ideas for “{s.q}”</Link></li>}
                <li><Link href="/finder" className="btn btn-ghost btn-sm">Use the Project Finder</Link></li>
                <li><Link href="/custom-project" className="btn btn-primary btn-sm">Request this as a custom project</Link></li>
              </ul>
            </div>
          ) : (
            <>
              <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.slice(0, shown).map((p, i) => {
                  // Unfiltered catalogue opens with one large feature card for rhythm.
                  const feature = i === 0 && !s.q && activeCount === 0 && s.sort === "default";
                  return <li key={p.slug} className={feature ? "sm:col-span-2" : ""}><ProjectCard p={p} variant={feature ? "feature" : "default"} /></li>;
                })}
              </ul>
              {shown < filtered.length && (
                <div className="mt-10 text-center">
                  <button type="button" className="btn btn-ghost" onClick={() => setShown((n) => n + PAGE)}>Show more ({filtered.length - shown} left)</button>
                </div>
              )}
            </>
          )}
          {!apiOk && <p className="mt-10 text-sm text-muted">Showing the published website catalogue. Newly added projects from the database will appear here when the project service is reachable.</p>}
        </section>
      </div>
      <CompareTray items={items} />
    </div>
  );
}

function Pill({ children, onClear }: { children: React.ReactNode; onClear: () => void }) {
  return (
    <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-ink py-1 pl-3 pr-1 text-sm text-white">
      {children}
      <button type="button" onClick={onClear} aria-label={`Remove filter ${typeof children === "string" ? children : ""}`} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/15"><X size={14} /></button>
    </span>
  );
}
