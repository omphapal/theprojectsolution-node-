import { getProject, listProjects } from "@/lib/api/services";
import { findLive, mergeCatalogue, type CatalogueProject } from "@/lib/catalogue";

/**
 * Server-side catalogue access. Published API records are merged over the captured
 * live-site catalogue. If the API is unreachable the captured records still render,
 * and `apiOk` lets pages say so honestly.
 */
export async function getCatalogue(): Promise<{ items: CatalogueProject[]; apiOk: boolean }> {
  const res = await listProjects({ page: 1, pageSize: 100 }, 60);
  return { items: mergeCatalogue(res.ok ? res.data.items : []), apiOk: res.ok };
}

export async function getCatalogueProject(slug: string): Promise<{ project: CatalogueProject | null; apiDown: boolean }> {
  const res = await getProject(slug);
  if (res.ok && res.data?.slug) return { project: { ...res.data, ...pickLive(slug, res.data), origin: "api" }, apiDown: false };
  const live = findLive(slug);
  return { project: live ?? null, apiDown: !res.ok && res.status !== 404 };
}

/** Keep the live-site deliverables list when an API record does not carry one. */
function pickLive(slug: string, api: object) {
  const live = findLive(slug);
  return live && !("deliverables" in api) ? { deliverables: live.deliverables } : {};
}
