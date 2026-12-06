"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowDown, ArrowUpRight, FolderKanban, Lightbulb } from "lucide-react";
import type { TechGroup } from "@/lib/tech";
import { MOTION_TOKENS } from "@/lib/motion-tokens";
import { CountUp, Reveal } from "@/components/fx/Motion";
import { GROUP_BLURB, GROUP_COLOR, GROUP_ICON, groupId, techIcon } from "./identity";

export type TechCardData = { slug: string; name: string; group: TechGroup; summary: string; projects: number; ideas: number };
type Group = { name: TechGroup; items: TechCardData[] };

const plural = (n: number, word: string) => `${word}${n === 1 ? "" : "s"}`;

export default function TechExplorer({ groups, totalProjects }: { groups: Group[]; totalProjects: number }) {
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <>
      <ExplorerHero count={count} groups={groups} totalProjects={totalProjects} />
      <CategoryNav groups={groups} />
      <div id="tech-groups" className="container-x space-y-16 pb-8 pt-10 md:space-y-20 md:pt-14">
        {groups.map((g) => <GroupSection key={g.name} group={g} />)}
      </div>
    </>
  );
}

function ExplorerHero({ count, groups, totalProjects }: { count: number; groups: Group[]; totalProjects: number }) {
  return (
    <header className="container-x pt-5">
      <div className="tech-hero stage grain on-dark relative isolate overflow-hidden rounded-[28px] px-5 py-12 sm:px-10 md:px-14 md:py-16 lg:py-20">
        {/* Slow drifting light (transform-only) behind a faint grid. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <span className="orb orb-a left-[-12%] top-[-30%] h-[28rem] w-[28rem] bg-[radial-gradient(closest-side,rgba(124,58,180,.55),transparent)]" />
          <span className="orb orb-b bottom-[-40%] right-[-10%] h-[30rem] w-[30rem] bg-[radial-gradient(closest-side,rgba(224,133,74,.28),transparent)]" />
          <span className="orb orb-c right-[30%] top-[10%] h-[18rem] w-[18rem] bg-[radial-gradient(closest-side,rgba(47,114,114,.35),transparent)]" />
          <div className="grid-floor absolute inset-0 opacity-70" />
        </div>

        <div className="grid items-center gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
          <div className="min-w-0">
            <p className="t-kicker enter text-white/65">Technology Explorer · {count} Technologies</p>
            <h1 className="t-h1 enter enter-1 mt-5 max-w-3xl">Understand the technology <span className="em">before you commit</span> to a project.</h1>
            <p className="t-lead enter enter-2 mt-6">Each page explains what the technology does, what you&rsquo;ll learn, what to install, what examiners ask, and which projects use it.</p>
            <dl className="enter enter-3 mt-8 grid max-w-md grid-cols-3 gap-3">
              <Stat label="Technologies" value={count} />
              <Stat label="Categories" value={groups.length} />
              <Stat label="Catalogue projects" value={totalProjects} />
            </dl>
            <div className="enter enter-4 mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#tech-groups" className="btn btn-lg bg-white text-ink transition-transform hover:bg-white/90 active:scale-[.98]">Start exploring <ArrowDown size={18} aria-hidden /></a>
              <Link href="/projects" className="btn btn-glass btn-lg active:scale-[.98]">Browse all projects</Link>
            </div>
          </div>

          {/* Category constellation: decorative, every category is also in the navigation below. */}
          <ul aria-hidden className="grid grid-cols-4 gap-2.5 sm:gap-3 lg:grid-cols-3">
            {groups.map((g, i) => {
              const Icon = GROUP_ICON[g.name];
              return (
                <li key={g.name} className={`tech-orbit enter ${i === 6 ? "col-span-1 lg:col-start-2" : ""}`} style={{ animationDelay: `${220 + i * 70}ms` }}>
                  <span className="tech-orbit-tile art-float glass flex aspect-square flex-col items-center justify-center gap-1.5 !rounded-2xl p-2 text-center"
                    style={{ animationDelay: `${i * -0.85}s`, "--tc": GROUP_COLOR[g.name] } as CSSProperties}>
                    <Icon className="tech-orbit-icon h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.7} />
                    <span className="line-clamp-2 text-[0.62rem] font-medium leading-tight text-white/75 sm:text-xs">{g.name}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </header>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-white/12 bg-white/[0.05] px-3 py-3 sm:px-4">
      <dt className="text-[0.7rem] leading-tight text-white/60 sm:text-xs">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl"><CountUp value={value} className="!text-left" /></dd>
    </div>
  );
}

/** Sticky, swipeable category bar. The pill follows the section in view; tapping a category scrolls to it. */
function CategoryNav({ groups }: { groups: Group[] }) {
  const [active, setActive] = useState<string>(groupId(groups[0].name));
  const scroller = useRef<HTMLUListElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const sections = groups.map((g) => document.getElementById(groupId(g.name))).filter((s): s is HTMLElement => !!s);
    // A thin band just below the sticky bars decides which section is "current".
    const io = new IntersectionObserver((entries) => {
      const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (hit) setActive(hit.target.id);
    }, { rootMargin: "-30% 0px -60% 0px" });
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [groups]);

  useEffect(() => {
    const list = scroller.current;
    const pill = list?.querySelector<HTMLElement>(`[data-group="${active}"]`);
    if (!list || !pill) return;
    // Scroll the bar sideways only (never the page) so the current category stays visible on phones.
    list.scrollTo({ left: pill.offsetLeft - (list.clientWidth - pill.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth" });
  }, [active, reduce]);

  return (
    <nav aria-label="Technology categories" className="sticky top-[var(--header-h)] z-30 mt-6 md:mt-8">
      <div className="container-x">
        <ul ref={scroller} className="no-scrollbar glass-light tech-nav flex gap-1 overflow-x-auto !rounded-full p-1.5 [scroll-padding-inline:1rem]">
          {groups.map((g) => {
            const id = groupId(g.name);
            const on = active === id;
            return (
              <li key={g.name} className="shrink-0">
                <a href={`#${id}`} data-group={id} aria-current={on ? "location" : undefined} onClick={() => setActive(id)}
                  className={`relative inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors duration-300 active:scale-[.97] ${on ? "text-white" : "text-ink-2 hover:text-ink"}`}>
                  {on && <motion.span layoutId="tech-nav-pill" aria-hidden className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", bounce: 0.2, duration: 0.5 }} />}
                  <span aria-hidden className="relative h-2 w-2 rounded-full" style={{ background: on ? "#fff" : GROUP_COLOR[g.name] }} />
                  <span className="relative whitespace-nowrap">{g.name}</span>
                  <span className={`relative rounded-full px-1.5 text-xs tabular-nums ${on ? "bg-white/15" : "bg-ink/[0.06]"}`}>{g.items.length}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

function GroupSection({ group }: { group: Group }) {
  const id = groupId(group.name);
  const Icon = GROUP_ICON[group.name];
  const color = GROUP_COLOR[group.name];
  return (
    <section id={id} aria-labelledby={`h-${id}`} className="scroll-mt-20">
      <Reveal className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 md:mb-8">
        <div className="flex min-w-0 items-center gap-4">
          <span className="tech-icon grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ "--tc": color } as CSSProperties} aria-hidden><Icon size={22} strokeWidth={1.8} /></span>
          <div className="min-w-0">
            <h2 id={`h-${id}`} className="t-h3">{group.name}</h2>
            <p className="mt-1 text-[0.95rem] text-muted">{GROUP_BLURB[group.name]}</p>
          </div>
        </div>
        <p className="t-meta text-muted">{group.items.length} {group.items.length === 1 ? "technology" : "technologies"}</p>
      </Reveal>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {group.items.map((t, i) => (
          <motion.li key={t.slug} className="min-w-0" data-reveal
            initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, delay: (i % 3) * 0.08, ease: MOTION_TOKENS.ease.standard }}>
            <TechCard t={t} />
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

function TechCard({ t }: { t: TechCardData }) {
  const Icon = techIcon(t.slug, t.group);
  return (
    <Link href={`/technologies/${t.slug}`} data-spotlight style={{ "--tc": GROUP_COLOR[t.group] } as CSSProperties}
      className="tech-card sheet lift tap spot-light group relative flex h-full flex-col overflow-hidden p-5 sm:p-6">
      <span className="flex items-start justify-between gap-3">
        <span className="tech-icon grid h-12 w-12 shrink-0 place-items-center rounded-2xl" aria-hidden><Icon size={22} strokeWidth={1.8} /></span>
        <span aria-hidden className="tech-card-arrow grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink-2">
          <ArrowUpRight size={16} />
        </span>
      </span>
      <span className="mt-5 font-display text-xl font-semibold leading-snug tracking-tight">{t.name}</span>
      <span className="mt-2 flex-1 text-[0.95rem] leading-relaxed text-ink-2">{t.summary}</span>
      <span className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm text-ink-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-paper-2 px-2.5 py-1">
          <FolderKanban size={14} aria-hidden className="text-muted" /><CountUp value={t.projects} /> {plural(t.projects, "project")}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-paper-2 px-2.5 py-1">
          <Lightbulb size={14} aria-hidden className="text-muted" /><CountUp value={t.ideas} /> {plural(t.ideas, "topic idea")}
        </span>
      </span>
    </Link>
  );
}
