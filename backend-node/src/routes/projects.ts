import { db, tx, type Db, type Params } from "../database/pool";
import { boolMap, stringMap } from "../http/body";
import { Res, type Ctx } from "../http/context";
import { HttpError, badRequest } from "../http/errors";
import type { Router } from "../http/router";
import { audit } from "../services/audit";
import { invalidateCatalogue } from "../services/catalogue/store";
import { hasAccess } from "../services/leads";
import { instant, javaString, parseObject } from "../utils/text";

/** ProjectController + ProjectService (legacy project list and the admin project editor), and TaxonomyController. */

type Obj = Record<string, unknown>;
type ProjectRow = {
  id: number; slug: string; title: string; abstract: string | null; category: string | null; branch: string | null; degree: string | null;
  project_type: string | null; thumbnail_url: string | null; featured: boolean; status: string; published: boolean; display_order: number;
  seo_title: string | null; meta_description: string | null; details_json: string; published_at: Date | null; updated_at: Date | null;
};
const COLUMNS = "id, slug, title, abstract, category, branch, degree, project_type, thumbnail_url, featured, status, published, display_order, seo_title, meta_description, details_json, published_at, updated_at";

/** Fields any visitor may see; everything else in details_json is the gated full detail. */
const PUBLIC_FIELDS = new Set(["id", "slug", "title", "abstract", "category", "branch", "degree", "projectType", "thumbnailUrl", "featured", "status", "published",
  "displayOrder", "seoTitle", "metaDescription", "publishedAt", "updatedAt", "technologies", "themes"]);

function toMap(p: ProjectRow): Obj {
  const r: Obj = parseObject(p.details_json);
  const put = (k: string, v: unknown) => { if (v !== null && v !== undefined) r[k] = v; };
  r.id = p.id; r.slug = p.slug; r.title = p.title;
  put("abstract", p.abstract); put("category", p.category); put("branch", p.branch); put("degree", p.degree); put("projectType", p.project_type); put("thumbnailUrl", p.thumbnail_url);
  r.featured = p.featured; r.status = p.status; r.published = p.published; r.displayOrder = p.display_order;
  put("seoTitle", p.seo_title); put("metaDescription", p.meta_description);
  if (p.published_at) r.publishedAt = instant(p.published_at);
  if (p.updated_at) r.updatedAt = instant(p.updated_at);
  return r;
}

const teaser = (full: Obj) => Object.fromEntries(Object.entries(full).filter(([k]) => PUBLIC_FIELDS.has(k)));

const blank = (s: string | null) => s === null || s.trim() === "";

async function find(publicOnly: boolean, q: string | null, category: string | null, branch: string | null, degree: string | null, type: string | null,
  technology: string | null, featured: boolean, status: string | null, sort: string | null, page: number, pageSize: number) {
  const safePage = Math.max(0, page - 1), safeSize = Math.max(1, Math.min(pageSize, 50));
  const order = sort !== null && sort.toLowerCase() === "featured" ? "featured DESC, display_order ASC, updated_at DESC" : "updated_at DESC, id ASC";
  const where: string[] = [];
  const args: Params = [];
  if (publicOnly) where.push("published = TRUE AND status = 'PUBLISHED'");
  if (!publicOnly && !blank(status)) { where.push("status = ?"); args.push(status); }
  const eq = (col: string, v: string | null) => { if (!blank(v)) { where.push(`LOWER(COALESCE(${col},'')) = LOWER(?)`); args.push(v); } };
  eq("category", category); eq("branch", branch); eq("degree", degree); eq("project_type", type);
  if (!blank(q)) {
    const bq = q!.trim().slice(0, 120);
    where.push("(LOWER(title) LIKE LOWER(CONCAT('%',?,'%')) OR LOWER(COALESCE(abstract,'')) LIKE LOWER(CONCAT('%',?,'%')) OR LOWER(COALESCE(details_json,'')) LIKE LOWER(CONCAT('%',?,'%')))");
    args.push(bq, bq, bq);
  }
  if (!blank(technology)) { where.push("LOWER(COALESCE(details_json,'')) LIKE LOWER(CONCAT('%',?,'%'))"); args.push(technology!.trim().slice(0, 80)); }
  if (featured) where.push("featured = TRUE");
  const w = where.length ? ` WHERE ${where.join(" AND ")}` : "";
  const database = db();
  const total = Number(await database.scalar(`SELECT COUNT(*) FROM projects${w}`, args));
  const rows = await database.query<ProjectRow>(`SELECT ${COLUMNS} FROM projects${w} ORDER BY ${order} LIMIT ? OFFSET ?`, [...args, safeSize, safePage * safeSize]);
  const items = rows.map((p) => (publicOnly ? teaser(toMap(p)) : toMap(p)));
  return { items, total, page: safePage + 1, pageSize: safeSize };
}

async function requireAccess(ctx: Ctx) {
  if (!(await hasAccess(ctx))) throw new HttpError(403, "CATALOGUE_LOCKED");
}

