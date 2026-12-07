import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { config } from "../config/env";
import { db, num, tx, type Db, type Params, type Row } from "../database/pool";
import { Res, type Ctx } from "../http/context";
import { TypeMismatch, badRequest, notFound } from "../http/errors";
import { multipart, type Part } from "../http/multipart";
import type { Router } from "../http/router";
import { audit } from "../services/audit";
import { inside, isRegularFile, storageRoot, writeNew } from "../services/storage";
import { safeName, sniff } from "../services/uploadPolicy";

/**
 * MediaController: the library of public website images (project pictures, gallery, banners). Student request files
 * are a different, private store and never appear here.
 *
 * Uploads must really be JPG, PNG or WebP (checked by content). Large JPG/PNG pictures are resized to at most 2000 px
 * on the longest side and re-compressed when that makes them smaller (sharp, in place of Java ImageIO); WebP files are
 * kept as they are. Images are served at /media/{key} from STORAGE_LOCATION/media — outside the deployed build, so
 * they survive redeploys. If sharp cannot load on the host, pictures are stored unchanged (and say optimised: false).
 */

const MAX_SIDE = 2000;
const MAX_PIXELS = 60_000_000; // refuse "decompression bombs" before decoding
const KEY = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

const mediaRoot = () => path.join(storageRoot(), "media");
const maxBytes = () => Math.max(1, config().media.maxFileMb) * 1024 * 1024;

// -------------------------------------------------------------------------------------------------- image helpers

/** PNG (IHDR) or JPEG (SOFn) dimensions from the header, without decoding the pixels. */
export function headerSize(b: Uint8Array): [number, number] | null {
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[12] === 0x49 && b[13] === 0x48 && b[14] === 0x44 && b[15] === 0x52) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const w = v.getUint32(16), h = v.getUint32(20);
    return w > 0 && h > 0 ? [w, h] : null;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const len = (b[i + 2] << 8) | b[i + 3];
      if (len < 2) return null;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const h = (b[i + 5] << 8) | b[i + 6], w = (b[i + 7] << 8) | b[i + 8];
        return w > 0 && h > 0 ? [w, h] : null;
      }
      if (marker === 0xda || marker === 0xd9) return null;
      i += 2 + len;
    }
  }
  return null;
}

/** WebP canvas size (VP8, VP8L or VP8X header); null if the header is unusual. */
export function webpSize(b: Uint8Array): [number, number] | null {
  if (b.length < 30) return null;
  const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
  switch (chunk) {
    case "VP8 ": return [(b[26] | (b[27] << 8)) & 0x3fff, (b[28] | (b[29] << 8)) & 0x3fff];
    case "VP8L": { const v = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0; return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
    case "VP8X": return [(b[24] | (b[25] << 8) | (b[26] << 16)) + 1, (b[27] | (b[28] << 8) | (b[29] << 16)) + 1];
    default: return null;
  }
}

type Sharp = typeof import("sharp").default;
const SHARP = Symbol.for("tps.backend.sharp");
type G = typeof globalThis & { [SHARP]?: Promise<Sharp | null> };
function loadSharp(): Promise<Sharp | null> {
  const g = globalThis as G;
  g[SHARP] ??= import("sharp").then((m) => m.default).catch((e) => {
    console.warn(`[media] sharp is unavailable (${(e as Error).message}); pictures are stored without resizing.`);
    return null;
  });
  return g[SHARP]!;
}

type Prepared = { bytes: Uint8Array; mediaType: string; ext: string; width: number | null; height: number | null; optimised: boolean };

async function prepare(file: Part | undefined): Promise<Prepared> {
  if (file === undefined || file.size === 0) throw badRequest("Choose an image to upload.");
  if (file.size > maxBytes()) throw badRequest(`That image is larger than ${Math.floor(maxBytes() / 1024 / 1024)} MB. Save a smaller version and try again.`);
  const bytes = await file.bytes();
  const type = sniff(bytes);
  if (type === null || !type.startsWith("image/")) throw badRequest("Only JPG, PNG and WebP pictures can be added to the website.");
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  if (type === "image/webp") { const d = webpSize(bytes); return { bytes, mediaType: type, ext, width: d?.[0] ?? null, height: d?.[1] ?? null, optimised: false }; }
  const dims = headerSize(bytes);
  if (dims === null) throw badRequest("This picture could not be read. Export it again as JPG or PNG.");
  if (dims[0] * dims[1] > MAX_PIXELS) throw badRequest("This picture is too large in pixels. Resize it below 7000 × 7000 and try again.");
  const original: Prepared = { bytes, mediaType: type, ext, width: dims[0], height: dims[1], optimised: false };
  if (Math.max(dims[0], dims[1]) <= MAX_SIDE && bytes.length < 600 * 1024) return original;
  const sharp = await loadSharp();
  if (sharp === null) return original;
  let out: { data: Buffer; info: { width: number; height: number } };
  try {
    const f = Math.min(1, MAX_SIDE / Math.max(dims[0], dims[1]));
    const nw = Math.max(1, Math.round(dims[0] * f)), nh = Math.max(1, Math.round(dims[1] * f));
    let img = sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" }).resize(nw, nh, { fit: "fill", kernel: "cubic" });
    img = ext === "png" ? img.png() : img.flatten({ background: "#ffffff" }).jpeg({ quality: 85 });
    out = await img.toBuffer({ resolveWithObject: true });
  } catch {
    throw badRequest("This picture could not be read. Export it again as JPG or PNG.");
  }
  // Oversized pictures are always resized; a re-encode of a normal-sized one is kept only when it saves bytes.
  const use = Math.max(dims[0], dims[1]) > MAX_SIDE || out.data.length < bytes.length;
  return use ? { bytes: new Uint8Array(out.data), mediaType: type, ext, width: out.info.width, height: out.info.height, optimised: true } : original;
}

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const label = (t: string) => (t === "image/png" ? "PNG" : t === "image/webp" ? "WebP" : "JPG");
function text(v: unknown, max: number): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s.slice(0, max);
}
function folderName(f: string | null): string {
  const s = text(f, 60);
  if (s === null) return "General";
  const clean = s.replace(/[^\p{L}\p{N} _-]/gu, "").trim();
  return clean === "" ? "General" : clean;
}

