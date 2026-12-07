import type { Db } from "../database/pool";
import type { Ctx } from "../http/context";

/**
 * audit_logs writer (AuditService). The actor is the signed-in admin, or "public" for anonymous requests.
 * Runs on the caller's connection, so inside a transaction it commits or rolls back with the change it describes.
 */
export async function audit(database: Db, ctx: Ctx | string | null, action: string, resource: string, id: unknown) {
  const actor = typeof ctx === "string" ? ctx : ctx?.principal?.username ?? "public";
  await database.update("INSERT INTO audit_logs (actor_username, action, resource_type, resource_id) VALUES (?, ?, ?, ?)",
    [actor.slice(0, 80), action.slice(0, 80), resource.slice(0, 48), id === null || id === undefined ? null : String(id).slice(0, 80)]);
}

/** AdminNotifications.add: kind REQUEST, ENQUIRY, LEAD, STATUS. Written in the same transaction as the event. */
export async function notify(database: Db, kind: string, title: string, message: string | null, link: string | null) {
  const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + "…");
  await database.update("INSERT INTO admin_notifications (kind, title, message, link) VALUES (?, ?, ?, ?)",
    [kind, clip(title, 200), message === null ? null : clip(message, 500), link === null ? null : clip(link, 255)]);
}

export const NOTIFICATIONS_KEEP_DAYS = 180;
