"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Menu, Search, X } from "lucide-react";
import { MOTION_TOKENS } from "@/lib/motion-tokens";
import Image from "next/image";
import { NAV, SERVICES, slugify } from "@/lib/site";

type Item = { name: string; slug: string };
type MenuLink = { label: string; href: string };
type Menu = { title: string; all: string; sections: { title: string; links: MenuLink[] }[] };
type Props = { domains: Item[]; branches: Item[]; technologies: Item[] };

export default function Header({ domains, branches, technologies }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [searching, setSearching] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const drawerTriggerRef = useRef<HTMLButtonElement>(null);
  const drawerOpenedRef = useRef(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => { setOpen(null); setDrawer(false); setSearching(false); }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (setOpen(null), setDrawer(false), setSearching(false));
    const onClick = (e: MouseEvent) => barRef.current && !barRef.current.contains(e.target as Node) && setOpen(null);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, []);
  useEffect(() => {
    document.body.style.overflow = drawer ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawer]);
  useEffect(() => {
    if (!drawer) {
      if (drawerOpenedRef.current) {
        drawerTriggerRef.current?.focus();
        drawerOpenedRef.current = false;
      }
      return;
    }
    drawerOpenedRef.current = true;
    const panel = drawerRef.current;
    const focusable = () => [...(panel?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [])];
    focusable()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) { event.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", trap);
    return () => document.removeEventListener("keydown", trap);
  }, [drawer]);

  const mega: Record<string, Menu> = {
    projects: {
      title: "Find a project direction",
      all: "/projects",
      sections: [
        { title: "Browse by branch", links: branches.slice(0, 8).map((b) => ({ label: b.name, href: `/branches/${b.slug}` })) },
        { title: "Browse by technology", links: technologies.slice(0, 10).map((t) => ({ label: t.name, href: `/technologies/${t.slug || slugify(t.name)}` })) },
        { title: "Start with an idea", links: [{ label: "Supplied topic bank", href: "/project-topics" }, { label: "Saved shortlist", href: "/shortlist" }, { label: "All published projects", href: "/projects" }] },
      ],
    },
    domains: {
      title: "Engineering domains",
      all: "/domains",
      sections: [{ title: "Published domains", links: domains.slice(0, 12).map((d) => ({ label: d.name, href: `/domains/${d.slug}` })) }],
    },
    technologies: {
      title: "Explore by technology",
      all: "/technologies",
      sections: [{ title: "Published technologies", links: technologies.slice(0, 10).map((t) => ({ label: t.name, href: `/technologies/${t.slug || slugify(t.name)}` })) }],
    },
    services: {
      title: "Supported project services",
      all: "/services",
      sections: [{ title: "What we offer", links: SERVICES.map((s) => ({ label: s.title, href: `/services/${s.slug}` })) }],
    },
    resources: {
      title: "Student resources",
      all: "/resources",
      sections: [{ title: "Explore and prepare", links: [
        { label: "Resource centre", href: "/resources" },
        { label: "Knowledge articles", href: "/knowledge" },
        { label: "Project topic bank", href: "/project-topics" },
        { label: "Frequently asked questions", href: "/faq" },
        { label: "Engineering showcase", href: "/showcase" },
      ] }],
    },
  };

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href) || (href === "/projects" && pathname.startsWith("/technologies/")) || (href === "/projects" && pathname === "/project-topics"));

  return (
    <header ref={barRef} className={`sticky top-0 z-50 transition-all duration-300 ${scrolled ? "border-b hairline bg-paper/90 backdrop-blur-md" : "bg-paper"}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded focus:bg-ink focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <div className="container-x flex h-[var(--header-h)] items-center justify-between gap-3 sm:gap-5">
        <Link href="/" className="flex shrink-0 items-center tracking-tight" aria-label="The Project Solution — home">
          <span className="brand-logo-surface rounded-xl">
            <Image src="/brand/project-solution-logo.jpeg" alt="" width={374} height={218} priority className="h-auto w-[5.9rem] sm:w-[7.25rem]" />
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-0.5 xl:flex">
          {NAV.map((n) =>
            n.mega ? (
              <div key={n.href} className="relative" onMouseEnter={() => setOpen(n.mega!)} onMouseLeave={() => setOpen(null)}>
                <button type="button" aria-expanded={open === n.mega} aria-haspopup="true" onClick={() => setOpen(open === n.mega ? null : n.mega!)}
                  className={`flex min-h-11 items-center gap-1 rounded-full px-2.5 text-[0.86rem] transition-colors hover:bg-ink/5 ${isActive(n.href) ? "font-medium" : "text-ink/75"}`}>
                  {n.label} <ChevronDown size={14} className={`transition-transform ${open === n.mega ? "rotate-180" : ""}`} aria-hidden />
                </button>
                <AnimatePresence>
                  {open === n.mega && (
                    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: MOTION_TOKENS.duration.fast, ease: MOTION_TOKENS.ease.standard }}
                      className="absolute left-0 top-full w-[min(34rem,90vw)] pt-2">
                      <div className="rounded-2xl border hairline bg-ivory p-5 shadow-[0_24px_60px_-20px_rgba(11,27,58,0.35)]">
                        <p className="eyebrow mb-3">{mega[n.mega].title}</p>
                        <div className="grid gap-5 sm:grid-cols-2">
                          {mega[n.mega].sections.map((section) => (
                            <section key={section.title}>
                              <h3 className="mb-1 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-slate-soft">{section.title}</h3>
                              {section.links.length ? <ul>{section.links.map((l) => <li key={l.href}><Link href={l.href} className="block rounded-md py-2 text-[0.95rem] text-ink/85 hover:text-cobalt">{l.label}</Link></li>)}</ul> : <p className="py-2 text-sm text-slate-soft">Published categories will appear here.</p>}
                            </section>
                          ))}
                        </div>
                        <Link href={mega[n.mega].all} className="mt-3 inline-block border-t hairline pt-3 text-sm font-medium text-cobalt">View all →</Link>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-full px-2.5 text-[0.86rem] transition-colors hover:bg-ink/5 ${isActive(n.href) ? "font-medium" : "text-ink/75"}`}>{n.label}</Link>
            ),
          )}
        </nav>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setSearching((s) => !s)} aria-label="Search projects" aria-expanded={searching} className="grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5"><Search size={19} /></button>
          <Link href="/custom-project" className="btn btn-primary hidden !min-h-11 sm:inline-flex">Get Project Guidance</Link>
          <button ref={drawerTriggerRef} type="button" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} aria-controls="mobile-navigation-panel" className="grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5 xl:hidden"><Menu size={22} /></button>
        </div>
      </div>

      <AnimatePresence>
        {searching && (
          <motion.form initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: MOTION_TOKENS.duration.standard, ease: MOTION_TOKENS.ease.standard }}
            role="search" className="overflow-hidden border-t hairline bg-ivory"
            onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get("q"); router.push(`/projects?q=${encodeURIComponent(String(q ?? ""))}`); }}>
            <div className="container-x flex gap-3 py-4">
              <input name="q" autoFocus type="search" placeholder="Search projects, technologies, topics…" aria-label="Search projects" className="field" />
              <button className="btn btn-dark" type="submit">Search</button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {drawer && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[55] bg-ink/50" onClick={() => setDrawer(false)} aria-hidden />
            <motion.aside id="mobile-navigation-panel" ref={drawerRef} initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: MOTION_TOKENS.duration.drawer, ease: MOTION_TOKENS.ease.standard }}
              role="dialog" aria-modal="true" aria-label="Menu" className="fixed right-0 top-0 z-[56] flex h-dvh w-[min(24rem,100vw)] flex-col bg-paper p-6">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Menu</span>
                <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5"><X size={22} /></button>
              </div>
              <nav aria-label="Mobile" className="mt-6 flex-1 overflow-y-auto">
                {[...NAV, { label: "Project Topic Bank", href: "/project-topics" }, { label: "Engineering Showcase", href: "/showcase" }, { label: "FAQ", href: "/faq" }].map((n) => (
                  <Link key={n.href} href={n.href} className="block border-b hairline py-4 text-2xl tracking-tight">{n.label}</Link>
                ))}
              </nav>
              <Link href="/custom-project" className="btn btn-primary mt-4 w-full">Start Your Project</Link>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
