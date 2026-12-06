/**
 * The single source of truth for site navigation.
 *
 * Every list here is a module-level constant built only from other constants, so the server render and the
 * browser's first render always produce the same items, labels, URLs, order and keys. Nothing in this file may
 * depend on the request, the browser (window, storage), the time or randomness. Components render these lists
 * as they are: do not filter or reorder them at render time.
 */
import { TRACKS } from "@/lib/catalogue";
import { CONTACT, SERVICES } from "@/lib/site";

export type NavLink = { label: string; href: string; note?: string; dot?: string };
export type NavGroup = { title: string; links: readonly NavLink[] };
export type NavMenuId = "explore" | "services";
export type NavMenu = {
  /** Link to the section overview, shown first in the mobile accordion. */
  all: NavLink;
  groups: readonly NavGroup[];
  feature: { kicker: string; title: string; text: string; href: string; cta: string };
};
export type NavEntry =
  | { kind: "link"; key: string; label: string; href: string; highlight?: boolean }
  | { kind: "menu"; key: NavMenuId; label: string; href: string; match: readonly string[] };

/** Desktop primary navigation, left to right. */
export const PRIMARY_NAV: readonly NavEntry[] = [
  { kind: "menu", key: "explore", label: "Explore Projects", href: "/projects", match: ["/projects", "/compare", "/shortlist", "/project-topics", "/finder"] },
  { kind: "link", key: "customize", label: "Customize My Project", href: "/custom-project", highlight: true },
  { kind: "link", key: "technologies", label: "Technologies", href: "/technologies" },
  { kind: "menu", key: "services", label: "Services", href: "/services", match: ["/services", "/learn", "/checklist", "/faq"] },
  { kind: "link", key: "about", label: "About", href: "/about" },
  { kind: "link", key: "contact", label: "Contact", href: "/contact" },
];

export const NAV_MENUS: Record<NavMenuId, NavMenu> = {
  explore: {
    all: { label: "See all projects", href: "/projects" },
    groups: [
      { title: "By domain", links: Object.values(TRACKS).map((t) => ({ label: t.label, href: `/projects?track=${t.key}`, dot: t.color })) },
      { title: "Browse", links: [
        { label: "Unlock Projects", href: "/finder", note: "7 questions, real matches with reasons" },
        { label: "All projects", href: "/projects" },
        { label: "IoT & Embedded first", href: "/projects?track=iot", note: "Our most requested domain" },
        { label: "Project ideas", href: "/projects?kind=topic", note: "Titles from our topic lists" },
        { label: "Compare projects", href: "/compare" },
        { label: "Saved projects", href: "/shortlist" },
      ] },
    ],
    feature: { kicker: "Unlock Projects", title: "Not sure which project fits?", text: "Pick a domain, your course and your college's requirements. We match real catalogue projects and explain why each one fits.", href: "/finder", cta: "Unlock Projects" },
  },
  services: {
    all: { label: "See all services", href: "/services" },
    groups: [
      { title: "What we do", links: SERVICES.map((s) => ({ label: s.title, href: `/services/${s.slug}` })) },
      { title: "Prepare", links: [
        { label: "Learning hub", href: "/learn" },
        { label: "Viva preparation", href: "/learn/viva-preparation" },
        { label: "Project checklist", href: "/checklist" },
        { label: "FAQ", href: "/faq" },
      ] },
    ],
    feature: { kicker: "Viva ready", title: "Viva Preparation & Guide Revisions", text: "Questions examiners ask, a slide outline that works, and the changes your guide requests.", href: "/learn/viva-preparation", cta: "Read the viva guide" },
  },
};

/** Mobile menu: the same destinations, grouped for a single column. */
export const MOBILE_NAV: readonly NavEntry[] = [{ kind: "link", key: "home", label: "Home", href: "/" }, ...PRIMARY_NAV];

export const NAV_CONTACT = { phone: CONTACT.phone, tel: `tel:${CONTACT.phone.replace(/\s/g, "")}` } as const;

/** Is `href` the current page (or a section containing it)? Pure: pathname comes from usePathname(). */
export function isNavActive(entry: NavEntry, pathname: string): boolean {
  const under = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  return entry.kind === "menu" ? entry.match.some(under) : under(entry.href);
}
