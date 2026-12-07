import { randomUUID } from "node:crypto";
import { constants, promises as fs } from "node:fs";
import path from "node:path";
import { config } from "../config/env";

/**
 * Private file storage under STORAGE_LOCATION (request attachments at the root, the media library under media/).
 *
 * On Hostinger this must be a folder OUTSIDE the deployed build (hbuilds/ and public_html are replaced on every
 * deploy), e.g. /home/<user>/domains/<domain>/tps-storage. Nothing here is ever served directly by the web server;
 * request attachments go to admins only, and media goes through the /media route with its own checks.
 */

export function storageRoot(): string {
  return path.resolve(config().storage.location);
}

/** A path inside root built from a validated key, or null if it would escape the root. */
export function inside(root: string, key: string): string | null {
  const target = path.resolve(root, key);
  const rel = path.relative(root, target);
  return rel === "" || rel.startsWith("..") || path.isAbsolute(rel) ? null : target;
}

/** Writes bytes to a new file (never overwrites). Returns the absolute path. */
export async function writeNew(root: string, key: string, bytes: Uint8Array): Promise<string> {
  const target = inside(root, key);
  if (target === null) throw new Error("storage path escaped its root");
  await fs.mkdir(path.dirname(target), { recursive: true });
  const handle = await fs.open(target, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o640);
  try { await handle.writeFile(bytes); } finally { await handle.close(); }
  return target;
}

export async function deleteQuietly(paths: string[]) {
  for (const p of paths) await fs.rm(p, { force: true }).catch(() => undefined);
}

export async function isRegularFile(p: string): Promise<boolean> {
  try { return (await fs.lstat(p)).isFile(); } catch { return false; }
}

export const newKey = (extension: string) => randomUUID() + extension;

/** Storage self-check for the developer status page: exists, writable, and where it is. */
export async function storageCheck(): Promise<Record<string, unknown>> {
  const root = storageRoot();
  const out: Record<string, unknown> = { location: root, exists: false, writable: false };
  try {
    await fs.mkdir(root, { recursive: true });
    out.exists = true;
    const probe = path.join(root, `.write-test-${randomUUID()}`);
    await fs.writeFile(probe, "ok");
    await fs.rm(probe, { force: true });
    out.writable = true;
  } catch (e) {
    out.error = (e as NodeJS.ErrnoException).code ?? "unavailable";
  }
  // Inside the deployed build folder = lost on the next deploy.
  const cwd = process.cwd();
  out.insideDeployment = !path.relative(cwd, root).startsWith("..") || /[\\/]hbuilds[\\/]|[\\/]public_html([\\/]|$)/.test(root);
  return out;
}
