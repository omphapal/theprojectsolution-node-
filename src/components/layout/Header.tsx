"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Menu, X, Bookmark } from "lucide-react";
import { MOTION_TOKENS } from "@/lib/motion-tokens";
import { NAV, BRANCHES } from "@/lib/site";
import { TRACKS } from "@/lib/catalogue";
import { STAGES } from "@/lib/guides";
import { useList } from "@/lib/local-lists";
import SiteSearch from "./SiteSearch";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import type { SearchEntry } from "@/lib/search-index";

type Group = { title: string; links: { label: string; href: string; note?: string; dot?: string }[] };

const MENUS: Record<"explore" | "learn", { groups: Group[]; feature: { title: string; text: string; href: string; cta: string } }> = {
  explore: {
    groups: [
      { title: "By track", links: Object.values(TRACKS).filter((t) => t.key !== "other").map((t) => ({ label: t.label, href: `/projects?track=${t.key}`, dot: t.color })) },
      { title: "By branch", links: BRANCHES.slice(0, 5).map((b) => ({ label: b, href: `/projects?branch=${encodeURIComponent(b)}` })) },
      { title: "Tools", links: [
        { label: "All projects", href: "/projects" },
        { label: "Idea Lab", href: "/project-topics", note: "668 topic ideas" },
        { label: "Compare projects", href: "/compare" },
        { label: "Share your own idea", href: "/custom-project" },
      ] },
    ],
    feature: { title: "Not sure where to start?", text: "Answer six quick questions and see which projects fit your branch, skills and interests.", href: "/finder", cta: "Open the Project Finder" },
  },
  learn: {
    groups: [
      { title: "Guides by stage", links: STAGES.map((s) => ({ label: s.label, href: `/learn#${s.key.toLowerCase()}` })) },
      { title: "Prepare", links: [
        { label: "Viva questions", href: "/learn/viva-preparation" },
        { label: "Preparation checklist", href: "/checklist" },
        { label: "Technology explorer", href: "/technologies" },
        { label: "FAQ", href: "/faq" },
      ] },
    ],
    feature: { title: "Learning Hub", text: "Twelve short guides — from choosing a topic to answering viva questions.", href: "/learn", cta: "Browse all guides" },
  },
};

