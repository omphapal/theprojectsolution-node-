import { config } from "../config/env";
import { db, num } from "../database/pool";
import type { Ctx } from "../http/context";
import { badRequest, notFound } from "../http/errors";
import { stringMap } from "../http/body";
import type { Router } from "../http/router";
import { audit } from "../services/audit";
import { runImport } from "../services/catalogue/importer";
import { invalidateCatalogue } from "../services/catalogue/store";

/**
 * AdminCatalogueController: import runs, near-duplicate review and content status. ADMIN role.
 *
 * POST /admin/catalogue/import runs the whole import inside one request. On Hostinger a full apply (688 records, a few
 * thousand statements) may approach the request time limit; the CLI (npm run catalogue:import) is the recommended way
 * to apply it there. The import is one transaction, so a request cut off mid-way leaves nothing behind.
 */

const CONTENT = new Set(["TOPIC_ONLY", "NEEDS_DESCRIPTION", "NEEDS_TECHNICAL_REVIEW", "READY_FOR_PUBLICATION", "PUBLISHED"]);
const blank = (s: string | null) => (s === null || s.trim() === "" ? null : s);

async function runImportRoute(ctx: Ctx) {
  const mode = ctx.q("mode") ?? "dry-run";
  if (mode !== "dry-run" && mode !== "apply") throw badRequest("mode must be dry-run or apply");
  const report = await runImport(mode === "dry-run");
  await audit(db(), ctx, "IMPORT_" + mode.toUpperCase().replace(/-/g, "_"), "CATALOGUE", report.batchId);
  if (!report.dryRun) invalidateCatalogue();
  return { ...report.toMap(), markdown: report.toMarkdown("the configured database") };
}

async function projects(ctx: Ctx) {
  const contentStatus = blank(ctx.q("contentStatus")), domain = blank(ctx.q("domain")), q = ctx.q("q");
  const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 25);
  const size = Math.max(1, Math.min(pageSize, 100)), offset = (Math.max(page, 1) - 1) * size;
  const like = q === null || q.trim() === "" ? null : "%" + q.trim().slice(0, 120) + "%";
  const where = " WHERE (? IS NULL OR content_status = ?) AND (? IS NULL OR primary_domain = ?) AND (? IS NULL OR title LIKE ?) ";
  const args = [contentStatus, contentStatus, domain, domain, like, like];
  const d = db();
  const total = num(await d.scalar(`SELECT COUNT(*) FROM projects${where}`, args));
  const items = (await d.query(`SELECT p.id, p.slug, p.title, p.primary_domain AS domain, p.catalogue_kind AS kind, p.content_status AS contentStatus, p.status, p.published,
           (SELECT COUNT(*) FROM project_sources s WHERE s.project_id = p.id) AS sources,
           (SELECT COUNT(*) FROM project_interests i WHERE i.project_id = p.id) AS interests
      FROM projects p${where} ORDER BY p.updated_at DESC, p.id LIMIT ? OFFSET ?`, [...args, size, offset]))
    .map((r) => ({ ...r, sources: num(r.sources), interests: num(r.interests) }));
  return { items, total, page: Math.max(page, 1), pageSize: size };
}

export function register(r: Router) {
  r.post("/admin/catalogue/import", runImportRoute);
  r.get("/admin/catalogue/batches", () => db().query(
    "SELECT id, batch_key AS batchKey, dataset_checksum AS checksum, mode, status, summary_json AS summary, started_at AS startedAt, finished_at AS finishedAt FROM import_batches ORDER BY id DESC LIMIT 50"));
  r.get("/admin/catalogue/summary", async () => {
    const d = db();
    return {
      byContentStatus: (await d.query("SELECT content_status AS status, COUNT(*) AS n FROM projects GROUP BY content_status ORDER BY n DESC")).map((x) => ({ ...x, n: num(x.n) })),
      byDomain: (await d.query("SELECT COALESCE(primary_domain,'(none)') AS domain, COUNT(*) AS n FROM projects GROUP BY primary_domain ORDER BY n DESC")).map((x) => ({ ...x, n: num(x.n) })),
      pendingDuplicates: num(await d.scalar("SELECT COUNT(*) FROM project_duplicate_candidates WHERE status = 'PENDING'")),
      sourceReferences: num(await d.scalar("SELECT COUNT(*) FROM project_sources")),
    };
  });
  r.get("/admin/catalogue/duplicates", (ctx) => {
    const status = ctx.q("status") ?? "PENDING";
    return db().query(`SELECT d.id, d.similarity, d.status, d.review_note AS note, d.reviewed_by AS reviewedBy, d.reviewed_at AS reviewedAt,
           a.id AS aId, a.slug AS aSlug, a.title AS aTitle, a.primary_domain AS aDomain,
           b.id AS bId, b.slug AS bSlug, b.title AS bTitle, b.primary_domain AS bDomain
      FROM project_duplicate_candidates d JOIN projects a ON a.id = d.project_a_id JOIN projects b ON b.id = d.project_b_id
      WHERE (? = 'ALL' OR d.status = ?) ORDER BY d.similarity DESC, d.id`, [status, status]);
  });
  /** Records a decision only. Merging two records is a deliberate admin edit (unpublish one), never automatic. */
  r.patch("/admin/catalogue/duplicates/:id", async (ctx) => {
    const id = ctx.id();
    const body = stringMap(await ctx.json());
    const status = body.status ?? null;
    if (status === null || !["PENDING", "KEPT_SEPARATE", "CONFIRMED_DUPLICATE"].includes(status)) throw badRequest("Invalid status");
    const note = body.note === null || body.note === undefined ? null : body.note.slice(0, 500);
    const d = db();
    const n = (await d.update("UPDATE project_duplicate_candidates SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP(6) WHERE id = ?",
      [status, note, ctx.username(), id])).affectedRows;
    if (n === 0) throw notFound("Candidate not found");
    await audit(d, ctx, "DUPLICATE_" + status, "PROJECT_DUPLICATE", id);
    return { id, status };
  });
  r.get("/admin/catalogue/projects", projects);
  r.patch("/admin/catalogue/projects/:id/content-status", async (ctx) => {
    const id = ctx.id();
    const status = stringMap(await ctx.json()).contentStatus ?? null;
    if (status === null || !CONTENT.has(status)) throw badRequest("Invalid content status");
    const d = db();
    if ((await d.update("UPDATE projects SET content_status = ? WHERE id = ?", [status, id])).affectedRows === 0) throw notFound("Project not found");
    await audit(d, ctx, "CONTENT_" + status, "PROJECT", id);
    invalidateCatalogue();
    return { id, contentStatus: status };
  });
}

export const databaseLabel = () => `database \`${config().db.name}\``;
