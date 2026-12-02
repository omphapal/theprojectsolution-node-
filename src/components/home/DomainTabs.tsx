"use client";
import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import type { Taxonomy } from "@/lib/api/types";
import { MOTION_TOKENS } from "@/lib/motion-tokens";
import Photo from "@/components/ui/Photo";

/** Editorial domain navigator: tabs on desktop, stacked list on mobile. Domains come from Spring Boot. */
export default function DomainTabs({ domains }: { domains: (Taxonomy & { placeholder?: boolean })[] }) {
  const [i, setI] = useState(0);
  const cur = domains[i];
  if (!cur) return null;
  const key = /robot/i.test(cur.name) ? "domains/robotics"
    : /embedded|iot|electronics|telecom|electrical|instrument/i.test(cur.name) ? "domains/embedded-systems"
    : /ai|machine|data/i.test(cur.name) ? "services/ai-machine-learning-projects"
    : /android|mobile/i.test(cur.name) ? "services/android-mobile-applications"
    : /computer|software|web|information|it/i.test(cur.name) ? "services/software-project-development"
    : "home/engineering-lab";
  return (
    <div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,20rem)_1fr]">
      <div role="tablist" aria-label="Engineering domains" aria-orientation="vertical" className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-0 lg:overflow-visible lg:pb-0">
        {domains.map((d, idx) => (
          <button key={d.slug} role="tab" id={`dt-${idx}`} aria-selected={idx === i} aria-controls="dt-panel" tabIndex={idx === i ? 0 : -1}
            onClick={() => setI(idx)}
            onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowRight") setI((idx + 1) % domains.length); if (e.key === "ArrowUp" || e.key === "ArrowLeft") setI((idx - 1 + domains.length) % domains.length); }}
            className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2.5 text-left text-[0.95rem] transition-colors lg:whitespace-normal lg:rounded-none lg:border-0 lg:border-b lg:px-0 lg:py-4 lg:text-xl ${idx === i ? "border-ink bg-ink text-white lg:bg-transparent lg:text-ink lg:font-semibold" : "hairline text-ink/60 hover:text-ink"}`}>
            <span className="mr-3 hidden font-mono text-xs text-slate-soft lg:inline">{String(idx + 1).padStart(2, "0")}</span>{d.name}
          </button>
        ))}
      </div>
      <div id="dt-panel" role="tabpanel" aria-labelledby={`dt-${i}`} className="min-h-[16rem]">
        <AnimatePresence mode="wait">
          <motion.div key={cur.slug} initial={{ opacity: 1, y: 0 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: MOTION_TOKENS.duration.standard, ease: MOTION_TOKENS.ease.standard }}
            className="overflow-hidden rounded-[2rem] border hairline bg-ivory shadow-[0_25px_80px_-52px_rgba(11,27,58,.5)]">
            <div className="domain-panel-photo"><Photo slot={key} alt={`Illustrative engineering image accompanying the ${cur.name} category`} subject={`Illustrative · ${cur.name}`} sizes="(min-width:1024px) 55vw, 100vw" ratio="aspect-[16/8]" /></div>
            <div className="p-6 md:p-9">
              <h3 className="text-3xl">{cur.name}</h3>
              {cur.description && <p className="mt-4 max-w-xl text-lg leading-relaxed text-slate-soft">{cur.description}</p>}
              {typeof cur.projectCount === "number" && <p className="mt-6 font-mono text-sm">{cur.projectCount} projects</p>}
              <Link href={cur.placeholder ? "/domains" : `/domains/${cur.slug}`} className="btn btn-dark mt-7">Explore domain</Link>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
