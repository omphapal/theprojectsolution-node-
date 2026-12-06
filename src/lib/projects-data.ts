import fallback from "@/data/catalogue-teasers.json";
import { api, qs } from "@/lib/api/client";
import { catalogueOrder, countScope, normaliseProject, summaryOf, toLocked, type CatalogueProject, type LockedItem, type RawProject } from "@/lib/catalogue";

/**
 * Server-side catalogue access (server components and route handlers only; never import from a client component).
 *
 * The catalogue is locked until a visitor submits the short form, so server-rendered pages never list project names:
 *  - getCatalogueShape(): every record in its locked shape (domain, kind, themes, stack, illustration) for real counts
 *    and placeholder art. No slug, title or abstract.
 *  - getCatalogueProject(slug): one project's public teaser (title + one-line summary) for its own page and for search engines.
 *  - getProjectIndex(): slugs only, for the sitemap and pre-rendering.
 * The readable list is fetched in the browser, through the visitor's own HttpOnly session (components/access).
 *
 * Source: the MySQL-backed API; if it is unreachable, the generated dataset the database importer loads (same records).
 */
type Seed = RawProject & { order: number };
const FALLBACK: (CatalogueProject & { order: number })[] = (fallback.projects as unknown as Seed[])
  .map((p) => ({ ...normaliseProject(p), order: p.order }))
  .sort(catalogueOrder);

export async function getCatalogueShape(): Promise<{ items: LockedItem[]; apiOk: boolean }> {
  // Called without the visitor's cookie, so the API answers with the locked shape.
  const res = await api.get<{ items: Partial<LockedItem>[]; total: number; locked?: boolean }>(`/catalogue/projects${qs({ pageSize: 1000 })}`, { revalidate: 300 });
  if (res.ok && Array.isArray(res.data?.items) && res.data.items.length) return { items: res.data.items.map(toLocked), apiOk: true };
  return { items: FALLBACK.map(toLocked), apiOk: false };
}

export async function getCatalogueProject(slug: string): Promise<{ project: CatalogueProject | null; apiDown: boolean }> {
  const res = await api.get<RawProject>(`/catalogue/projects/${encodeURIComponent(slug)}`, { revalidate: 300 });
  if (res.ok && res.data?.slug) return { project: normaliseProject(res.data), apiDown: false };
  const local = FALLBACK.find((p) => p.slug === slug);
  return { project: local ? { ...local, abstract: summaryOf(local.abstract) } : null, apiDown: !res.ok && res.status !== 404 };
}

export async function getProjectIndex(): Promise<{ slug: string; kind: "detailed" | "topic"; domain?: string }[]> {
  const res = await api.get<{ slug: string; kind: string }[]>("/catalogue/sitemap", { revalidate: 3600 });
  if (res.ok && Array.isArray(res.data) && res.data.length) return res.data.map((p) => ({ slug: p.slug, kind: p.kind === "topic" ? "topic" : "detailed" }));
  return FALLBACK.map((p) => ({ slug: p.slug, kind: p.kind, domain: p.domain }));
}

/** Real counts per domain and IoT theme, from the locked shape. */
export async function getCounts(items?: LockedItem[]) {
  const list = items ?? (await getCatalogueShape()).items;
  const all = countScope(list);
  const iot = countScope(list, { track: ["iot", "embedded"] });
  const hardware = list.filter((p) => ["iot", "embedded", "robotics"].includes(p.domain)).length;
  return { total: all.total, domains: all.domains, iotThemes: iot.themes, hardware, ideas: all.ideas };
}
