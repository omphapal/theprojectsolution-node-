import { config } from "../config/env";
import { db, tx, type Db } from "../database/pool";
import { boolMap, stringMap } from "../http/body";
import { Res, type Ctx } from "../http/context";
import { HttpError, badRequest } from "../http/errors";
import type { Router } from "../http/router";
import { audit } from "../services/audit";
import { InvalidContent, TITLE_FIELD, clean, governs } from "../services/contentRules";
import { instant, javaString, offsetMinutes, parseLocalDate, parseObject, strip, todayAt } from "../utils/text";

/** CmsController: public content (FAQs, testimonials, articles, pages, site settings) and the admin content editor. */

type Obj = Record<string, unknown>;
type CmsRow = { id: number; resource_type: string; slug: string | null; title: string; status: string; published: boolean; payload_json: string; updated_at: Date | null };
const COLUMNS = "id, resource_type, slug, title, status, published, payload_json, updated_at";

const ADMIN_TYPES: Record<string, string> = {
  "topic-imports": "TOPIC_IMPORT", students: "STUDENT", "chatbot/conversations": "CHAT_CONVERSATION", faqs: "FAQ", "knowledge-documents": "KNOWLEDGE_DOCUMENT",
  pages: "PAGE", articles: "ARTICLE", testimonials: "TESTIMONIAL", media: "MEDIA", notifications: "NOTIFICATION", seo: "SEO", settings: "SETTING",
  announcements: "ANNOUNCEMENT", promotions: "PROMO",
};
const typeOf = (resource: string) => (Object.hasOwn(ADMIN_TYPES, resource) ? ADMIN_TYPES[resource] : null);

const payload = (r: CmsRow): Obj => parseObject(r.payload_json);

function publicRow(r: CmsRow): Obj {
  const m = payload(r);
  m.id = r.id;
  if (r.slug !== null) m.slug = r.slug;
  if (!("title" in m)) m.title = r.title;
  if (r.updated_at && !("updatedAt" in m)) m.updatedAt = instant(r.updated_at);
  return m;
}

function adminRow(r: CmsRow): Obj {
  const m: Obj = { id: r.id, title: r.title };
  if (r.slug !== null) m.slug = r.slug;
  m.status = r.status; m.published = r.published;
  if (r.updated_at) m.updatedAt = instant(r.updated_at);
  // Only website content carries its fields to the editor; other record types (students, chats) stay summarised.
  if (governs(r.resource_type)) m.content = payload(r);
  return m;
}

const publicRecords = async (type: string) =>
  (await db().query<CmsRow>(`SELECT ${COLUMNS} FROM cms_records WHERE resource_type = ? AND published = TRUE AND status = 'PUBLISHED' ORDER BY updated_at DESC`, [type])).map(publicRow);

async function publicBySlug(type: string, slug: string, missing: string) {
  const r = await db().one<CmsRow>(`SELECT ${COLUMNS} FROM cms_records WHERE resource_type = ? AND slug = ? AND published = TRUE AND status = 'PUBLISHED' LIMIT 1`, [type, slug]);
  if (!r) throw new HttpError(404, missing);
  return publicRow(r);
}

async function siteSettings(): Promise<Obj> {
  const r = await db().one<CmsRow>(`SELECT ${COLUMNS} FROM cms_records WHERE resource_type = 'SETTING' AND published = TRUE AND status = 'PUBLISHED' ORDER BY updated_at DESC LIMIT 1`);
  return r ? payload(r) : {};
}

function active(a: Obj, today: string): boolean {
  const s = a.startsOn, e = a.endsOn;
  const ok = (v: unknown) => v === null || v === undefined || parseLocalDate(javaString(v)) !== null;
  if (!ok(s) || !ok(e)) return false;
  return (s === null || s === undefined || javaString(s) <= today) && (e === null || e === undefined || javaString(e) >= today);
}