export default function Header({ searchIndex }: { searchIndex: SearchEntry[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState<null | "explore" | "learn">(null);
  const [drawer, setDrawer] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const saved = useList("saved");

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // Close menus on navigation.
  useEffect(() => { setOpen(null); setDrawer(false); }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(null); setDrawer(false); } };
    const onClick = (e: MouseEvent) => { if (barRef.current && !barRef.current.contains(e.target as Node)) setOpen(null); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, []);
  useEffect(() => {
    if (!drawer) return;
    document.body.style.overflow = "hidden";
    const panel = drawerRef.current;
    const items = () => [...(panel?.querySelectorAll<HTMLElement>("a[href], button") ?? [])];
    items()[0]?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const list = items(); const first = list[0]; const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", trap);
    const trigger = triggerRef.current;
    return () => { document.body.style.overflow = ""; document.removeEventListener("keydown", trap); trigger?.focus(); };
  }, [drawer]);

  const isActive = (href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
    || (href === "/projects" && pathname === "/project-topics") || (href === "/learn" && pathname === "/checklist");

  return (
    <header ref={barRef} className="fixed inset-x-0 top-0 z-50 pt-2.5 sm:pt-3">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[90] focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <div className="container-x"><div className={`glass-light flex h-[calc(var(--header-h)-1.25rem)] items-center gap-2 !rounded-[20px] px-2.5 transition-shadow duration-300 sm:gap-3 sm:px-3 ${scrolled ? "shadow-[0_18px_40px_-22px_rgba(40,20,90,.55)]" : ""}`}>
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="The Project Solution — home">
          <Image src="/brand/project-solution-mark.png" alt="" width={40} height={40} preload loading="eager" className="h-9 w-9 rounded-xl bg-white p-0.5 shadow-sm ring-1 ring-line sm:h-10 sm:w-10" />
          <span className="font-display text-[1rem] font-bold leading-[1.02] tracking-tight sm:text-[1.05rem]">The Project<br /><span className="text-grad-brand">Solution</span></span>
        </Link>

        <nav aria-label="Primary" className="ml-2 hidden flex-1 items-center gap-0 xl:flex">
          {NAV.map((n) => n.menu ? (
            <div key={n.href} className="relative">
              <button type="button" aria-expanded={open === n.menu} aria-controls={`menu-${n.menu}`} onClick={() => setOpen(open === n.menu ? null : n.menu!)}
                className={`flex min-h-11 items-center gap-1 rounded-lg px-3 text-[0.92rem] font-medium transition-colors hover:bg-violet-soft ${isActive(n.href) ? "bg-violet-soft text-violet-ink" : "text-ink-2"}`}>
                {n.label} <ChevronDown size={15} className={`transition-transform ${open === n.menu ? "rotate-180" : ""}`} aria-hidden />
              </button>
              <AnimatePresence>
                {open === n.menu && (
                  <motion.div id={`menu-${n.menu}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: MOTION_TOKENS.duration.fast, ease: MOTION_TOKENS.ease.standard }}
                    onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(null); }}
                    className="absolute left-0 top-full w-[min(46rem,92vw)] pt-2">
                    <div className="glass-light grid gap-6 p-5 md:grid-cols-[1fr_1fr_1fr_14rem]">
                      {MENUS[n.menu].groups.map((g) => (
                        <div key={g.title}>
                          <p className="t-meta mb-2 text-muted">{g.title}</p>
                          <ul>{g.links.map((l) => (
                            <li key={l.href}><Link href={l.href} className="flex min-h-9 items-center gap-2 rounded-md py-1 text-[0.95rem] hover:text-violet-ink">
                              {l.dot && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: l.dot }} aria-hidden />}{l.label}
                              {l.note && <span className="t-meta text-muted">{l.note}</span>}
                            </Link></li>
                          ))}</ul>
                        </div>
                      ))}
                      <Link href={MENUS[n.menu].feature.href} className={`stage group overflow-hidden rounded-2xl p-4 text-white ${MENUS[n.menu].groups.length === 2 ? "md:col-start-4" : ""}`}>
                        <p className="font-display text-lg font-semibold leading-tight">{MENUS[n.menu].feature.title}</p>
                        <p className="mt-2 text-sm text-white/75">{MENUS[n.menu].feature.text}</p>
                        <p className="mt-3 text-sm font-semibold text-saffron group-hover:underline">{MENUS[n.menu].feature.cta} →</p>
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
              className={`flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-[0.92rem] font-medium transition-colors hover:bg-violet-soft ${isActive(n.href) ? "bg-violet-soft text-violet-ink" : "text-ink-2"}`}>{n.label}</Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <SiteSearch index={searchIndex} />
          <Link href="/shortlist" aria-label={`Saved projects (${saved.items.length})`} className="relative hidden h-11 w-11 place-items-center rounded-xl border border-line-strong bg-white/70 hover:border-ink sm:grid">
            <Bookmark size={17} aria-hidden />
            {saved.items.length > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-plum px-1 text-[0.68rem] font-bold text-white">{saved.items.length}</span>}
          </Link>
          <WhatsAppCTA ctx={{ kind: "general" }} variant="solid" size="sm" label="WhatsApp" className="hidden !min-h-11 lg:inline-flex" />
          <Link href="/finder" className="btn btn-primary btn-sm hidden !min-h-11 md:inline-flex">Find my project</Link>
          <button ref={triggerRef} type="button" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} aria-controls="mobile-nav"
            className="grid h-11 w-11 place-items-center rounded-xl border border-line-strong bg-white/70 xl:hidden"><Menu size={20} /></button>
        </div>
      </div></div>
      <div className="scroll-progress pointer-events-none fixed inset-x-0 top-0 h-[3px] bg-[linear-gradient(90deg,#ff6a63,#f2508f,#7b3fe4,#3b6cff,#22c7e8)]" aria-hidden />

      <AnimatePresence>
        {drawer && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-ink/50" onClick={() => setDrawer(false)} aria-hidden />
            <motion.div id="mobile-nav" ref={drawerRef} role="dialog" aria-modal="true" aria-label="Menu"
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: MOTION_TOKENS.duration.drawer, ease: MOTION_TOKENS.ease.standard }}
              className="fixed right-0 top-0 z-[61] flex h-dvh w-[min(25rem,100vw)] flex-col bg-paper/95 backdrop-blur-xl">
              <div className="flex h-[var(--header-h)] items-center justify-between border-b border-line px-5">
                <span className="font-display text-lg font-bold">Menu</span>
                <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="grid h-11 w-11 place-items-center rounded-xl border border-line-strong bg-card"><X size={20} /></button>
              </div>
              <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-5 py-4" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setDrawer(false); }}>
                <ul className="space-y-1">
                  {[{ label: "Home", href: "/" }, ...NAV, { label: "Idea Lab", href: "/project-topics" }, { label: "Compare", href: "/compare" }, { label: "Checklist", href: "/checklist" }, { label: `Saved (${saved.items.length})`, href: "/shortlist" }].map((n) => (
                    <li key={n.href}><Link href={n.href} aria-current={isActive(n.href) ? "page" : undefined} className={`flex min-h-12 items-center border-b border-line font-display text-xl font-semibold ${isActive(n.href) ? "text-violet-ink" : ""}`}>{n.label}</Link></li>
                  ))}
                </ul>
                <p className="t-meta mb-2 mt-6 text-muted">Browse by track</p>
                <ul className="flex flex-wrap gap-2">
                  {Object.values(TRACKS).filter((t) => t.key !== "other").map((t) => (
                    <li key={t.key}><Link href={`/projects?track=${t.key}`} className="chip"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{t.label}</Link></li>
                  ))}
                </ul>
              </nav>
              <div className="grid gap-2 border-t border-line p-5"><WhatsAppCTA ctx={{ kind: "general" }} className="w-full" /><Link href="/finder" className="btn btn-primary w-full">Find my project</Link></div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
