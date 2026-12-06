import type { MetadataRoute } from "next";
import { abs, SERVICES } from "@/lib/site";
import { listArticles } from "@/lib/api/services";
import { getProjectIndex } from "@/lib/projects-data";
import { TECH } from "@/lib/tech";
import { GUIDES } from "@/lib/guides";
import type { Article } from "@/lib/api/types";

export const dynamic = "force-dynamic";

async function allArticles(): Promise<Article[]> {
  const first = await listArticles(1);
  if (!first.ok) return [];
  const rows = [...first.data.items];
  const pageCount = Math.ceil(first.data.total / Math.max(1, first.data.pageSize));
  for (let page = 2; page <= pageCount; page += 1) {
    const next = await listArticles(page);
    if (!next.ok) break;
    rows.push(...next.data.items);
  }
  return rows;
}

/**
 * Published content only: the project catalogue, static guides/technologies and published articles.
 * lastModified is given only where a real edit date exists (articles). Stamping every URL with "now" on each request
 * told search engines that every page changed constantly, which makes them ignore the field; omitting it is accurate.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [items, articles] = await Promise.all([getProjectIndex(), allArticles()]);
  const statics: [string, number][] = [
    ["/", 1], ["/projects", 0.9], ["/finder", 0.8], ["/technologies", 0.7], ["/learn", 0.7],
    ["/checklist", 0.5], ["/services", 0.6], ["/about", 0.5], ["/contact", 0.6], ["/custom-project", 0.5], ["/faq", 0.4],
    ["/knowledge", 0.4], ["/privacy-policy", 0.2], ["/terms", 0.2], ["/cookie-policy", 0.2],
  ];
  return [
    ...statics.map(([p, priority]) => ({ url: abs(p), priority })),
    // Project pages are public teasers (title + one-line summary); the lists and details stay locked.
    // Topic-only ideas are noindex until enriched, so only detailed projects are listed.
    ...items.filter((p) => p.kind === "detailed").map((p) => ({ url: abs(`/projects/${p.slug}`), priority: p.domain === "iot" ? 0.85 : 0.8 })),
    ...TECH.map((t) => ({ url: abs(`/technologies/${t.slug}`), priority: 0.6 })),
    ...GUIDES.map((g) => ({ url: abs(`/learn/${g.slug}`), priority: 0.6 })),
    ...SERVICES.map((s) => ({ url: abs(`/services/${s.slug}`), priority: 0.5 })),
    ...articles.map((a) => ({ url: abs(`/articles/${a.slug}`), ...(a.updatedAt ? { lastModified: new Date(a.updatedAt) } : {}), priority: 0.5 })),
  ];
}