async function site() {
  const today = todayAt(offsetMinutes(config().analytics.timezoneOffset));
  return {
    settings: await siteSettings(),
    announcements: (await publicRecords("ANNOUNCEMENT")).filter((a) => active(a, today)).slice(0, 3),
    promotions: (await publicRecords("PROMO")).slice(0, 6),
  };
}

// ---------------------------------------------------------------------------------------------------- admin

async function adminList(ctx: Ctx) {
  const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 20), q = ctx.q("q");
  const type = typeOf(ctx.params.resource);
  if (type === null) throw new HttpError(404, "Admin resource not found");
  const p = Math.max(page - 1, 0), size = Math.min(Math.max(pageSize, 1), 100);
  const search = q !== null && q.trim() !== "";
  const where = search ? "resource_type = ? AND LOWER(title) LIKE ? ESCAPE '\\\\'" : "resource_type = ?";
  const args = search ? [type, `%${q!.trim().toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`] : [type];
  const database = db();
  const total = Number(await database.scalar(`SELECT COUNT(*) FROM cms_records WHERE ${where}`, args));
  const items = await database.query<CmsRow>(`SELECT ${COLUMNS} FROM cms_records WHERE ${where} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`, [...args, size, p * size]);
  return { items: items.map(adminRow), total, page: p + 1, pageSize: size };
}

function cleanOr400(type: string, body: Obj): Obj {
  try { return clean(type, body); } catch (e) { if (e instanceof InvalidContent) throw badRequest(e.message); throw e; }
}

function titleOf(type: string, data: Obj, body: Obj): string {
  const field = Object.hasOwn(TITLE_FIELD, type) ? TITLE_FIELD[type] : null;
  const raw = field !== null ? data[field] : (Object.hasOwn(body, "title") ? body.title : body.name);
  const title = raw === null || raw === undefined ? (type === "SETTING" ? "Website settings" : "") : strip(javaString(raw));
  if (title.trim() === "") throw badRequest("Title or name is required.");
  return title.length > 220 ? title.slice(0, 219) + "…" : title;
}

const reread = async (database: Db, id: number) => (await database.one<CmsRow>(`SELECT ${COLUMNS} FROM cms_records WHERE id = ?`, [id]))!;

async function find(database: Db, type: string, id: number): Promise<CmsRow> {
  const r = await database.one<CmsRow>(`SELECT ${COLUMNS} FROM cms_records WHERE id = ? FOR UPDATE`, [id]);
  if (!r || r.resource_type !== type) throw new HttpError(404, "That item no longer exists.");
  return r;
}

async function create(ctx: Ctx) {
  const type = typeOf(ctx.params.resource);
  if (type === null) throw new HttpError(404, "Admin resource not found");
  const body = await ctx.json();
  return tx(async (database) => {
    if (type === "SETTING" && (await database.one("SELECT id FROM cms_records WHERE resource_type = 'SETTING' LIMIT 1")))
      throw new HttpError(409, "Website settings already exist. Edit them instead of adding new ones.");
    const data = cleanOr400(type, body);
    const title = titleOf(type, data, body);
    const slug = body.slug === null || body.slug === undefined ? null : javaString(body.slug);
    const r = await database.update("INSERT INTO cms_records (resource_type, slug, title, status, published, payload_json) VALUES (?, ?, ?, 'DRAFT', FALSE, ?)",
      [type, slug, title, JSON.stringify(data)]);
    await audit(database, ctx, "CREATE", type, r.insertId);
    return Res.created(adminRow(await reread(database, r.insertId)));
  });
}

