import { isHardware, techsFor } from "@/lib/tech";

/**
 * Client-safe catalogue types and helpers. This module imports NO project data, so importing it from a
 * client component never ships catalogue records (or gated details) to the browser.
 *
 * Data access is server-side in src/lib/projects-data.ts:
 *   1. the Spring Boot API (`/catalogue/projects`, backed by the MySQL catalogue), else
 *   2. src/data/catalogue-teasers.json, generated from the same dataset the database importer uses
 *      (scripts/build-catalogue-dataset.mjs).
 * Neither source contains features, deliverables or other full details: those are served only by
 * GET /catalogue/projects/{slug}/details after a project-interest submission (ProjectGate).
 */

export type Visual = { motif: string; variant: string; photo?: string | null };
export type MediaRef = { kind: "ILLUSTRATION" | "PHOTO" | "SCREENSHOT" | "UPLOAD"; path: string; alt: string; source?: string; licence?: string; licenceUrl?: string };

export type CatalogueProject = {
  slug: string;
  title: string;
  abstract?: string;
  kind: "detailed" | "topic";
  contentStatus?: string;
  domain: string;
  secondaryDomains: string[];
  themes: string[];
  technologies: string[];
  category?: string;
  branch?: string;
  featured?: boolean;
  visual: Visual;
  card?: MediaRef;
  hero?: MediaRef;
};

export type Track = { key: string; label: string; short: string; color: string; soft: string; text: string; grad: string; hardware?: boolean };

/** One muted hue per domain, ordered by catalogue priority (IoT first). Used for dots, rules and illustration tints. */
export const TRACKS: Record<string, Track> = {
  iot: { key: "iot", label: "IoT & Embedded Systems", short: "IoT", color: "#2f7272", soft: "#e2eded", text: "#1f5252", grad: "linear-gradient(135deg,#1c4646,#2f7272)", hardware: true },
  embedded: { key: "embedded", label: "Embedded & Electronics", short: "Embedded", color: "#7a6a2f", soft: "#f0ecdc", text: "#574a19", grad: "linear-gradient(135deg,#4d421b,#7a6a2f)", hardware: true },
  robotics: { key: "robotics", label: "Robotics", short: "Robotics", color: "#8a5a4a", soft: "#f2e8e3", text: "#673f32", grad: "linear-gradient(135deg,#5a3a30,#8a5a4a)", hardware: true },
  "ai-ml": { key: "ai-ml", label: "AI & Machine Learning", short: "AI / ML", color: "#6b2e93", soft: "#efe8f3", text: "#4f1675", grad: "linear-gradient(135deg,#45065e,#6b2e93)" },
  "data-science": { key: "data-science", label: "Data Science", short: "Data", color: "#3d5578", soft: "#e4e9f0", text: "#2b3f5c", grad: "linear-gradient(135deg,#263a55,#3d5578)" },
  android: { key: "android", label: "Android Development", short: "Android", color: "#4a7a5c", soft: "#e5ede6", text: "#335842", grad: "linear-gradient(135deg,#2c4a37,#4a7a5c)" },
  python: { key: "python", label: "Python Development", short: "Python", color: "#b07a2e", soft: "#f4ead9", text: "#7a5113", grad: "linear-gradient(135deg,#6e4a15,#b07a2e)" },
  web: { key: "web", label: "Web Development", short: "Web", color: "#3f5f86", soft: "#e5eaf1", text: "#2e4766", grad: "linear-gradient(135deg,#263a55,#3f5f86)" },
  blockchain: { key: "blockchain", label: "Blockchain", short: "Blockchain", color: "#5f5b91", soft: "#eae9f2", text: "#45416f", grad: "linear-gradient(135deg,#38355e,#5f5b91)" },
};
export const DOMAIN_ORDER = Object.keys(TRACKS);

