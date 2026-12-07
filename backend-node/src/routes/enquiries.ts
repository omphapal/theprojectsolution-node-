import { randomUUID } from "node:crypto";
import { db, tx } from "../database/pool";
import { stringMap } from "../http/body";
import { Res, type Ctx } from "../http/context";
import { HttpError, badRequest } from "../http/errors";
import type { Router } from "../http/router";
import { maxLen, notBlank, optString, parse, z } from "../http/validate";
import { audit, notify } from "../services/audit";
import { instant } from "../utils/text";

/** EnquiryController: the contact form and the admin enquiry list. */

const size = (min: number, max: number) => `size must be between ${min} and ${max}`;
/** Hibernate Validator @Email (simplified: local@domain, no spaces; an empty value is left to @NotBlank). */
const EMAIL = /^[^\s@]+@[^\s@]+$/;
const MOBILE = "^[+\\d][\\d\\s-]{8,14}$";

const Submission = z.object({
  name: notBlank().refine((s) => s.length <= 160, size(0, 160)),
  email: notBlank().refine((s) => EMAIL.test(s), "must be a well-formed email address").refine((s) => s.length <= 254, size(0, 254)),
  mobile: notBlank().refine((s) => new RegExp(MOBILE).test(s), `must match "${MOBILE}"`),
  branch: optString(), domain: optString(), projectType: optString(), projectSlug: optString(),
  description: notBlank().refine((s) => s.length >= 15 && s.length <= 8000, size(15, 8000)),
  additional: maxLen(4000),
  consentGiven: z.boolean({ error: "__type__" }).nullish(),
});

type Row = { id: number; reference_id: string; name: string; email: string; mobile: string; status: string; branch: string | null; domain: string | null;
  project_type: string | null; project_slug: string | null; message: string; created_at: Date | null };

function row(e: Row) {
  const r: Record<string, unknown> = { id: e.id, referenceId: e.reference_id, name: e.name, email: e.email, mobile: e.mobile, status: e.status };
  if (e.branch !== null) r.branch = e.branch;
  if (e.domain !== null) r.domain = e.domain;
  if (e.project_type !== null) r.projectType = e.project_type;
  if (e.project_slug !== null) r.projectSlug = e.project_slug;
  r.message = e.message;
  if (e.created_at) r.createdAt = instant(e.created_at);
  return r;
}
const COLUMNS = "id, reference_id, name, email, mobile, status, branch, domain, project_type, project_slug, message, created_at";

async function create(ctx: Ctx) {
  const body = parse(Submission, await ctx.json());
  if (body.consentGiven !== true) throw badRequest("Consent is required.");
  const additional = body.additional ?? null;
  const message = body.description.trim() + (additional === null || additional.trim() === "" ? "" : `\n\n${additional.trim()}`);
  const ref = "TPS-" + randomUUID().slice(0, 8).toUpperCase();
  return tx(async (database) => {
    await database.update(`INSERT INTO enquiries (reference_id, name, email, mobile, branch, domain, project_type, project_slug, message, status, consent_given)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW', TRUE)`,
      [ref, body.name.trim(), body.email.trim().toLowerCase(), body.mobile.trim(), body.branch ?? null, body.domain ?? null, body.projectType ?? null, body.projectSlug ?? null, message]);
    await audit(database, ctx, "SUBMIT", "ENQUIRY", ref);
    const domain = body.domain ?? null;
    await notify(database, "ENQUIRY", `New contact enquiry ${ref}`, domain === null || domain.trim() === "" ? "From the contact form" : `About ${domain}`, "/admin/enquiries");
    return Res.created({ referenceId: ref });
  });
}

async function list(ctx: Ctx) {
  const page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 20), q = ctx.q("q");
  const p = Math.max(page - 1, 0), sizeN = Math.min(Math.max(pageSize, 1), 100);
  const search = q !== null && q.trim() !== "";
  const like = search ? `%${q!.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%` : "";
  const where = search ? " WHERE LOWER(name) LIKE ? ESCAPE '\\\\' OR LOWER(email) LIKE ? ESCAPE '\\\\' OR LOWER(reference_id) LIKE ? ESCAPE '\\\\'" : "";
  const args = search ? [like, like, like] : [];
  const database = db();
  const total = Number(await database.scalar(`SELECT COUNT(*) FROM enquiries${where}`, args));
  const items = await database.query<Row>(`SELECT ${COLUMNS} FROM enquiries${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [...args, sizeN, p * sizeN]);
  return { items: items.map(row), total, page: p + 1, pageSize: sizeN };
}

async function status(ctx: Ctx) {
  const id = ctx.id();
  const next = stringMap(await ctx.json()).status ?? null;
  return tx(async (database) => {
    const e = await database.one<Row>(`SELECT ${COLUMNS} FROM enquiries WHERE id = ? FOR UPDATE`, [id]);
    if (!e) throw new HttpError(404, "Enquiry not found");
    if (next === null || !["NEW", "IN_REVIEW", "RESPONDED", "CLOSED"].includes(next)) throw badRequest("Invalid enquiry status.");
    await database.update("UPDATE enquiries SET status = ? WHERE id = ?", [next, id]);
    await audit(database, ctx, `STATUS_${next}`, "ENQUIRY", id);
    return row({ ...e, status: next });
  });
}

export function register(r: Router) {
  r.post("/enquiries", create);
  r.get("/admin/enquiries", list);
  r.patch("/admin/enquiries/:id/status", status);
}
