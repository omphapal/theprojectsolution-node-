import { api, qs } from "./client";
import { E } from "./endpoints";
import type { Article, Faq, PageContent, Paged, Project, SiteContent, SiteSettings, Taxonomy, Technology, Testimonial } from "./types";

/** Accepts either a bare array or a Spring Page ({content,totalElements,...}) or {items,total}. */
export function normalizeList<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.items)) return o.items as T[];
    if (Array.isArray(o.content)) return o.content as T[];
  }
  return [];
}

export function normalizePage<T>(raw: unknown, fallbackPage = 1, fallbackSize = 12): Paged<T> {
  const items = normalizeList<T>(raw);
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, number | undefined>;
  return {
    items,
    total: o.total ?? o.totalElements ?? items.length,
    page: (o.page ?? (o.number !== undefined ? o.number + 1 : undefined)) ?? fallbackPage,
    pageSize: o.pageSize ?? o.size ?? fallbackSize,
  };
}

export type ProjectQuery = {
  q?: string;
  category?: string;
  branch?: string;
  degree?: string;
  technology?: string;
  type?: string;
  sort?: string;
  featured?: boolean;
  page?: number;
  pageSize?: number;
};

export async function listProjects(query: ProjectQuery = {}, revalidate = 60) {
  const res = await api.get<unknown>(
    E.projects + qs({ ...query, featured: query.featured ? "true" : undefined, pageSize: query.pageSize ?? 12 }),
    { revalidate },
  );
  if (!res.ok) return res;
  return { ...res, data: normalizePage<Project>(res.data, query.page ?? 1, query.pageSize ?? 12) };
}

export const getProject = (slug: string) => api.get<Project>(E.project(slug));

export async function listTaxonomy(path: string, revalidate = 300) {
  const res = await api.get<unknown>(path, { revalidate });
  if (!res.ok) return res;
  return { ...res, data: normalizeList<Taxonomy>(res.data) };
}

export const listDomains = () => listTaxonomy(E.domains);
export const listBranches = () => listTaxonomy(E.branches);
export const listDegrees = () => listTaxonomy(E.degrees);
export const listProjectTypes = () => listTaxonomy(E.projectTypes);

export async function listTechnologies() {
  const res = await api.get<unknown>(E.technologies, { revalidate: 300 });
  if (!res.ok) return res;
  return { ...res, data: normalizeList<Technology | string>(res.data).map((t) => (typeof t === "string" ? { name: t } : t)) };
}

export async function listFaqs() {
  const res = await api.get<unknown>(E.faqs, { revalidate: 300 });
  if (!res.ok) return res;
  return { ...res, data: normalizeList<Faq>(res.data) };
}

export async function listTestimonials() {
  const res = await api.get<unknown>(E.testimonials, { revalidate: 300 });
  if (!res.ok) return res;
  return { ...res, data: normalizeList<Testimonial>(res.data) };
}

export async function listArticles(page = 1) {
  const res = await api.get<unknown>(E.articles + qs({ page, pageSize: 12 }), { revalidate: 120 });
  if (!res.ok) return res;
  return { ...res, data: normalizePage<Article>(res.data, page, 12) };
}

export const getArticle = (slug: string) => api.get<Article>(E.article(slug), { revalidate: 120 });
export const getSiteSettings = () => api.get<SiteSettings>(E.siteSettings, { revalidate: 300 });

/** Settings, announcements and promotions in one request. Falls back to settings only when the API is older. */
export async function getSiteContent(): Promise<SiteContent> {
  const r = await api.get<SiteContent>("/content/site", { revalidate: 300 });
  if (r.ok && r.data && typeof r.data === "object") return { settings: r.data.settings ?? {}, announcements: Array.isArray(r.data.announcements) ? r.data.announcements : [], promotions: Array.isArray(r.data.promotions) ? r.data.promotions : [] };
  const s = await getSiteSettings();
  return { settings: s.ok ? s.data : {}, announcements: [], promotions: [] };
}
export const getPage = (slug: string) => api.get<PageContent>(E.page(slug), { revalidate: 300 });
