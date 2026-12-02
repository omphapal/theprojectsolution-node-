import type { MetadataRoute } from "next";
import { abs, SERVICES, slugify } from "@/lib/site";
import { listArticles, listBranches, listDomains, listProjects, listTechnologies } from "@/lib/api/services";
import type { Article, Project } from "@/lib/api/types";

export const dynamic = "force-dynamic";

async function allProjects(): Promise<Project[]> {
  const pageSize = 100;
  const first = await listProjects({ page: 1, pageSize }, 60);
  if (!first.ok) return [];
  const rows = [...first.data.items];
  const pageCount = Math.ceil(first.data.total / Math.max(1, first.data.pageSize));
  for (let page = 2; page <= pageCount; page += 1) {
    const next = await listProjects({ page, pageSize }, 60);
    if (!next.ok) return [];
    rows.push(...next.data.items);
  }
  return rows;
}

async function allArticles(): Promise<Article[]> {
  const first = await listArticles(1);
  if (!first.ok) return [];
  const rows = [...first.data.items];
  const pageCount = Math.ceil(first.data.total / Math.max(1, first.data.pageSize));
  for (let page = 2; page <= pageCount; page += 1) {
    const next = await listArticles(page);
    if (!next.ok) return [];
    rows.push(...next.data.items);
  }
  return rows;
}

/** Built only from PUBLISHED backend content. Unpublished/private records never appear. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [projects, domains, branches, technologies, articles] = await Promise.all([allProjects(), listDomains(), listBranches(), listTechnologies(), allArticles()]);
  const now = new Date();
  const statics = ["/", "/projects", "/project-topics", "/domains", "/branches", "/technologies", "/resources", "/services", "/showcase", "/about", "/knowledge", "/faq", "/contact", "/custom-project", "/privacy-policy", "/terms", "/cookie-policy"];
  return [
    ...statics.map((p) => ({ url: abs(p), lastModified: now })),
    ...SERVICES.map((s) => ({ url: abs(`/services/${s.slug}`), lastModified: now })),
    ...(domains.ok ? domains.data.map((d) => ({ url: abs(`/domains/${d.slug}`), lastModified: now })) : []),
    ...(branches.ok ? branches.data.map((d) => ({ url: abs(`/branches/${d.slug}`), lastModified: now })) : []),
    ...(technologies.ok ? technologies.data.map((t) => ({ url: abs(`/technologies/${t.slug || slugify(t.name)}`), lastModified: now })) : []),
    ...projects.map((p) => ({ url: abs(`/projects/${p.slug}`), lastModified: p.updatedAt ? new Date(p.updatedAt) : now })),
    ...articles.map((a) => ({ url: abs(`/articles/${a.slug}`), lastModified: a.updatedAt ? new Date(a.updatedAt) : now })),
  ];
}