async function bySlug(slug: string): Promise<Obj> {
  const p = await db().one<ProjectRow>(`SELECT ${COLUMNS} FROM projects WHERE slug = ? AND published = TRUE AND status = 'PUBLISHED'`, [slug]);
  if (!p) throw new HttpError(404, "Project not found");
  return teaser(toMap(p));
}

async function get(database: Db, id: number): Promise<ProjectRow> {
  const p = await database.one<ProjectRow>(`SELECT ${COLUMNS} FROM projects WHERE id = ? FOR UPDATE`, [id]);
  if (!p) throw new HttpError(404, "Project not found");
  return p;
}

const reread = async (database: Db, id: number) => toMap((await database.one<ProjectRow>(`SELECT ${COLUMNS} FROM projects WHERE id = ?`, [id]))!);

const textOf = (o: unknown) => (o === null || o === undefined ? null : javaString(o).trim());
function intOf(o: unknown): number {
  if (o === null || o === undefined) return 0;
  const s = javaString(o);
  return /^[-+]?\d{1,10}$/.test(s) && Math.abs(Number(s)) <= 2_147_483_647 ? Number(s) : 0;
}

const NON_DETAIL = ["id", "title", "slug", "abstract", "category", "branch", "degree", "projectType", "thumbnailUrl", "featured", "displayOrder", "seoTitle",
  "metaDescription", "status", "published", "publishedAt", "createdAt", "updatedAt"];

/** Validated column values; editing always returns the project to DRAFT (unpublished). */
function apply(body: Obj): Params {
  const title = textOf(body.title), slug = textOf(body.slug);
  if (title === null || title === "" || title.length > 220) throw badRequest("Title is required (maximum 220 characters).");
  if (slug === null || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180) throw badRequest("Slug must contain lowercase letters, numbers, and hyphens.");
  const details: Obj = { ...body };
  for (const f of NON_DETAIL) delete details[f];
  return [slug, title, textOf(body.abstract), textOf(body.category), textOf(body.branch), textOf(body.degree), textOf(body.projectType), textOf(body.thumbnailUrl),
    body.featured === true, intOf(body.displayOrder), textOf(body.seoTitle), textOf(body.metaDescription), JSON.stringify(details)];
}

const SET = `slug = ?, title = ?, abstract = ?, category = ?, branch = ?, degree = ?, project_type = ?, thumbnail_url = ?, featured = ?, display_order = ?,
  seo_title = ?, meta_description = ?, details_json = ?, status = 'DRAFT', published = FALSE, published_at = NULL`;

async function create(ctx: Ctx) {
  const values = apply(await ctx.json());
  return tx(async (database) => {
    const r = await database.update(`INSERT INTO projects SET ${SET}, version = 0`, values);
    await audit(database, ctx, "CREATE", "PROJECT", r.insertId);
    invalidateCatalogue();
    return Res.created(await reread(database, r.insertId));
  });
}

async function update(ctx: Ctx) {
  const id = ctx.id();
  const values = apply(await ctx.json());
  return tx(async (database) => {
    await get(database, id);
    await database.update(`UPDATE projects SET ${SET}, version = version + 1 WHERE id = ?`, [...values, id]);
    await audit(database, ctx, "UPDATE", "PROJECT", id);
    invalidateCatalogue();
    return reread(database, id);
  });
}

async function publish(ctx: Ctx) {
  const id = ctx.id();
  const body = boolMap(await ctx.json());
  const value = body.published;
  if (value === null || value === undefined) throw badRequest("published is required");
  return tx(async (database) => {
    const p = await get(database, id);
    if (value && (!p.title || p.title.trim() === "" || !p.slug || p.slug.trim() === "" || !p.abstract || p.abstract.trim() === ""))
      throw new Error("A project needs a title, slug, and summary before publishing."); // IllegalStateException → 500 in Java as well
    await database.update(`UPDATE projects SET published = ?, status = ?, published_at = ${value ? "COALESCE(published_at, CURRENT_TIMESTAMP(6))" : "NULL"},
      version = version + 1 WHERE id = ?`, [value, value ? "PUBLISHED" : "UNPUBLISHED", id]);
    await audit(database, ctx, value ? "PUBLISH" : "UNPUBLISH", "PROJECT", id);
    invalidateCatalogue();
    return reread(database, id);
  });
}

async function status(ctx: Ctx) {
  const id = ctx.id();
  const next = stringMap(await ctx.json()).status ?? null;
  return tx(async (database) => {
    await get(database, id);
    if (next !== "DRAFT" && next !== "ARCHIVED") throw new Error("Status must be DRAFT or ARCHIVED."); // IllegalArgumentException → 500 in Java
    await database.update(`UPDATE projects SET status = ?, published = FALSE${next === "DRAFT" ? ", published_at = NULL" : ""}, version = version + 1 WHERE id = ?`, [next, id]);
    await audit(database, ctx, next, "PROJECT", id);
    invalidateCatalogue();
    return reread(database, id);
  });
}

// ---------------------------------------------------------------------------------------------------- taxonomy

