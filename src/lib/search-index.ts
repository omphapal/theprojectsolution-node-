import { TECH } from "@/lib/tech";
import { GUIDES } from "@/lib/guides";

export type SearchEntry = { label: string; href: string; kind: "Project" | "Technology" | "Guide" | "Page"; meta?: string; terms: string };

const PAGES: [string, string, string][] = [
  ["Unlock Projects", "/finder", "project finder wizard requirements recommendations match"],
  ["Customize My Project", "/custom-project", "custom project idea github repository upload images pdf requirements"],
  ["IoT & Embedded projects", "/projects?track=iot&track=embedded", "iot embedded arduino esp32 raspberry pi sensors"],
  ["Project ideas", "/projects?kind=topic", "idea lab topic bank ideas list"],
  ["Compare projects", "/compare", "side by side comparison"],
  ["Preparation checklist", "/checklist", "progress tracker stages"],
  ["Saved projects", "/shortlist", "shortlist bookmarks"],
  ["Services", "/services", "documentation ieee internship workshop mini project"],
  ["Contact & WhatsApp", "/contact", "enquiry phone email address"],
];

/**
 * Compact index sent to the header search: technologies, guides and pages. No project names: those are searched
 * through the API with the visitor's own session, and only once the catalogue is unlocked.
 */
export function buildSearchIndex(): SearchEntry[] {
  return [
    ...TECH.map((t) => ({ label: t.name, href: `/technologies/${t.slug}`, kind: "Technology" as const, meta: t.group, terms: `${t.name} ${t.group}`.toLowerCase() })),
    ...GUIDES.map((g) => ({ label: g.title, href: `/learn/${g.slug}`, kind: "Guide" as const, meta: `${g.minutes} min read`, terms: g.title.toLowerCase() })),
    ...PAGES.map(([label, href, extra]) => ({ label, href, kind: "Page" as const, terms: `${label} ${extra}`.toLowerCase() })),
  ];
}
