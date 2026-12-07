import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { config } from "../config/env";
import { db, tx, type Db } from "../database/pool";
import { Res, type Ctx } from "../http/context";
import { HttpError, badRequest, forbidden } from "../http/errors";
import type { Router } from "../http/router";
import { maxLen, notBlank, notBlankMax, optBool, optString, parse, z } from "../http/validate";
import { csrfToken, rotateCsrf } from "../middleware/security";
import {
  authorities, countActiveOwners, findById, findByEmailIgnoreCase, findByEmailOrUsername, findByGoogleSubject, findByUsername,
  insertGoogle, isActive, listActive, type AdminRole, type AdminUser,
} from "../repositories/adminUsers";
import { audit } from "../services/audit";
import { googleConfigured, authorizationUrl, exchange, GoogleSignInError } from "../services/google";
import { createSession, invalidateSession, saveSessionData, endSessionsOf } from "../services/sessions";
import { randomUrlToken, safeEqual } from "../utils/text";

/** AuthController, GoogleSignInController, AdminAccountController and AuthorizedAccountController. */

export const BCRYPT_COST = 12; // BCryptPasswordEncoder(12)
export const MIN_PASSWORD = 14;
/** A plain email address that fits the 80-character username column. */
export const EMAIL = /^(?=.{6,80}$)[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

/** Spends the same time as a real check when the account does not exist (DaoAuthenticationProvider). */
let dummyHash: Promise<string> | null = null;
const dummy = () => (dummyHash ??= bcrypt.hash(randomUrlToken(16), BCRYPT_COST));

/** BCrypt hashes from Spring ($2a$/$2b$/$2y$) are accepted as they are; no password reset is needed. */
export async function passwordMatches(raw: string, hash: string | null): Promise<boolean> {
  if (!hash) return false;
  // BCrypt only uses the first 72 bytes; Spring refuses longer input rather than ignoring the rest.
  if (Buffer.byteLength(raw, "utf8") > 72) return false;
  if (!/^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/.test(hash)) return false;
  try { return await bcrypt.compare(raw, hash.replace(/^\$2y\$/, "$2b$")); } catch { return false; }
}

export const hashPassword = (raw: string) => bcrypt.hash(raw, BCRYPT_COST);

export const normaliseEmail = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();

export function isPrimaryOwner(u: AdminUser): boolean {
  const owner = config().admin.ownerEmail;
  return owner !== "" && u.role === "OWNER" && !!u.email && owner === u.email.toLowerCase();
}

async function sessionView(ctx: Ctx, database: Db = db()) {
  if (!ctx.principal) throw new HttpError(401);
  const user = await findByUsername(database, ctx.principal.username);
  if (!user) throw new HttpError(401);
  return {
    username: user.username, displayName: user.display_name, email: user.email, role: user.role, roles: authorities(user.role),
    passwordAccount: user.password_hash !== null, primaryOwner: isPrimaryOwner(user),
  };
}

// ---------------------------------------------------------------------------------------------------- password login

async function login(ctx: Ctx) {
  const body = parse(z.object({ username: notBlank(), password: notBlank() }), await ctx.json());
  if (!config().admin.passwordLogin) throw forbidden("Password sign-in is turned off. Use Continue with Google.");
  const database = db();
  const user = await findByUsername(database, body.username);
  const usable = user && user.password_hash !== null && user.removed_at === null ? user : null;
  const ok = await passwordMatches(body.password, usable?.password_hash ?? (await dummy()));
  if (!usable || !ok || !usable.enabled) {
    await audit(database, ctx, "LOGIN_FAILED", "ADMIN_USER", body.username.length > 80 ? body.username.slice(0, 80) : body.username);
    throw new HttpError(401, "Invalid credentials");
  }
  await createSession(ctx, usable.username);
  rotateCsrf(ctx);
  ctx.principal = { username: usable.username, role: usable.role, roles: authorities(usable.role) };
  await database.update("UPDATE admin_users SET last_login_at = CURRENT_TIMESTAMP(6) WHERE id = ?", [usable.id]);
  await audit(database, ctx, "LOGIN", "ADMIN_USER", usable.username);
  return sessionView(ctx, database);
}

async function logout(ctx: Ctx) {
  if (ctx.principal) await audit(db(), ctx, "LOGOUT", "ADMIN_USER", ctx.principal.username);
  await invalidateSession(ctx);
  return { status: "ok" };
}

// ---------------------------------------------------------------------------------------------------- Google sign-in

const STATE = "google.state", NONCE = "google.nonce", VERIFIER = "google.verifier", NEXT = "google.next";

/** Only admin pages; never another site, a protocol-relative URL or the login page itself. */
export function safeNext(next: string | null): string {
  if (next === null || !next.startsWith("/admin") || next.startsWith("/admin/login") || next.includes("//") || next.includes("\\")
    || next.length > 300 || [...next].some((c) => c.charCodeAt(0) < 0x21 || c.charCodeAt(0) === 0x7f)) return "/admin";
  return next;
}

const toLogin = (reason: string) => Res.redirect(`${config().frontendUrl}/admin/login?error=${reason}`);

async function googleStart(ctx: Ctx) {
  if (!googleConfigured()) return toLogin("unavailable");
  const state = randomUrlToken(32), nonce = randomUrlToken(32), verifier = randomUrlToken(48);
  const challenge = createHash("sha256").update(verifier, "ascii").digest("base64url");
  const data = { [STATE]: state, [NONCE]: nonce, [VERIFIER]: verifier, [NEXT]: safeNext(ctx.q("next")) };
  if (ctx.session) { Object.assign(ctx.session.data, data); await saveSessionData(ctx.session); }
  else await createSession(ctx, null, data);
  return Res.redirect(authorizationUrl(state, nonce, challenge));
}

async function googleCallback(ctx: Ctx) {
  const session = ctx.session;
  if (!session) return toLogin("expired");
  const d = session.data;
  const expected = typeof d[STATE] === "string" ? (d[STATE] as string) : null;
  const nonce = typeof d[NONCE] === "string" ? (d[NONCE] as string) : null;
  const verifier = typeof d[VERIFIER] === "string" ? (d[VERIFIER] as string) : "";
  const next = typeof d[NEXT] === "string" ? (d[NEXT] as string) : null;
  // One attempt per start: the values cannot be replayed.
  delete d[STATE]; delete d[NONCE]; delete d[VERIFIER]; delete d[NEXT];
  await saveSessionData(session);

  const state = ctx.q("state"), error = ctx.q("error"), code = ctx.q("code");
  if (expected === null || state === null || !safeEqual(expected, state)) return toLogin("expired");
  if (error !== null) return toLogin(error === "access_denied" ? "cancelled" : "google");
  if (code === null || code.trim() === "") return toLogin("google");

  let identity;
  try {
    identity = await exchange(code, verifier, nonce);
  } catch (e) {
    console.warn("[auth] Google sign-in rejected:", e instanceof GoogleSignInError ? e.message : (e as Error).name);
    await audit(db(), ctx, "LOGIN_DENIED_GOOGLE_TOKEN", "ADMIN_USER", null);
    return toLogin("google");
  }

  const email = normaliseEmail(identity.email);
  return tx(async (database) => {
    let account: AdminUser | undefined;
    if (identity.emailVerified && email !== "") {
      // Google's stable id first; on the first sign-in the authorized email links the id.
      account = await findByGoogleSubject(database, identity.subject);
      if (!account) {
        const byEmail = await findByEmailIgnoreCase(database, email);
        account = byEmail && byEmail.google_subject === null ? byEmail : undefined;
      }
    }
    if (!account || !isActive(account)) {
      await audit(database, ctx, "LOGIN_DENIED", "ADMIN_USER", email === "" ? null : email.slice(0, 80));
      return toLogin("denied");
    }
    if (account.google_subject === null) await database.update("UPDATE admin_users SET google_subject = ? WHERE id = ?", [identity.subject, account.id]);
    await database.update("UPDATE admin_users SET last_login_at = CURRENT_TIMESTAMP(6) WHERE id = ?", [account.id]);
    // New session id (no fixation).
    await createSession(ctx, account.username, {}, database);
    rotateCsrf(ctx);
    ctx.principal = { username: account.username, role: account.role, roles: authorities(account.role) };
    await audit(database, ctx, "LOGIN_GOOGLE", "ADMIN_USER", account.username);
    return Res.redirect(config().frontendUrl + (next ?? "/admin"));
  });
}

// ---------------------------------------------------------------------------------------------------- own password

async function changePassword(ctx: Ctx) {
  const body = parse(z.object({ currentPassword: notBlank(), newPassword: notBlank() }), await ctx.json());
  return tx(async (database) => {
    const user = await findByUsername(database, ctx.username());
    if (!user) throw new HttpError(401);
    if (user.password_hash === null) throw badRequest("This account signs in with Google and has no password to change.");
    if (!(await passwordMatches(body.currentPassword, user.password_hash))) throw badRequest("The current password is not correct.");
    if (body.currentPassword === body.newPassword) throw badRequest("Choose a password different from the current one.");
    const password = body.newPassword;
    if (password.length < MIN_PASSWORD) throw badRequest(`Use a password of at least ${MIN_PASSWORD} characters.`);
    if (Buffer.byteLength(password, "utf8") > 72) throw badRequest("Use a password of at most 72 characters.");
    if (password.toLowerCase().includes(user.username.toLowerCase())) throw badRequest("The password must not contain the username.");
    await database.update("UPDATE admin_users SET password_hash = ? WHERE id = ?", [await hashPassword(password), user.id]);
    await audit(database, ctx, "PASSWORD_CHANGE", "ADMIN_USER", user.username);
    return { status: "ok" };
  });
}

// ---------------------------------------------------------------------------------------------------- authorized accounts

function accountView(u: AdminUser, ctx: Ctx) {
  return {
    id: u.id, email: u.email, username: u.username, displayName: u.display_name, role: u.role, enabled: u.enabled,
    createdAt: u.created_at, lastLoginAt: u.last_login_at, addedBy: u.added_by, primaryOwner: isPrimaryOwner(u),
    you: !!ctx.principal && u.username === ctx.principal.username, googleLinked: u.google_subject !== null, passwordSignIn: u.password_hash !== null,
  };
}

function assignable(raw: unknown): AdminRole {
  if (raw === "ADMIN") return "ADMIN";
  if (raw === "DEVELOPER") return "DEVELOPER";
  throw badRequest("Choose ADMIN or DEVELOPER. The owner role is set only by ADMIN_OWNER_EMAIL on the server.");
}

async function editable(database: Db, id: number, ctx: Ctx): Promise<AdminUser> {
  const user = await findById(database, id);
  if (!user || user.removed_at !== null) throw new HttpError(404, "That account is not in the authorized list.");
  if (isPrimaryOwner(user)) throw forbidden("The primary owner (ADMIN_OWNER_EMAIL) cannot be changed, disabled or removed here.");
  if (user.username === ctx.username()) throw forbidden("You cannot change your own account.");
  return user;
}

async function keepAnOwner(database: Db, user: AdminUser) {
  if (user.role === "OWNER" && isActive(user) && (await countActiveOwners(database)) <= 1) throw forbidden("At least one active owner must remain.");
}

async function listAccounts(ctx: Ctx) {
  const items = (await listActive(db())).map((u) => accountView(u, ctx));
  return { items, ownerConfigured: config().admin.ownerEmail !== "", assignableRoles: ["ADMIN", "DEVELOPER"] };
}

async function addAccount(ctx: Ctx) {
  const body = parse(z.object({ email: notBlankMax(80), role: notBlank(), displayName: maxLen(160) }), await ctx.json());
  const email = normaliseEmail(body.email);
  if (!EMAIL.test(email)) throw badRequest("Enter a valid email address (at most 80 characters).");
  const role = assignable(body.role);
  const name = !body.displayName || body.displayName.trim() === "" ? email.slice(0, email.indexOf("@")) : body.displayName.trim();
  return tx(async (database) => {
    const existing = await findByEmailOrUsername(database, email);
    if (existing && existing.removed_at === null)
      throw new HttpError(409, "That account is already authorized. Change its role or status in the list instead.");
    let id: number;
    if (existing) {
      await database.update("UPDATE admin_users SET email = COALESCE(email, ?), removed_at = NULL, enabled = TRUE, role = ?, added_by = ? WHERE id = ?",
        [email, role, ctx.username(), existing.id]);
      await audit(database, ctx, `ACCOUNT_RESTORE_${role}`, "ADMIN_USER", existing.username);
      id = existing.id;
    } else {
      id = await insertGoogle(database, email, name, role, true, ctx.username());
      await audit(database, ctx, `ACCOUNT_ADD_${role}`, "ADMIN_USER", email);
    }
    return Res.created(accountView((await findById(database, id))!, ctx));
  });
}

async function changeAccount(ctx: Ctx) {
  const id = ctx.id();
  const body = parse(z.object({ role: optString(), enabled: optBool() }), await ctx.json());
  return tx(async (database) => {
    const user = await editable(database, id, ctx);
    if ((body.role ?? null) === null && (body.enabled ?? null) === null) throw badRequest("Nothing to change.");
    if (body.role !== null && body.role !== undefined) {
      const role = assignable(body.role);
      if (role !== user.role) {
        await keepAnOwner(database, user);
        await database.update("UPDATE admin_users SET role = ? WHERE id = ?", [role, user.id]);
        await audit(database, ctx, `ACCOUNT_ROLE_${user.role}_TO_${role}`, "ADMIN_USER", user.username);
        user.role = role;
      }
    }
    if (body.enabled !== null && body.enabled !== undefined && body.enabled !== user.enabled) {
      if (!body.enabled) await keepAnOwner(database, user);
      await database.update("UPDATE admin_users SET enabled = ? WHERE id = ?", [body.enabled, user.id]);
      await audit(database, ctx, body.enabled ? "ACCOUNT_ENABLE" : "ACCOUNT_DISABLE", "ADMIN_USER", user.username);
      if (!body.enabled) await endSessionsOf(user.username, database);
    }
    return accountView((await findById(database, user.id))!, ctx);
  });
}

async function removeAccount(ctx: Ctx) {
  const id = ctx.id();
  return tx(async (database) => {
    const user = await editable(database, id, ctx);
    await keepAnOwner(database, user);
    await database.update("UPDATE admin_users SET removed_at = CURRENT_TIMESTAMP(6), enabled = FALSE WHERE id = ?", [user.id]);
    await audit(database, ctx, "ACCOUNT_REMOVE", "ADMIN_USER", user.username);
    await endSessionsOf(user.username, database);
    return { status: "removed" };
  });
}

export function register(r: Router) {
  r.get("/auth/options", () => ({ google: googleConfigured(), passwordLogin: config().admin.passwordLogin }));
  r.get("/auth/csrf", (ctx) => ({ token: csrfToken(ctx) }));
  r.post("/auth/login", login);
  r.get("/auth/me", (ctx) => sessionView(ctx));
  r.post("/auth/logout", logout);
  r.get("/auth/google/start", googleStart);
  r.get("/auth/google/callback", googleCallback);
  r.post("/admin/account/password", changePassword);
  r.get("/admin/accounts", listAccounts);
  r.post("/admin/accounts", addAccount);
  r.patch("/admin/accounts/:id", changeAccount);
  r.delete("/admin/accounts/:id", removeAccount);
}
