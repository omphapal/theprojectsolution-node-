import { config } from "../config/env";
import { BadMultipart, HttpError, TooLarge } from "./errors";
import type { Ctx } from "./context";

/**
 * multipart/form-data parsing with Spring's limits (spring.servlet.multipart): a file larger than UPLOAD_MAX_FILE_MB or
 * a request larger than UPLOAD_MAX_REQUEST_MB is a 413 before the controller runs; a broken body is a 400. The body is
 * read into memory (at most UPLOAD_MAX_REQUEST_MB), which is what Spring's in-memory threshold did for small files.
 */

export type Part = { name: string; filename: string | null; contentType: string | null; size: number; bytes(): Promise<Uint8Array>; text(): Promise<string> };

export async function multipart(ctx: Ctx, maxFileBytes = config().uploads.maxFileMb * 1024 * 1024): Promise<Part[]> {
  const type = (ctx.header("content-type") ?? "").toLowerCase();
  if (!type.startsWith("multipart/form-data")) throw new HttpError(415, "Unsupported Media Type");
  const limit = config().uploads.maxRequestMb * 1024 * 1024;
  const declared = Number(ctx.header("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > limit) throw new TooLarge();
  let form: FormData;
  try {
    form = await ctx.req.formData();
  } catch {
    throw new BadMultipart();
  }
  const parts: Part[] = [];
  let total = 0;
  for (const [name, value] of form.entries()) {
    if (typeof value === "string") {
      total += Buffer.byteLength(value);
      parts.push({ name, filename: null, contentType: null, size: Buffer.byteLength(value), bytes: async () => Buffer.from(value), text: async () => value });
    } else {
      const file = value as File;
      if (file.size > maxFileBytes) throw new TooLarge();
      total += file.size;
      parts.push({ name, filename: file.name ?? null, contentType: file.type || null, size: file.size,
        bytes: async () => new Uint8Array(await file.arrayBuffer()), text: () => file.text() });
    }
    if (total > limit) throw new TooLarge();
  }
  return parts;
}
