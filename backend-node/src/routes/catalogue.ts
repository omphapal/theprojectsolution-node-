import { Res, type Ctx } from "../http/context";
import { HttpError } from "../http/errors";
import type { Router } from "../http/router";
import * as store from "../services/catalogue/store";
import { hasAccess } from "../services/leads";
import { javaString } from "../utils/text";

/**
 * CatalogueController. The catalogue is locked until a visitor submits one short form; without a lead session the
 * list returns records in their locked shape (no slug, title or abstract), so lists can show real counts but no names.
 */

function text(o: unknown, max: number): string | null {
  if (o === null || o === undefined) return null;
  const s = javaString(o).trim();
  return s.length > max ? s.slice(0, max) : s;
}

async function list(ctx: Ctx) {
  const q = ctx.q("q");
  const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 24);
  const all = await store.search(ctx.q("domain"), ctx.q("theme"), ctx.q("technology"), ctx.q("kind"), q === null ? null : q.slice(0, 120));
  const size = Math.max(1, Math.min(pageSize, 1000));
  const from = Math.min((Math.max(page, 1) - 1) * size, all.length), to = Math.min(from + size, all.length);
  const unlocked = await hasAccess(ctx);
  const items = all.slice(from, to).map((t) => (unlocked ? store.toMap(t) : store.lockedMap(t)));
  // The response differs per visitor, so it must never be stored by a shared cache.
  return new Res(200, { locked: !unlocked, items, total: all.length, page: Math.max(page, 1), pageSize: size },
    { "Cache-Control": "no-store, private", Vary: "Cookie" });
}

async function teaser(ctx: Ctx) {
  const t = await store.bySlug(ctx.params.slug);
  if (t === null) throw new HttpError(404, "Project not found");
  return store.publicMap(t);
}

async function recommend(ctx: Ctx) {
  const body = await ctx.json();
  const domain = text(body.domain, 64);
  const tech = Array.isArray(body.technologies)
    ? body.technologies.slice(0, 20).map((x) => text(x, 60)).filter((x): x is string => x !== null && x.trim() !== "") : [];
  const unlocked = await hasAccess(ctx);
  const items = await store.recommend(domain, text(body.projectType, 64), tech, text(body.requirements, 2000), text(body.branch, 140), 6, !unlocked);
  return { locked: !unlocked, items };
}

async function projectTypes(ctx: Ctx) {
  const raw = ctx.q("domain");
  const d = raw === null ? null : raw.trim().toLowerCase();
  const items = d === null || !store.isDomain(d) ? [] : (await store.projectTypes(d)).map((t) => ({ key: t.key, label: t.label, count: t.count }));
  return new Res(200, { domain: d ?? "", items }, { "Cache-Control": "max-age=300, public" });
}

export function register(r: Router) {
  r.get("/catalogue/projects", list);
  r.get("/catalogue/projects/:slug", teaser);
  r.get("/catalogue/sitemap", async () => (await store.all()).map((t) => ({ slug: t.slug, kind: t.kind })));
  r.get("/catalogue/domains", () => store.domainCounts());
  r.get("/catalogue/themes", (ctx) => store.themeCounts(ctx.q("domain")));
  r.post("/catalogue/recommend", recommend);
  r.get("/catalogue/project-types", projectTypes);
}