function row(r: Row): Row {
  return {
    id: r.id, name: r.original_name, url: `/backend/media/${String(r.storage_key)}`, mediaType: r.media_type, format: label(String(r.media_type)),
    sizeBytes: r.size_bytes === null || r.size_bytes === undefined ? null : num(r.size_bytes), width: r.width, height: r.height, alt: r.alt_text,
    folder: r.folder, uploadedBy: r.uploaded_by, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

async function find(d: Db, id: number): Promise<Row> {
  const r = await d.one("SELECT * FROM media_assets WHERE id = ?", [id]);
  if (!r) throw notFound("Image not found");
  return r;
}

/** Where the website uses an image: projects (picture, gallery, any detail), website content, categories. */
async function usedIn(d: Db, key: string): Promise<Row[]> {
  const like = `%${key}%`;
  return [
    ...(await d.query("SELECT 'Project' AS kind, title AS name, id FROM projects WHERE thumbnail_url LIKE ? OR CAST(details_json AS CHAR) LIKE ? LIMIT 50", [like, like])),
    ...(await d.query("SELECT 'Website content' AS kind, title AS name, id FROM cms_records WHERE CAST(payload_json AS CHAR) LIKE ? AND status <> 'ARCHIVED' LIMIT 50", [like])),
    ...(await d.query("SELECT 'Category' AS kind, name, id FROM taxonomies WHERE image_url LIKE ? LIMIT 50", [like])),
  ];
}

function filePart(parts: Part[]): Part | undefined {
  const p = parts.find((x) => x.name === "file");
  if (p === undefined) throw new TypeMismatch(); // MissingServletRequestPartException → 400
  return p.filename === null ? undefined : p;
}
const field = (parts: Part[], name: string, ctx: Ctx) => {
  const p = parts.find((x) => x.name === name && x.filename === null);
  return p ? p.text() : Promise.resolve(ctx.q(name));
};

// ---------------------------------------------------------------------------------------------------------- routes

async function serve(ctx: Ctx) {
  const key = ctx.params.key;
  if (!KEY.test(key)) throw notFound("Image not found");
  const file = inside(mediaRoot(), key);
  if (file === null || !(await isRegularFile(file))) throw notFound("Image not found");
  const bytes = await fs.readFile(file);
  return new Res(200, new Uint8Array(bytes), {
    "Content-Type": key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg",
    "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cache-Control": "public, max-age=3600", // replaced images keep their address
    "Content-Length": String(bytes.length),
  });
}

async function list(ctx: Ctx) {
  const q = ctx.q("q"), folder = ctx.q("folder"), page = ctx.int("page", 1), pageSize = ctx.int("pageSize", 40);
  const size = Math.min(Math.max(pageSize, 1), 100), offset = (Math.max(page, 1) - 1) * size;
  let where = " WHERE 1 = 1";
  const args: Params = [];
  if (q !== null && q.trim() !== "") {
    where += " AND (original_name LIKE ? OR alt_text LIKE ?)";
    const like = "%" + q.trim().replace(/%/g, "\\%").replace(/_/g, "\\_") + "%";
    args.push(like, like);
  }
  if (folder !== null && folder.trim() !== "") { where += " AND folder = ?"; args.push(folder); }
  const d = db();
  const total = num(await d.scalar(`SELECT COUNT(*) FROM media_assets${where}`, args));
  const items = (await d.query(`SELECT * FROM media_assets${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [...args, size, offset])).map(row);
  const folders = (await d.query("SELECT folder, COUNT(*) AS count FROM media_assets GROUP BY folder ORDER BY folder")).map((r) => ({ folder: r.folder, count: num(r.count) }));
  return { items, total, page: Math.max(page, 1), pageSize: size, folders };
}

async function upload(ctx: Ctx) {
  const parts = await multipart(ctx);
  const file = filePart(parts);
  const folder = await field(parts, "folder", ctx), alt = await field(parts, "alt", ctx);
  const p = await prepare(file);
  const sha = sha256(p.bytes);
  const d = db();
  const existing = await d.one("SELECT * FROM media_assets WHERE sha256 = ? LIMIT 1", [sha]);
  if (existing) return { ...row(existing), duplicate: true }; // the same picture is already in the library: reuse it
  const key = `${randomUUID()}.${p.ext}`;
  const target = await writeNew(mediaRoot(), key, p.bytes);
  try {
    const saved = await tx(async (t) => {
      await t.update("INSERT INTO media_assets (storage_key, original_name, media_type, size_bytes, width, height, alt_text, folder, sha256, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [key, safeName(file!.filename), p.mediaType, p.bytes.length, p.width, p.height, text(alt, 300), folderName(folder), sha, ctx.username()]);
      await audit(t, ctx, "UPLOAD", "MEDIA", key);
      return (await t.one("SELECT * FROM media_assets WHERE storage_key = ?", [key]))!;
    });
    return Res.created({ ...row(saved), optimised: p.optimised, originalBytes: file!.size });
  } catch (e) {
    await fs.rm(target, { force: true }).catch(() => undefined);
    throw e;
  }
}

async function update(ctx: Ctx) {
  const id = ctx.id();
  const body = await ctx.json();
  return tx(async (d) => {
    const m = await find(d, id);
    const name = "name" in body ? text(body.name, 200) : String(m.original_name);
    if (name === null || name.trim() === "") throw badRequest("Give the image a name.");
    const alt = "alt" in body ? text(body.alt, 300) : (m.alt_text as string | null);
    const folder = "folder" in body ? folderName(String(body.folder)) : String(m.folder);
    await d.update("UPDATE media_assets SET original_name = ?, alt_text = ?, folder = ? WHERE id = ?", [safeName(name), alt, folder, id]);
    await audit(d, ctx, "UPDATE", "MEDIA", id);
    return row(await find(d, id));
  });
}

/** Replace the picture but keep its address, so every page that uses it shows the new one. Same file type only. */
async function replace(ctx: Ctx) {
  const id = ctx.id();
  const parts = await multipart(ctx);
  const file = filePart(parts);
  return tx(async (d) => {
    const m = await find(d, id);
    const p = await prepare(file);
    if (p.mediaType !== m.media_type)
      throw badRequest(`Replace it with the same kind of file (${label(String(m.media_type))}), or upload the new picture separately.`);
    const target = inside(mediaRoot(), String(m.storage_key));
    if (target === null) throw notFound("Image not found");
    await fs.mkdir(mediaRoot(), { recursive: true });
    const temp = path.join(mediaRoot(), `replace-${randomUUID()}.tmp`);
    await fs.writeFile(temp, p.bytes, { flag: "wx", mode: 0o640 });
    try { await fs.rename(temp, target); } catch (e) { await fs.rm(temp, { force: true }).catch(() => undefined); throw e; }
    await d.update("UPDATE media_assets SET size_bytes = ?, width = ?, height = ?, sha256 = ? WHERE id = ?", [p.bytes.length, p.width, p.height, sha256(p.bytes), id]);
    await audit(d, ctx, "REPLACE", "MEDIA", id);
    return row(await find(d, id));
  });
}

/** Remove an image. If the website still uses it, nothing is deleted unless force=true (after the admin saw where). */
async function remove(ctx: Ctx) {
  const id = ctx.id(), force = ctx.bool("force", false);
  let file: string | null = null;
  const out = await tx(async (d) => {
    const m = await find(d, id);
    const key = String(m.storage_key);
    const used = await usedIn(d, key);
    if (used.length > 0 && !force) return new Res(409, { message: "This image is still used on the website.", usedIn: used });
    await d.update("DELETE FROM media_assets WHERE id = ?", [id]);
    file = inside(mediaRoot(), key);
    await audit(d, ctx, force && used.length > 0 ? "DELETE_IN_USE" : "DELETE", "MEDIA", key);
    return { deleted: true, wasUsedIn: used.length };
  });
  if (file !== null) await fs.rm(file, { force: true }); // after the row is gone for good
  return out;
}

export function register(r: Router) {
  r.get("/media/:key", serve);
  r.get("/admin/media", list);
  r.post("/admin/media", upload);
  r.put("/admin/media/:id", update);
  r.post("/admin/media/:id/replace", replace);
  r.get("/admin/media/:id/usage", async (ctx) => ({ usedIn: await usedIn(db(), String((await find(db(), ctx.id())).storage_key)) }));
  r.delete("/admin/media/:id", remove);
}