/** Edits a content item. Changing website settings needs "confirm": true so an accidental request cannot alter them. */
async function update(ctx: Ctx) {
  const type = ADMIN_TYPES[ctx.params.kind];
  const id = ctx.id();
  const body = await ctx.json();
  if (type === "SETTING" && body.confirm !== true) throw badRequest("Please confirm the change to the website settings.");
  return tx(async (database) => {
    await find(database, type, id);
    const data = cleanOr400(type, body);
    await database.update("UPDATE cms_records SET title = ?, payload_json = ? WHERE id = ?", [titleOf(type, data, body), JSON.stringify(data), id]);
    await audit(database, ctx, "UPDATE", type, id);
    return adminRow(await reread(database, id));
  });
}

const STATUSES = new Set(["NEW", "IN_REVIEW", "RESPONDED", "CLOSED", "DRAFT", "ARCHIVED", "PUBLISHED", "UNPUBLISHED"]);

/** CmsRecord.lifecycle(status, published). */
async function lifecycle(database: Db, r: CmsRow, status: string | null, published: boolean | null) {
  let s = r.status, p = r.published;
  if (status !== null) {
    if (!STATUSES.has(status)) throw badRequest("Invalid record status.");
    s = status;
  }
  if (published !== null) { p = published; s = published ? "PUBLISHED" : (s === "ARCHIVED" ? "ARCHIVED" : "UNPUBLISHED"); }
  await database.update("UPDATE cms_records SET status = ?, published = ? WHERE id = ?", [s, p, r.id]);
}

/** Removes a content item from the website and the editor list (kept as ARCHIVED). Settings cannot be removed. */
async function remove(ctx: Ctx) {
  const type = ADMIN_TYPES[ctx.params.kind];
  const id = ctx.id();
  return tx(async (database) => {
    const r = await find(database, type, id);
    await lifecycle(database, r, "ARCHIVED", false);
    await audit(database, ctx, "ARCHIVE", type, id);
    return adminRow(await reread(database, id));
  });
}

async function change(ctx: Ctx, resource: string, id: number, status: string | null, published: boolean | null) {
  const type = typeOf(resource);
  if (type === null) throw new HttpError(404, "Admin resource not found");
  return tx(async (database) => {
    const r = await find(database, type, id);
    if (type === "SETTING" && published === false) throw badRequest("Website settings are always visible. Edit them instead of hiding them.");
    await lifecycle(database, r, status, published);
    await audit(database, ctx, published === null ? `STATUS_${status}` : published ? "PUBLISH" : "UNPUBLISH", type, id);
    return adminRow(await reread(database, id));
  });
}

const PUBLISHABLE = ["topic-imports", "faqs", "pages", "articles", "testimonials", "announcements", "promotions", "settings"];

export function register(r: Router) {
  r.get("/faqs", () => publicRecords("FAQ"));
  r.get("/testimonials", () => publicRecords("TESTIMONIAL"));
  r.get("/articles", () => publicRecords("ARTICLE"));
  r.get("/articles/:slug", (ctx) => publicBySlug("ARTICLE", ctx.params.slug, "Article not found"));
  r.get("/content/pages/:slug", (ctx) => publicBySlug("PAGE", ctx.params.slug, "Page not found"));
  r.get("/content/site-settings", siteSettings);
  r.get("/content/site", site);

  r.get("/admin/*resource", adminList);
  r.post("/admin/*resource", create);
  r.put("/admin/:kind(faqs|testimonials|announcements|promotions|settings)/:id", update);
  r.delete("/admin/:kind(faqs|testimonials|announcements|promotions)/:id", remove);
  // Java ran this without a transaction, so the change was answered but never saved; here it is saved (see the migration map).
  r.patch("/admin/topic-imports/:id/status", async (ctx) => {
    const id = ctx.id();
    return change(ctx, "topic-imports", id, stringMap(await ctx.json()).status ?? null, null);
  });
  for (const kind of PUBLISHABLE) {
    r.patch(`/admin/${kind}/:id/publish`, async (ctx) => {
      const id = ctx.id();
      const body = boolMap(await ctx.json());
      if (body.published === null || body.published === undefined) throw badRequest("published is required");
      return change(ctx, kind, id, null, body.published);
    });
  }
}