export const THEMES: { slug: string; name: string }[] = [
  { slug: "smart-agriculture", name: "Smart Agriculture" }, { slug: "smart-home", name: "Smart Home" },
  { slug: "health-monitoring", name: "Health Monitoring" }, { slug: "personal-safety", name: "Women & Personal Safety" },
  { slug: "environmental", name: "Environmental Monitoring" }, { slug: "robotics", name: "Robotics" },
  { slug: "industrial", name: "Industrial Automation" }, { slug: "smart-energy", name: "Smart Energy" },
  { slug: "smart-campus", name: "Smart Campus" }, { slug: "security", name: "Security & Surveillance" },
  { slug: "vehicle", name: "Vehicle & Transport" }, { slug: "disaster", name: "Disaster Detection" },
];
export const themeName = (slug: string) => THEMES.find((t) => t.slug === slug)?.name ?? slug;

/** Track for a project: by domain slug, falling back to a free-text category (API records created by admins). */
export function trackOf(domainOrCategory?: string): Track {
  const c = (domainOrCategory ?? "").toLowerCase();
  if (TRACKS[c]) return TRACKS[c];
  if (c.includes("android") || c.includes("mobile")) return TRACKS.android;
  if (c.includes("block")) return TRACKS.blockchain;
  if (c.includes("robot")) return TRACKS.robotics;
  if (c.includes("embedded") || c.includes("electronic") || c.includes("arduino")) return TRACKS.embedded;
  if (c.includes("iot")) return TRACKS.iot;
  if (c.includes("data")) return TRACKS["data-science"];
  if (c.includes("ai") || c.includes("ml") || c.includes("machine")) return TRACKS["ai-ml"];
  if (c.includes("web")) return TRACKS.web;
  if (c.includes("python")) return TRACKS.python;
  return TRACKS.web;
}

/** Default order: domain priority (IoT first), detailed records before topic ideas, then catalogue order. */
export function catalogueOrder(a: CatalogueProject & { order?: number }, b: CatalogueProject & { order?: number }) {
  const da = DOMAIN_ORDER.indexOf(a.domain), db = DOMAIN_ORDER.indexOf(b.domain);
  if (da !== db) return (da < 0 ? 99 : da) - (db < 0 ? 99 : db);
  if (a.kind !== b.kind) return a.kind === "detailed" ? -1 : 1;
  return (a.order ?? 0) - (b.order ?? 0) || a.slug.localeCompare(b.slug);
}

/** Transparent facts derived only from a record's own technology list. */
export function profileOf(p: Pick<CatalogueProject, "technologies"> & { domain?: string }) {
  const techs = techsFor(p.technologies);
  const hardware = isHardware(p.technologies) || !!(p.domain && TRACKS[p.domain]?.hardware);
  return { techs, hardware, build: hardware ? "Hardware + software" : "Software only", stackSize: p.technologies?.length ?? 0 };
}

/** Lightweight, client-safe shape used by interactive discovery tools (teaser fields only). */
export type DiscoveryItem = {
  slug: string;
  title: string;
  abstract?: string;
  kind: "detailed" | "topic";
  domain: string;
  secondaryDomains: string[];
  themes: string[];
  category?: string;
  branch?: string;
  technologies: string[];
  techSlugs: string[];
  hardware: boolean;
  track: string;
  visual: Visual;
  order: number;
};

export function toDiscovery(list: CatalogueProject[]): DiscoveryItem[] {
  return list.map((p, i) => {
    const prof = profileOf(p);
    return {
      slug: p.slug, title: p.title, abstract: p.abstract, kind: p.kind, domain: p.domain, secondaryDomains: p.secondaryDomains,
      themes: p.themes, category: p.category ?? trackOf(p.domain).label, branch: p.branch, technologies: p.technologies ?? [],
      techSlugs: prof.techs.map((t) => t.slug), hardware: prof.hardware, track: trackOf(p.domain).key, visual: p.visual, order: i,
    };
  });
}

export const domainLabel = (p: { domain: string; category?: string; kind?: string }) =>
  p.kind === "detailed" && p.category ? p.category : trackOf(p.domain).short;

// ------------------------------------------------------------------ locked catalogue

/**
 * A catalogue record before the visitor has unlocked the catalogue: enough to count and group projects
 * (domain, kind, themes, stack, illustration) but nothing that names one. No slug, title or abstract.
 */
