import type { CatalogueProject } from "@/lib/catalogue";
import { TECH } from "@/lib/tech";
import { GUIDES } from "@/lib/guides";

export type SearchEntry = { label: string; href: string; kind: "Project" | "Technology" | "Guide" | "Page"; meta?: string; terms: string };

const PAGES: [string, string, string][] = [
  ["Project Finder", "/finder", "answer 6 questions, get matched projects"],
  ["Idea Lab — 668 topic ideas", "/project-topics", "topic bank ideas list"],
  ["Compare projects", "/compare", "side by side comparison"],
  ["Preparation checklist", "/checklist", "progress tracker stages"],
  ["Saved projects", "/shortlist", "shortlist bookmarks"],
  ["Services", "/services", "documentation ieee internship workshop mini project"],
  ["Contact & WhatsApp", "/contact", "enquiry phone email address"],
  ["Share your own idea", "/custom-project", "custom project brief"],
];

/** Compact index sent to the header search (titles only, no bodies). */
export function buildSearchIndex(projects: CatalogueProject[]): SearchEntry[] {
  return [
    ...projects.map((p) => ({ label: p.title, href: `/projects/${p.slug}`, kind: "Project" as const, meta: p.category, terms: [p.title, p.category, p.branch, ...(p.technologies ?? [])].join(" ").toLowerCase() })),
    ...TECH.map((t) => ({ label: t.name, href: `/technologies/${t.slug}`, kind: "Technology" as const, meta: t.group, terms: `${t.name} ${t.group}`.toLowerCase() })),
    ...GUIDES.map((g) => ({ label: g.title, href: `/learn/${g.slug}`, kind: "Guide" as const, meta: `${g.minutes} min read`, terms: g.title.toLowerCase() })),
    ...PAGES.map(([label, href, extra]) => ({ label, href, kind: "Page" as const, terms: `${label} ${extra}`.toLowerCase() })),
  ];
}
