import type { Db } from "../database/pool";

/** admin_users (JPA entity AdminUser). */
export type AdminRole = "OWNER" | "ADMIN" | "DEVELOPER";
export type AdminUser = {
  id: number; username: string; password_hash: string | null; display_name: string; enabled: boolean;
  created_at: Date | null; last_login_at: Date | null; email: string | null; google_subject: string | null;
  role: AdminRole; added_by: string | null; removed_at: Date | null;
};

const COLUMNS = "id, username, password_hash, display_name, enabled, created_at, last_login_at, email, google_subject, role, added_by, removed_at";

export const isActive = (u: AdminUser) => u.enabled && u.removed_at === null;

/** AdminRole.authorities(): OWNER also holds ROLE_ADMIN. */
export function authorities(role: AdminRole): string[] {
  return role === "OWNER" ? ["ROLE_OWNER", "ROLE_ADMIN"] : role === "ADMIN" ? ["ROLE_ADMIN"] : ["ROLE_DEVELOPER"];
}

/** findByUsername uses the column's case-insensitive collation, like the JPA query did on MySQL. */
export const findByUsername = (db: Db, username: string) => db.one<AdminUser>(`SELECT ${COLUMNS} FROM admin_users WHERE username = ?`, [username]);
export const findByEmailIgnoreCase = (db: Db, email: string) => db.one<AdminUser>(`SELECT ${COLUMNS} FROM admin_users WHERE LOWER(email) = LOWER(?)`, [email]);
export const findByUsernameIgnoreCase = (db: Db, username: string) => db.one<AdminUser>(`SELECT ${COLUMNS} FROM admin_users WHERE LOWER(username) = LOWER(?)`, [username]);
export const findByGoogleSubject = (db: Db, sub: string) => db.one<AdminUser>(`SELECT ${COLUMNS} FROM admin_users WHERE google_subject = ?`, [sub]);
export const findById = (db: Db, id: number) => db.one<AdminUser>(`SELECT ${COLUMNS} FROM admin_users WHERE id = ?`, [id]);

export async function findByEmailOrUsername(db: Db, email: string): Promise<AdminUser | undefined> {
  return (await findByEmailIgnoreCase(db, email)) ?? (await findByUsernameIgnoreCase(db, email));
}

export async function countActiveOwners(db: Db): Promise<number> {
  return Number(await db.scalar("SELECT COUNT(*) FROM admin_users WHERE role = 'OWNER' AND enabled = TRUE AND removed_at IS NULL"));
}

export const listActive = (db: Db) => db.query<AdminUser>(`SELECT ${COLUMNS} FROM admin_users WHERE removed_at IS NULL ORDER BY role, username`);

/** A Google account authorized by email (AdminUser.google). */
export async function insertGoogle(db: Db, email: string, displayName: string, role: AdminRole, enabled: boolean, addedBy: string): Promise<number> {
  const r = await db.update("INSERT INTO admin_users (username, password_hash, display_name, enabled, email, role, added_by) VALUES (?, NULL, ?, ?, ?, ?, ?)",
    [email, displayName, enabled, email, role, addedBy]);
  return r.insertId;
}

export async function insertPassword(db: Db, username: string, hash: string, displayName: string): Promise<number> {
  const r = await db.update("INSERT INTO admin_users (username, password_hash, display_name, enabled) VALUES (?, ?, ?, TRUE)", [username, hash, displayName]);
  return r.insertId;
}
