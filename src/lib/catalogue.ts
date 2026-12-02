import raw from "@/data/catalogue.json";
import type { Project } from "@/lib/api/types";
import { isHardware, techsFor } from "@/lib/tech";

/**
 * The project catalogue.
 *
 * Source of truth, in order:
 *  1. Published records from the Spring Boot API (when the API is reachable).
 *  2. The 20 project records published on the live website (www.theprojectsolution.in),
 *     captured verbatim into src/data/catalogue.json by scripts/parse-live-catalogue.cjs.
 *
 * An API record with the same slug replaces the captured record. Nothing here invents
 * difficulty, ratings, popularity or deliverables; every derived field is computed from
 * the listed technologies and is explained wherever it is shown.
 */

export type CatalogueProject = Project & {
  deliverables?: string[];
  sourceUrl?: string;
  /** "live-site" for captured records, "api" for database records. */
  origin: "live-site" | "api";
};

export type Track = { key: string; label: string; color: string; soft: string; text: string };

/** Colour coding for project tracks, derived from the live brand palette. */
export const TRACKS: Record<string, Track> = {
  android: { key: "android", label: "Android", color: "#e66c4f", soft: "#fdebe4", text: "#9a3a22" },
  python: { key: "python", label: "Python", color: "#c9971f", soft: "#fbf1d6", text: "#7a5608" },
  web: { key: "web", label: "Web Development", color: "#345fe9", soft: "#e6ecfd", text: "#2346b8" },
  "ai-ml": { key: "ai-ml", label: "AI / ML", color: "#702b70", soft: "#f4e5f2", text: "#702b70" },
  iot: { key: "iot", label: "IoT", color: "#087f66", soft: "#ddf1ea", text: "#066552" },
  blockchain: { key: "blockchain", label: "Blockchain", color: "#3b2a45", soft: "#ece6ef", text: "#3b2a45" },
  other: { key: "other", label: "Engineering", color: "#5f5763", soft: "#eee8ea", text: "#4a434d" },
};

export function trackOf(category?: string): Track {
  const c = (category ?? "").toLowerCase();
  if (c.includes("android") || c.includes("mobile")) return TRACKS.android;
  if (c.includes("block")) return TRACKS.blockchain;
  if (c.includes("ai") || c.includes("ml") || c.includes("machine") || c.includes("data")) return TRACKS["ai-ml"];
  if (c.includes("iot") || c.includes("embedded") || c.includes("electronic") || c.includes("arduino")) return TRACKS.iot;
  if (c.includes("web")) return TRACKS.web;
  if (c.includes("python")) return TRACKS.python;
  return TRACKS.other;
}

type RawProject = (typeof raw.projects)[number];

function fromLive(p: RawProject): CatalogueProject {
  return {
    id: p.slug,
    slug: p.slug,
    title: p.title,
    abstract: p.abstract,
    category: p.category,
    categorySlug: p.categorySlug,
    branch: p.branch,
    projectType: p.projectType,
    technologies: p.technologies,
    features: p.features,
    deliverables: p.deliverables,
    sourceUrl: p.sourceUrl,
    origin: "live-site",
  };
}

export const LIVE_CATALOGUE: CatalogueProject[] = raw.projects.map(fromLive);
export const CATALOGUE_SOURCE = { url: raw.source, capturedAt: raw.capturedAt };

/** Merge API records over captured records (API wins on slug), keeping live-site order. */
export function mergeCatalogue(api: Project[] = []): CatalogueProject[] {
  const bySlug = new Map(api.map((p) => [p.slug, { ...p, origin: "api" as const }]));
  const merged: CatalogueProject[] = LIVE_CATALOGUE.map((p) => bySlug.get(p.slug) ?? p);
  for (const p of api) if (!LIVE_CATALOGUE.some((l) => l.slug === p.slug)) merged.push({ ...p, origin: "api" });
  return merged;
}

export const findLive = (slug: string) => LIVE_CATALOGUE.find((p) => p.slug === slug);

/** Transparent facts derived only from a record's own technology list. */
export function profileOf(p: Pick<Project, "technologies">) {
  const techs = techsFor(p.technologies);
  const hardware = isHardware(p.technologies);
  return {
    techs,
    hardware,
    build: hardware ? "Hardware + software" : "Software only",
    stackSize: p.technologies?.length ?? 0,
  };
}

/** Lightweight, client-safe shape used by interactive discovery tools. */
export type DiscoveryItem = {
  slug: string;
  title: string;
  abstract?: string;
  category?: string;
  branch?: string;
  technologies: string[];
  techSlugs: string[];
  hardware: boolean;
  features: string[];
  deliverables: string[];
  track: string;
  order: number;
};

export function toDiscovery(list: CatalogueProject[]): DiscoveryItem[] {
  return list.map((p, i) => {
    const prof = profileOf(p);
    return {
      slug: p.slug,
      title: p.title,
      abstract: p.abstract,
      category: p.category,
      branch: p.branch,
      technologies: p.technologies ?? [],
      techSlugs: prof.techs.map((t) => t.slug),
      hardware: prof.hardware,
      features: p.features ?? [],
      deliverables: p.deliverables ?? [],
      track: trackOf(p.category).key,
      order: i,
    };
  });
}