const PUBLIC_KINDS: Record<string, string> = { domains: "DOMAIN", branches: "BRANCH", degrees: "DEGREE", "project-types": "PROJECT_TYPE", technologies: "TECHNOLOGY" };
const ADMIN_KINDS: Record<string, string> = { domains: "DOMAIN", branches: "BRANCH", technologies: "TECHNOLOGY" };

type TaxRow = { id: number; slug: string; name: string; description: string | null; image_url: string | null };
function row(t: TaxRow, count: number | null): Obj {
  const m: Obj = { id: t.id, slug: t.slug, name: t.name };
  if (t.description !== null) m.description = t.description;
  if (t.image_url !== null) m.imageUrl = t.image_url;
  if (count !== null) m.projectCount = count;
  return m;
}

function publicTaxonomy(route: string) {
  return async () => (await db().query<TaxRow>("SELECT id, slug, name, description, image_url FROM taxonomies WHERE kind = ? AND active = TRUE ORDER BY display_order ASC, name ASC",
    [PUBLIC_KINDS[route]])).map((t) => row(t, null));
}

function adminTaxonomyList(route: string) {
  return async (ctx: Ctx) => {
    const kind = ADMIN_KINDS[route];
    const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 20), q = ctx.q("q");
    const p = Math.max(page - 1, 0), size = Math.min(Math.max(pageSize, 1), 100);
    const search = q !== null && q.trim() !== "";
    // Spring Data "ContainingIgnoreCase" escapes LIKE wildcards in the value.
    const like = search ? `%${q!.trim().toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%` : "";
    const where = search ? "(kind = ? AND LOWER(name) LIKE ? ESCAPE '\\\\') OR (kind = ? AND LOWER(slug) LIKE ? ESCAPE '\\\\')" : "kind = ?";
    const args: Params = search ? [kind, like, kind, like] : [kind];
    const database = db();
    const total = Number(await database.scalar(`SELECT COUNT(*) FROM taxonomies WHERE ${where}`, args));
    const items = await database.query<TaxRow>(`SELECT id, slug, name, description, image_url FROM taxonomies WHERE ${where} ORDER BY display_order ASC, name ASC LIMIT ? OFFSET ?`,
      [...args, size, p * size]);
    return { items: items.map((t) => row(t, 0)), total, page: p + 1, pageSize: size };
  };
}

function adminTaxonomyCreate(route: string) {
  return async (ctx: Ctx) => {
    const kind = ADMIN_KINDS[route];
    const body = await ctx.json();
    const slug = textOf(body.slug), name = textOf(body.name);
    if (slug === null || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || name === null || name === "") throw badRequest("A valid slug and name are required.");
    return tx(async (database) => {
      const r = await database.update("INSERT INTO taxonomies (kind, slug, name, description, image_url, display_order, active) VALUES (?, ?, ?, ?, ?, ?, TRUE)",
        [kind, slug, name, textOf(body.description), textOf(body.imageUrl), intOf(body.displayOrder)]);
      await audit(database, ctx, "CREATE", `TAXONOMY_${kind}`, r.insertId);
      return Res.created(row({ id: r.insertId, slug, name, description: textOf(body.description), image_url: textOf(body.imageUrl) }, 0));
    });
  };
}

export function register(r: Router) {
  r.get("/projects", async (ctx) => {
    await requireAccess(ctx);
    const featured = ctx.q("featured");
    return find(true, ctx.q("q"), ctx.q("category"), ctx.q("branch"), ctx.q("degree"), ctx.q("type"), ctx.q("technology"),
      featured !== null && featured !== "" && ctx.bool("featured", false), null, ctx.q("sort"), ctx.int("page", 1), ctx.int("pageSize", 20));
  });
  r.get("/projects/:slug", (ctx) => bySlug(ctx.params.slug));
  r.get("/projects/:slug/related", async (ctx) => {
    const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 6);
    await requireAccess(ctx);
    const current = await bySlug(ctx.params.slug);
    const category = current.category === undefined || current.category === null ? "" : String(current.category);
    return find(true, null, category.trim() === "" ? null : category, null, null, null, null, false, null, "featured", page, Math.min(pageSize, 12));
  });
  r.get("/admin/projects", (ctx) => find(false, ctx.q("q"), ctx.q("category"), null, null, null, null, false, ctx.q("status"), ctx.q("sort"),
    ctx.int("page", 1), ctx.int("pageSize", 20)));
  r.post("/admin/projects", create);
  r.get("/admin/projects/:id", async (ctx) => { const id = ctx.id(); return toMap(await get(db(), id)); });
  r.put("/admin/projects/:id", update);
  r.patch("/admin/projects/:id/publish", publish);
  r.patch("/admin/projects/:id/status", status);

  for (const route of Object.keys(PUBLIC_KINDS)) r.get(`/${route}`, publicTaxonomy(route));
  for (const route of Object.keys(ADMIN_KINDS)) {
    r.get(`/admin/${route}`, adminTaxonomyList(route));
    r.post(`/admin/${route}`, adminTaxonomyCreate(route));
  }
}