export type LockedItem = {
  kind: "detailed" | "topic";
  domain: string;
  secondaryDomains: string[];
  themes: string[];
  technologies: string[];
  branch?: string;
  visual: Visual;
};

/** A raw API / dataset record, before normalisation. */
export type RawProject = Omit<CatalogueProject, "visual" | "secondaryDomains" | "themes" | "technologies" | "domain"> & {
  visual?: Visual; secondaryDomains?: string[]; themes?: string[]; technologies?: string[]; domain?: string; order?: number;
};

export function normaliseProject(p: RawProject): CatalogueProject {
  return {
    slug: p.slug, title: p.title, abstract: p.abstract ?? undefined, kind: p.kind === "topic" ? "topic" : "detailed",
    contentStatus: p.contentStatus, domain: p.domain ?? "web", secondaryDomains: p.secondaryDomains ?? [], themes: p.themes ?? [],
    technologies: p.technologies ?? [], category: p.category ?? undefined, branch: p.branch ?? undefined, featured: p.featured,
    visual: p.visual ?? { motif: "code", variant: "editor" }, card: p.card, hero: p.hero,
  };
}

export function toLocked(p: Partial<LockedItem> & { domain?: string }): LockedItem {
  return {
    kind: p.kind === "topic" ? "topic" : "detailed", domain: p.domain ?? "web", secondaryDomains: p.secondaryDomains ?? [],
    themes: p.themes ?? [], technologies: p.technologies ?? [], branch: p.branch ?? undefined, visual: p.visual ?? { motif: "code", variant: "editor" },
  };
}

/** First sentence of an abstract, at most 180 characters: the public summary of a project page (mirrors the API). */
export function summaryOf(text?: string | null): string | undefined {
  if (!text?.trim()) return undefined;
  let t = text.trim().replace(/\s+/g, " ");
  const end = t.indexOf(". ");
  if (end > 0) t = t.slice(0, end + 1);
  if (t.length <= 180) return t;
  const cut = t.lastIndexOf(" ", 177);
  return t.slice(0, cut > 80 ? cut : 177).replace(/[,;:\s]+$/, "") + "…";
}

/** Filters that a locked list can be scoped by. Every field is optional; all given fields must match. */
export type Scope = { track?: string[]; theme?: string[]; tech?: string; kind?: "" | "detailed" | "topic"; build?: "" | "hardware" | "software"; branch?: string[] };

type Countable = Pick<LockedItem, "kind" | "domain" | "secondaryDomains" | "themes" | "technologies" | "branch">;

export function inScope(p: Countable, s: Scope): boolean {
  if (s.track?.length && !s.track.includes(trackOf(p.domain).key) && !p.secondaryDomains.some((d) => s.track!.includes(d))) return false;
  if (s.theme?.length && !s.theme.some((t) => p.themes.includes(t))) return false;
  if (s.kind && p.kind !== s.kind) return false;
  if (s.branch?.length && !(p.branch && s.branch.includes(p.branch))) return false;
  const prof = profileOf(p);
  if (s.build && (s.build === "hardware") !== prof.hardware) return false;
  if (s.tech && !prof.techs.some((t) => t.slug === s.tech)) return false;
  return true;
}

/** Real counts for a locked list: total, per domain, per theme. */
export function countScope(items: Countable[], s: Scope = {}) {
  const scoped = items.filter((p) => inScope(p, s));
  const domains: Record<string, number> = {};
  const themes: Record<string, number> = {};
  for (const p of scoped) {
    const k = trackOf(p.domain).key;
    domains[k] = (domains[k] ?? 0) + 1;
    for (const t of p.themes) themes[t] = (themes[t] ?? 0) + 1;
  }
  return { total: scoped.length, ideas: scoped.filter((p) => p.kind === "topic").length, domains, themes };
}

/** Illustrations for the blurred placeholder cards: the first matching records' art, never their names. */
export function previewsFor(items: LockedItem[], s: Scope = {}, n = 6): Pick<LockedItem, "kind" | "domain" | "visual">[] {
  return items.filter((p) => inScope(p, s)).slice(0, n).map((p) => ({ kind: p.kind, domain: p.domain, visual: p.visual }));
}
