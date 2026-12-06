"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Bookmark, ChevronDown, Menu, Phone, Search, Sparkles, X } from "lucide-react";
import { MOTION_TOKENS } from "@/lib/motion-tokens";
import { MOBILE_NAV, NAV_CONTACT, NAV_MENUS, PRIMARY_NAV, isNavActive, type NavEntry, type NavMenuId } from "@/lib/navigation";
import { useList } from "@/lib/local-lists";
import SiteSearch, { OPEN_SEARCH_EVENT } from "./SiteSearch";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import type { SearchEntry } from "@/lib/search-index";

/**
 * Floating liquid-glass header.
 *
 * Hydration: every item comes from the constants in lib/navigation.ts and is rendered as-is. The only inputs that
 * vary are `pathname` (from usePathname, identical on server and client) and state that starts empty on both
 * (open menu, hover, scroll, drawer). Browser-only values (saved count, scroll position) change after hydration.
 */
export default function Header({ searchIndex }: { searchIndex: SearchEntry[] }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState<NavMenuId | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggers = useRef<Partial<Record<NavMenuId, HTMLButtonElement | null>>>({});
  const hoverTimer = useRef<number | undefined>(undefined);
  const pendingFocus = useRef<"first" | "last" | null>(null);
  const saved = useList("saved");

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // Close everything when the route changes.
  useEffect(() => { setOpen(null); setDrawer(false); setHovered(null); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (shellRef.current && !shellRef.current.contains(e.target as Node)) setOpen(null); };
    // Escape closes a menu however it was opened (hover leaves focus outside the header).
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { const inside = shellRef.current?.contains(document.activeElement); setOpen(null); if (inside) triggers.current[open]?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  // Keyboard opening (ArrowDown/ArrowUp) moves focus into the panel once it has mounted.
  useEffect(() => {
    const which = pendingFocus.current; pendingFocus.current = null;
    if (!open || !which) return;
    const id = requestAnimationFrame(() => { const l = panelLinks(); (which === "first" ? l[0] : l[l.length - 1])?.focus(); });
    return () => cancelAnimationFrame(id);
  }, [open]);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  const closeMenu = useCallback((focusTrigger?: boolean) => {
    setOpen((cur) => { if (focusTrigger && cur) triggers.current[cur]?.focus(); return null; });
  }, []);
  const panelLinks = () => [...(panelRef.current?.querySelectorAll<HTMLElement>("a[href]") ?? [])];
  const focusPanel = (which: "first" | "last") => { const l = panelLinks(); if (l.length) (which === "first" ? l[0] : l[l.length - 1]).focus(); else pendingFocus.current = which; };

  // Pointer intent: open after a short pause, close after leaving the header and panel.
  const hoverOpen = (id: NavMenuId) => { window.clearTimeout(hoverTimer.current); hoverTimer.current = window.setTimeout(() => setOpen(id), open ? 0 : 110); };
  const hoverClose = () => { window.clearTimeout(hoverTimer.current); hoverTimer.current = window.setTimeout(() => setOpen(null), 200); };
  const hoverKeep = () => window.clearTimeout(hoverTimer.current);

  const onTriggerKey = (id: NavMenuId) => (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); if (open === id) focusPanel("first"); else { pendingFocus.current = "first"; setOpen(id); } }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (open === id) focusPanel("last"); else { pendingFocus.current = "last"; setOpen(id); } }
    else if (e.key === "Escape" && open) { e.preventDefault(); closeMenu(true); }
  };
  const onPanelKey = (e: React.KeyboardEvent) => {
    const links = panelLinks(); const i = links.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") { e.preventDefault(); closeMenu(true); }
    else if (e.key === "ArrowDown") { e.preventDefault(); links[(i + 1) % links.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); links[(i - 1 + links.length) % links.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); links[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); links[links.length - 1]?.focus(); }
  };
  // Keyboard users leaving the header with Tab close the menu.
  const onShellBlur = (e: React.FocusEvent) => { if (open && !shellRef.current?.contains(e.relatedTarget as Node)) setOpen(null); };

  const activeKey = PRIMARY_NAV.find((n) => isNavActive(n, pathname))?.key ?? null;
  const pillKey = hovered ?? activeKey;
  const menu = open ? NAV_MENUS[open] : null;

  return (
    <header className="fixed inset-x-0 top-0 z-50 pt-2.5 sm:pt-3">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[90] focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <div className="container-x">
        <div ref={shellRef} className="relative" onPointerLeave={(e) => e.pointerType === "mouse" && hoverClose()} onPointerEnter={hoverKeep} onBlur={onShellBlur}>
          <div data-scrolled={scrolled || undefined} className="nav-shell glass-light flex h-[calc(var(--header-h)-1.25rem)] min-w-0 items-center gap-2 !rounded-full pl-2 pr-2 sm:gap-3 sm:pl-2.5">
            <Link href="/" className="group flex shrink-0 items-center gap-2.5 rounded-full pr-1" aria-label="The Project Solution — home">
              <span className="relative grid h-9 w-9 place-items-center rounded-full bg-white ring-1 ring-line transition-transform duration-500 group-hover:rotate-[8deg] sm:h-10 sm:w-10">
                <Image src="/brand/project-solution-mark.png" alt="" width={40} height={40} preload loading="eager" className="h-full w-full rounded-full p-1" />
              </span>
              <span className="text-[0.98rem] font-semibold leading-[1.02] tracking-[-0.02em] sm:text-[1.02rem]">The Project<br /><span className="em text-[1.12em]">Solution</span></span>
            </Link>

            <nav aria-label="Primary" className="ml-2 hidden min-w-0 flex-1 items-center justify-center xl:flex" onPointerLeave={() => setHovered(null)}>
              <ul className="flex items-center">
                {PRIMARY_NAV.map((n) => {
                  const active = isNavActive(n, pathname);
                  const base = `nav-item relative flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[0.89rem] font-medium transition-colors 2xl:px-3.5 ${active ? "text-ink" : "text-ink-2 hover:text-ink"}`;
                  const decor = <NavDecor show={pillKey === n.key} active={active} reduce={!!reduce} />;
                  return (
                    <li key={n.key} onPointerEnter={(e) => { setHovered(n.key); if (n.kind === "menu" && e.pointerType === "mouse") hoverOpen(n.key); else if (e.pointerType === "mouse" && open) hoverClose(); }}>
                      {n.kind === "menu" ? (
                        <button ref={(el) => { triggers.current[n.key] = el; }} type="button" aria-expanded={open === n.key} aria-controls="nav-panel" aria-haspopup="true"
                          onClick={() => setOpen(open === n.key ? null : n.key)} onKeyDown={onTriggerKey(n.key)} onFocus={() => setHovered(n.key)}
                          className={base}>
                          {decor}<span className="relative">{n.label}</span>
                          <ChevronDown size={14} aria-hidden className={`relative transition-transform duration-300 ${open === n.key ? "rotate-180" : ""}`} />
                        </button>
                      ) : (
                        <Link href={n.href} aria-current={active ? "page" : undefined} onFocus={() => setHovered(n.key)}
                          className={`${base} ${n.highlight ? "!text-violet" : ""}`}>
                          {decor}{n.highlight && <Sparkles size={14} aria-hidden className="relative" />}<span className="relative">{n.label}</span>
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 xl:ml-0">
              <SiteSearch index={searchIndex} />
              <Link href="/shortlist" aria-label={`Saved projects (${saved.items.length})`} title="Saved projects"
                className="relative hidden h-11 w-11 place-items-center rounded-full border border-line-strong bg-white/60 transition-colors hover:border-ink sm:grid">
                <Bookmark size={17} aria-hidden />
                {saved.items.length > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-violet px-1 text-[0.68rem] font-semibold text-white">{saved.items.length}</span>}
              </Link>
              <WhatsAppCTA ctx={{ kind: "general" }} variant="solid" size="sm" label="WhatsApp" className="hidden !min-h-11 lg:inline-flex" />
              {/* Below xl the primary nav is in the menu, so the main action stays visible here. */}
              <Link href="/custom-project" className="btn btn-primary btn-sm hidden !min-h-11 whitespace-nowrap md:inline-flex xl:hidden">Customize My Project</Link>
              <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} aria-controls="mobile-nav"
                className="grid h-11 w-11 place-items-center rounded-full border border-line-strong bg-white/60 transition-colors hover:border-ink xl:hidden"><Menu size={20} aria-hidden /></button>
            </div>
          </div>

          <AnimatePresence>
            {menu && open && (
              <motion.div key="nav-panel" id="nav-panel" ref={panelRef} role="region" aria-label={`${PRIMARY_NAV.find((n) => n.key === open)?.label} menu`}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.99 }}
                transition={{ duration: MOTION_TOKENS.duration.standard, ease: MOTION_TOKENS.ease.standard }}
                onKeyDown={onPanelKey} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(null); }}
                className="absolute inset-x-0 top-full z-10 mx-auto hidden w-[min(60rem,100%)] origin-top pt-2.5 xl:block">
                <motion.div layout={!reduce} transition={{ duration: 0.25, ease: MOTION_TOKENS.ease.standard }} className="nav-panel glass-light overflow-hidden">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={open} className="grid gap-7 p-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_16.5rem]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                      {menu.groups.map((g) => (
                        <div key={g.title} className="min-w-0">
                          <p className="t-meta mb-2.5 text-muted">{g.title}</p>
                          <ul className={g.links.length > 6 ? "grid grid-cols-2 gap-x-4" : ""}>
                            {g.links.map((l) => (
                              <li key={l.href}>
                                <Link href={l.href} className="nav-panel-link group flex min-h-10 min-w-0 items-start gap-2.5 rounded-lg px-2 py-1.5 -mx-2">
                                  {l.dot && <span className="mt-[0.55rem] h-2 w-2 shrink-0 rounded-full" style={{ background: l.dot }} aria-hidden />}
                                  <span className="min-w-0">
                                    <span className="block text-[0.93rem] font-medium leading-snug">{l.label}</span>
                                    {l.note && <span className="block text-[0.78rem] leading-snug text-muted">{l.note}</span>}
                                  </span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                      <Link href={menu.feature.href} className="nav-feature stage on-dark group relative flex min-w-0 flex-col overflow-hidden rounded-2xl p-5 text-white">
                        <span className="t-kicker text-white/60">{menu.feature.kicker}</span>
                        <span className="mt-2 text-[1.12rem] font-medium leading-tight tracking-tight">{menu.feature.title}</span>
                        <span className="mt-2 text-sm leading-relaxed text-white/75">{menu.feature.text}</span>
                        <span className="mt-auto flex items-center gap-1.5 pt-4 text-sm font-medium text-ember-light">{menu.feature.cta}<ArrowRight size={15} aria-hidden className="transition-transform duration-300 group-hover:translate-x-1" /></span>
                      </Link>
                    </motion.div>
                  </AnimatePresence>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="scroll-progress pointer-events-none fixed inset-x-0 top-0 h-[2px] bg-violet" aria-hidden />

      <MobileMenu open={drawer} onClose={() => setDrawer(false)} pathname={pathname} savedCount={saved.items.length} />
    </header>
  );
}

/** Hover pill (glides between items) and a small active marker under the current section. */
function NavDecor({ show, active, reduce }: { show: boolean; active: boolean; reduce: boolean }) {
  return (
    <>
      {show && <motion.span layoutId={reduce ? undefined : "nav-pill"} aria-hidden transition={{ type: "spring", stiffness: 420, damping: 36 }}
        className={`absolute inset-0 rounded-full ${active ? "bg-ink/[.07]" : "bg-ink/[.045]"}`} />}
      {active && <motion.span layoutId={reduce ? undefined : "nav-active"} aria-hidden transition={{ type: "spring", stiffness: 380, damping: 34 }}
        className="absolute bottom-1 left-1/2 h-[3px] w-4 -translate-x-1/2 rounded-full bg-[linear-gradient(90deg,var(--color-violet),var(--color-ember))]" />}
    </>
  );
}

function MobileMenu({ open, onClose, pathname, savedCount }: { open: boolean; onClose: () => void; pathname: string; savedCount: number }) {
  const panel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [expanded, setExpanded] = useState<NavMenuId | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement;
    document.body.style.overflow = "hidden";
    const items = () => [...(panel.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])];
    requestAnimationFrame(() => items()[0]?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key !== "Tab") return;
      const list = items(); const first = list[0]; const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); returnFocus.current?.focus(); };
  }, [open, onClose]);
  // Open the section containing the current page.
  useEffect(() => { if (open) setExpanded((PRIMARY_NAV.find((n) => n.kind === "menu" && isNavActive(n, pathname))?.key as NavMenuId | undefined) ?? null); }, [open, pathname]);

  const row = "flex min-h-14 w-full items-center justify-between gap-3 border-b border-line text-left text-[1.4rem] font-medium tracking-[-0.03em]";
  const item = (n: NavEntry, i: number) => {
    const active = isNavActive(n, pathname);
    const enter = reduce ? {} : { initial: { opacity: 0, x: 18 }, animate: { opacity: 1, x: 0 }, transition: { delay: 0.05 + i * 0.035, duration: 0.32, ease: MOTION_TOKENS.ease.standard } };
    if (n.kind === "link") {
      return (
        <motion.li key={n.key} {...enter}>
          <Link href={n.href} aria-current={active ? "page" : undefined} className={`${row} ${active ? "text-violet" : ""}`}>
            <span className="flex min-w-0 items-center gap-2">{n.highlight && <Sparkles size={18} aria-hidden className="shrink-0 text-violet" />}{n.label}</span>
          </Link>
        </motion.li>
      );
    }
    const isOpen = expanded === n.key; const m = NAV_MENUS[n.key];
    return (
      <motion.li key={n.key} {...enter}>
        <button type="button" aria-expanded={isOpen} aria-controls={`m-${n.key}`} onClick={() => setExpanded(isOpen ? null : n.key)} className={`${row} ${active ? "text-violet" : ""}`}>
          <span className="min-w-0">{n.label}</span><ChevronDown size={20} aria-hidden className={`shrink-0 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
        </button>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div id={`m-${n.key}`} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.28, ease: MOTION_TOKENS.ease.standard }} className="overflow-hidden">
              <div className="space-y-3 pb-5 pt-2">
                <Link href={m.all.href} className="link inline-flex min-h-11 items-center text-[0.98rem]">{m.all.label} →</Link>
                {m.groups.map((g) => (
                  <div key={g.title}>
                    <p className="t-meta mb-1.5 text-muted">{g.title}</p>
                    <ul className="grid grid-cols-1 gap-x-4 min-[420px]:grid-cols-2">
                      {g.links.map((l) => (
                        <li key={l.href}><Link href={l.href} className="flex min-h-11 min-w-0 items-center gap-2 text-[0.98rem]">
                          {l.dot && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: l.dot }} aria-hidden />}<span className="min-w-0">{l.label}</span>
                        </Link></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.li>
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-ink/45 backdrop-blur-[3px]" onClick={onClose} aria-hidden />
          <motion.div id="mobile-nav" ref={panel} role="dialog" aria-modal="true" aria-label="Menu"
            initial={reduce ? { opacity: 0 } : { x: "100%" }} animate={reduce ? { opacity: 1 } : { x: 0 }} exit={reduce ? { opacity: 0 } : { x: "100%" }}
            transition={{ type: "tween", duration: MOTION_TOKENS.duration.drawer, ease: MOTION_TOKENS.ease.standard }}
            className="fixed right-0 top-0 z-[61] flex h-dvh w-[min(26rem,100vw)] flex-col bg-paper/95 shadow-[-30px_0_60px_-30px_rgba(25,19,31,.5)] backdrop-blur-xl">
            <div className="flex h-[var(--header-h)] shrink-0 items-center justify-between gap-3 border-b border-line px-5">
              <button type="button" onClick={() => { onClose(); window.setTimeout(() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT)), 60); }}
                className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-line-strong bg-white/70 px-4 text-left text-sm text-muted">
                <Search size={17} aria-hidden className="shrink-0" /><span className="truncate">Search projects, technologies…</span>
              </button>
              <button type="button" aria-label="Close menu" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line-strong bg-card"><X size={20} aria-hidden /></button>
            </div>
            <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-5 py-3" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) onClose(); }}>
              <ul>{MOBILE_NAV.map(item)}</ul>
              <Link href="/shortlist" className="mt-4 inline-flex min-h-11 items-center gap-2 text-ink-2"><Bookmark size={17} aria-hidden />Saved projects ({savedCount})</Link>
            </nav>
            <div className="grid shrink-0 gap-2 border-t border-line p-5">
              <Link href="/custom-project" className="btn btn-primary w-full"><Sparkles size={17} aria-hidden />Customize My Project</Link>
              <div className="grid grid-cols-2 gap-2">
                <WhatsAppCTA ctx={{ kind: "general" }} label="WhatsApp" className="w-full" />
                <a href={NAV_CONTACT.tel} className="btn btn-ghost w-full"><Phone size={16} aria-hidden />Call us</a>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
