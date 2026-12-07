/**
 * UploadPolicy: what project requests accept — JPG/JPEG, PNG, WebP images and PDF documents. A file is accepted only
 * when its extension, its declared media type and its first bytes (the file signature) all agree. The stored type and
 * extension come from the signature, never from the client. SVG, HTML, archives and executables are always refused.
 */

export type Accepted = { mediaType: string; extension: string; kind: "IMAGE" | "DOCUMENT" };

const EXTENSIONS: Record<string, string[]> = { "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/webp": ["webp"], "application/pdf": ["pdf"] };
const STORED_EXTENSION: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "application/pdf": ".pdf" };

const isPdf = (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d; // %PDF-

/** The media type the bytes actually are, or null. */
export function sniff(b: Uint8Array | null): string | null {
  if (b === null || b.length < 12) return b !== null && b.length >= 5 && isPdf(b) ? "application/pdf" : null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  if (isPdf(b)) return "application/pdf";
  return null;
}

/** The accepted type, or a message the student can act on. */
export function check(originalName: string | null, declaredType: string | null, head: Uint8Array): Accepted | { reason: string } {
  const name = (originalName ?? "").trim();
  const dot = name.lastIndexOf(".");
  const ext = dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
  if (!Object.values(EXTENSIONS).some((s) => s.includes(ext))) return { reason: "Only JPG, PNG, WebP images and PDF documents can be attached." };
  const actual = sniff(head);
  if (actual === null || !EXTENSIONS[actual].includes(ext))
    return { reason: `The file's content does not match its type (.${ext}). Export it again as a real ${ext.toUpperCase()} file.` };
  const declared = (declaredType ?? "").toLowerCase().split(";")[0].trim();
  // Browsers send the type for the extension; "application/octet-stream" or empty is tolerated because the bytes decide.
  if (declared !== "" && declared !== "application/octet-stream" && declared !== actual && !(declared === "image/jpg" && actual === "image/jpeg"))
    return { reason: `The file's declared type (${declared}) does not match its content.` };
  return { mediaType: actual, extension: STORED_EXTENSION[actual], kind: actual.startsWith("image/") ? "IMAGE" : "DOCUMENT" };
}

/** File name safe to store and show: no folders, no control or markup characters, at most 180 characters. */
export function safeName(name: string | null): string {
  if (name === null || name.trim() === "") return "attachment";
  let base = name.replace(/\\/g, "/");
  base = base.slice(base.lastIndexOf("/") + 1).replace(/[^\p{L}\p{M}\p{N}._ ()-]/gu, "_").replace(/^\.+/, "");
  if (base.trim() === "") return "attachment";
  return base.length <= 180 ? base : base.slice(0, 180);
}
