"use client";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import ProjectArt from "@/components/ui/ProjectArt";
import { TRACKS } from "@/lib/catalogue";
import type { DiscoveryItem } from "@/lib/catalogue";

/** Tabbed browser of real catalogue projects by track (WAI-ARIA tabs pattern). */
export default function TrackExplorer({ items }: { items: DiscoveryItem[] }) {
  const tracks = Object.values(TRACKS).filter((t) => items.some((p) => p.track === t.key));
  const [active, setActive] = useState(tracks[0]?.key);
  const id = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = TRACKS[active ?? "other"];
  const list = items.filter((p) => p.track === active);

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const next = e.key === "ArrowDown" || e.key === "ArrowRight" ? i + 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tracks.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const n = (next + tracks.length) % tracks.length;
    setActive(tracks[n].key);
    tabRefs.current[n]?.focus();
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[19rem_1fr] lg:gap-10 [&>*]:min-w-0">
      <div role="tablist" aria-label="Project tracks" aria-orientation="vertical" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
        {tracks.map((t, i) => {
          const count = items.filter((p) => p.track === t.key).length;
          const sel = t.key === active;
          return (
            <button key={t.key} ref={(el) => { tabRefs.current[i] = el; }} role="tab" id={`${id}-tab-${t.key}`} aria-selected={sel} aria-controls={`${id}-panel`} tabIndex={sel ? 0 : -1}
              onClick={() => setActive(t.key)} onKeyDown={(e) => onKey(e, i)}
              className={`flex min-h-12 shrink-0 items-center gap-3 rounded-xl border px-4 text-left transition-colors lg:w-full ${sel ? "border-ink bg-ink text-white" : "border-line bg-card hover:border-line-strong"}`}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.color }} aria-hidden />
              <span className="flex-1 whitespace-nowrap font-semibold">{t.label}</span>
              <span className={`t-meta ${sel ? "text-white/70" : "text-muted"}`}>{count} {count === 1 ? "project" : "projects"}</span>
            </button>
          );
        })}
      </div>

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${active}`} className="min-h-[22rem]">
        <AnimatePresence mode="wait">
          <motion.ul key={active} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {list.slice(0, 6).map((p) => (
              <li key={p.slug}>
                <Link href={`/projects/${p.slug}`} className="group flex h-full gap-4 rounded-2xl border border-line bg-card p-3 transition-colors hover:border-ink">
                  <ProjectArt slug={p.slug} category={p.category} className="aspect-square w-20 shrink-0 rounded-xl" label="" />
                  <span className="min-w-0 py-1">
                    <span className="block font-display font-semibold leading-snug group-hover:underline group-hover:underline-offset-4">{p.title}</span>
                    <span className="t-meta mt-1.5 block truncate text-muted">{p.technologies.slice(0, 3).join(" · ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </motion.ul>
        </AnimatePresence>
        <Link href={`/projects?track=${active}`} className="link mt-5 inline-flex min-h-11 items-center">
          See all {current.label} projects →
        </Link>
      </div>
    </div>
  );
}
