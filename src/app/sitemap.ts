import type { MetadataRoute } from "next";
import { abs, SERVICES } from "@/lib/site";
import { listArticles } from "@/lib/api/services";
import { getCatalogue } from "@/lib/projects-data";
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

/** Published content only: the project catalogue, static guides/technologies and published articles. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ items }, articles] = await Promise.all([getCatalogue(), allArticles()]);
  const now = new Date();
  const statics: [string, number][] = [
    ["/", 1], ["/projects", 0.9], ["/finder", 0.8], ["/project-topics", 0.7], ["/technologies", 0.7], ["/learn", 0.7],
    ["/checklist", 0.5], ["/services", 0.6], ["/about", 0.5], ["/contact", 0.6], ["/custom-project", 0.5], ["/faq", 0.4],
    ["/knowledge", 0.4], ["/privacy-policy", 0.2], ["/terms", 0.2], ["/cookie-policy", 0.2],
  ];
  return [
    ...statics.map(([p, priority]) => ({ url: abs(p), lastModified: now, priority })),
    ...items.map((p) => ({ url: abs(`/projects/${p.slug}`), lastModified: p.updatedAt ? new Date(p.updatedAt) : now, priority: 0.8 })),
    ...TECH.map((t) => ({ url: abs(`/technologies/${t.slug}`), lastModified: now, priority: 0.6 })),
    ...GUIDES.map((g) => ({ url: abs(`/learn/${g.slug}`), lastModified: now, priority: 0.6 })),
    ...SERVICES.map((s) => ({ url: abs(`/services/${s.slug}`), lastModified: now, priority: 0.5 })),
    ...articles.map((a) => ({ url: abs(`/articles/${a.slug}`), lastModified: a.updatedAt ? new Date(a.updatedAt) : now, priority: 0.5 })),
  ];
}
