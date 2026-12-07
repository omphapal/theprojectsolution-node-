import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/database/pool";
import { bootstrapAccounts } from "../../src/services/startup";
import { ADMIN, type App, Client, configured, SITE, startApp, unlock } from "./support";

/**
 * Port of the Java GoogleAdminLoginIntegrationTest. Google is replaced by a local fake that behaves like it where it
 * matters: a token endpoint returning an RS256-signed OpenID Connect ID token and a JWKS endpoint with the public key,
 * so the real signature, issuer, audience, expiry, nonce and email_verified checks all run.
 */
const run = configured() ? describe : describe.skip;

const CLIENT_ID = "test-client.apps.googleusercontent.com";
const OWNER = "owner@example.com";
const DEVELOPER = "developer@example.com";
const DENIED = `${SITE}/admin/login?error=denied`;

type Key = { privateKey: CryptoKey; jwk: JWK };
let googleKey: Key, attackerKey: Key, signWith: Key;
let nextClaims: Record<string, unknown> = {};
let lastTokenRequest: URLSearchParams = new URLSearchParams();

async function key(): Promise<Key> {
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  return { privateKey, jwk: { ...(await exportJWK(publicKey)), kid: "google-key", alg: "RS256", use: "sig" } };
}

function fakeGoogle(): Server {
  return createServer(async (req, res) => {
    if (req.url === "/jwks") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ keys: [googleKey.jwk] }));
      return;
    }
    if (req.url === "/token") {
      let form = "";
      for await (const chunk of req) form += chunk;
      lastTokenRequest = new URLSearchParams(form);
      const { exp, iat, ...rest } = nextClaims as { exp: number; iat: number };
      const idToken = await new SignJWT(rest).setProtectedHeader({ alg: "RS256", kid: "google-key" }).setIssuedAt(iat).setExpirationTime(exp).sign(signWith.privateKey);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ access_token: "x", token_type: "Bearer", expires_in: 3599, id_token: idToken }));
      return;
    }
    res.writeHead(404); res.end();
  });
}

const query = (url: string) => Object.fromEntries(new URL(url).searchParams);

run("Google admin sign-in (MySQL)", () => {
  let app: App;
  let google: Server;
  beforeAll(async () => {
    googleKey = await key(); attackerKey = await key(); signWith = googleKey;
    google = fakeGoogle();
    await new Promise<void>((r) => google.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(google.address() as AddressInfo).port}`;
    app = await startApp({ GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: "test-client-secret", GOOGLE_TOKEN_URI: `${base}/token`, GOOGLE_JWKS_URI: `${base}/jwks`,
      ADMIN_OWNER_EMAIL: OWNER, ADMIN_DEVELOPER_EMAIL: DEVELOPER, ADMIN_DEVELOPER_ENABLED: "false" });
    await new Client().get("/auth/csrf"); // start-up (bootstrap) runs on the first request
  });
  afterAll(async () => { await app?.close(); google?.closeAllConnections(); await new Promise((r) => google?.close(r)); });
  beforeEach(async () => {
    await app.resetLimits();
    signWith = googleKey;
    await app.exec("DELETE FROM admin_users WHERE username <> ?", [ADMIN]);
    await bootstrapAccounts(db());
  });

  /** Completes the flow begun by `browser` (after /auth/google/start); the browser also smuggles email/role in the query. */
  async function callback(browser: Client, start: { headers: Headers }, email: string, subject: string, tweak: (c: Record<string, unknown>) => void = () => {}) {
    const q = query(start.headers.get("location")!);
    const now = Math.floor(Date.now() / 1000);
    const claims: Record<string, unknown> = { iss: "https://accounts.google.com", aud: CLIENT_ID, azp: CLIENT_ID, sub: subject, email, email_verified: true,
      name: "Test Person", nonce: q.nonce, iat: now, exp: now + 3600 };
    tweak(claims);
    nextClaims = claims;
    return browser.get(`/auth/google/callback?code=one-time-code&state=${encodeURIComponent(q.state)}&email=${OWNER}&role=OWNER`);
  }

  async function googleSignIn(email: string, subject: string, next = "", expected = `${SITE}/admin`): Promise<Client> {
    const browser = new Client();
    const start = await browser.get(`/auth/google/start${next}`);
    expect(start.status).toBe(302);
    const before = browser.cookie("TPS_SESSION");
    const cb = await callback(browser, start, email, subject);
    expect(cb.headers.get("location"), cb.text).toBe(expected);
    expect(browser.cookie("TPS_SESSION")).toBeTruthy();
    expect(browser.cookie("TPS_SESSION"), "a new session id after signing in").not.toBe(before);
    return browser.csrf();
  }

  async function callbackLocation(email: string, subject: string, tweak?: (c: Record<string, unknown>) => void): Promise<string> {
    const browser = new Client();
    const cb = await callback(browser, await browser.get("/auth/google/start"), email, subject, tweak);
    expect(cb.status).toBe(302);
    return cb.headers.get("location") ?? "";
  }

  it("the owner signs in with Google", async () => {
    const browser = new Client();
    const start = await browser.get("/auth/google/start?next=/admin/enquiries");
    expect(start.status).toBe(302);
    const location = start.headers.get("location")!;
    expect(location.startsWith("https://accounts.google.com/o/oauth2/v2/auth?"), location).toBe(true);
    const q = query(location);
    expect(q).toMatchObject({ client_id: CLIENT_ID, redirect_uri: `${SITE}/backend/auth/google/callback`, response_type: "code", scope: "openid email profile", code_challenge_method: "S256" });
    expect(q.code_challenge && q.state && q.nonce).toBeTruthy();
    expect(location).not.toContain("test-client-secret");

    const logins = await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'LOGIN_GOOGLE' AND resource_id = ?", [OWNER]);
    const cb = await callback(browser, start, OWNER, "sub-owner");
    expect(cb.headers.get("location")).toBe(`${SITE}/admin/enquiries`);
    expect(lastTokenRequest.get("client_secret")).toBe("test-client-secret");
    expect(lastTokenRequest.get("code_verifier")).toBeTruthy();
    const owner = await browser.csrf();
    const me = (await owner.get("/auth/me")).json;
    expect(me.role).toBe("OWNER");
    expect(me.primaryOwner).toBe(true);
    expect((await owner.get("/admin/accounts")).status).toBe(200);
    expect((await owner.get("/admin/dashboard")).status).toBe(200);
    expect((await app.one("SELECT google_subject FROM admin_users WHERE email = ?", [OWNER])).google_subject).toBe("sub-owner");
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE email = ? AND last_login_at IS NOT NULL", [OWNER])).toBe(1);
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'LOGIN_GOOGLE' AND resource_id = ?", [OWNER])).toBe(logins + 1);
  });

  it("a secondary admin signs in and cannot manage accounts", async () => {
    const owner = await googleSignIn(OWNER, "sub-owner");
    const added = await owner.post("/admin/accounts", { email: "Helper@Example.com", role: "ADMIN" });
    expect(added.status, added.text).toBe(201);
    expect((await app.one("SELECT role, added_by FROM admin_users WHERE email = 'helper@example.com'"))).toEqual({ role: "ADMIN", added_by: OWNER });
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'ACCOUNT_ADD_ADMIN' AND resource_id = 'helper@example.com'")).toBe(1);
    const helper = await googleSignIn("helper@example.com", "sub-helper");
    expect((await helper.get("/admin/dashboard")).status).toBe(200);
    expect((await helper.get("/admin/enquiries")).status).toBe(200);
    expect((await helper.get("/admin/accounts")).status).toBe(403);
    const ownerId = (await app.one("SELECT id FROM admin_users WHERE email = ?", [OWNER])).id;
    expect((await helper.delete(`/admin/accounts/${ownerId}`)).status).toBe(403);
    expect((await helper.post("/admin/accounts", { email: "friend@example.com", role: "ADMIN" })).status).toBe(403);
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE email = 'friend@example.com'")).toBe(0);
  });

  it("the developer is disabled until the owner enables it, and sees only technical tools", async () => {
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE email = ? AND enabled = TRUE", [DEVELOPER])).toBe(0);
    expect((await app.one("SELECT role FROM admin_users WHERE email = ?", [DEVELOPER])).role).toBe("DEVELOPER");
    expect(await callbackLocation(DEVELOPER, "sub-dev")).toBe(DENIED);

    const owner = await googleSignIn(OWNER, "sub-owner");
    const dev = (await app.one("SELECT id FROM admin_users WHERE email = ?", [DEVELOPER])).id;
    expect((await owner.patch(`/admin/accounts/${dev}`, { enabled: true })).status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'ACCOUNT_ENABLE' AND resource_id = ?", [DEVELOPER])).toBe(1);

    const developer = await googleSignIn(DEVELOPER, "sub-dev");
    expect((await developer.get("/auth/me")).json.role).toBe("DEVELOPER");
    const status = await developer.get("/admin/developer/status");
    expect(status.status, status.text).toBe(200);
    expect(status.text).toContain('"UP"');
    for (const path of ["/admin/enquiries", "/admin/leads", "/admin/custom-requests", "/admin/dashboard", "/admin/analytics/summary", "/admin/accounts", "/admin/audit-logs"])
      expect((await developer.get(path)).status, path).toBe(403);
  });

  it("unauthorized and unverified Google accounts are refused", async () => {
    const before = await app.count("SELECT COUNT(*) FROM admin_users");
    expect(await callbackLocation("stranger@gmail.com", "sub-stranger")).toBe(DENIED);
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'LOGIN_DENIED' AND resource_id = 'stranger@gmail.com'")).toBe(1);
    expect(await callbackLocation(OWNER, "sub-owner", (c) => { c.email_verified = false; })).toBe(DENIED);
    expect(await app.count("SELECT COUNT(*) FROM admin_users")).toBe(before);
    expect((await app.one("SELECT google_subject FROM admin_users WHERE email = ?", [OWNER])).google_subject).toBeNull();
  });

  it("students and visitors cannot get into the admin panel", async () => {
    const s = await new Client().csrf();
    const r = await s.post("/leads/catalogue", unlock("iot", "Asha Patil", "9822001122"));
    expect(r.status, r.text).toBe(201);
    expect(await callbackLocation("asha.patil@gmail.com", "sub-asha")).toBe(DENIED);
    expect((await s.get("/admin/dashboard")).status).toBe(401);
    expect((await s.post("/admin/accounts", { email: "asha.patil@gmail.com", role: "ADMIN" })).status).toBe(401);
    for (const path of ["/admin/accounts", "/admin/dashboard", "/admin/enquiries", "/admin/developer/status", "/admin/custom-requests/export.csv"])
      expect((await new Client().get(path)).status, path).toBe(401);
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE email = 'asha.patil@gmail.com'")).toBe(0);
  });

  it("the owner manages roles and revocation takes effect immediately", async () => {
    const owner = await googleSignIn(OWNER, "sub-owner");
    expect((await owner.post("/admin/accounts", { email: "staff@example.com", role: "ADMIN" })).status).toBe(201);
    const staff = (await app.one("SELECT id FROM admin_users WHERE email = 'staff@example.com'")).id;
    let session = await googleSignIn("staff@example.com", "sub-staff");
    expect((await session.get("/admin/enquiries")).status).toBe(200);

    expect((await owner.patch(`/admin/accounts/${staff}`, { role: "DEVELOPER" })).status).toBe(200);
    expect((await app.one("SELECT role FROM admin_users WHERE id = ?", [staff])).role).toBe("DEVELOPER");
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'ACCOUNT_ROLE_ADMIN_TO_DEVELOPER' AND resource_id = 'staff@example.com'")).toBe(1);
    expect((await session.get("/admin/enquiries")).status).toBe(403);
    expect((await session.get("/admin/developer/status")).status).toBe(200);
    expect((await owner.patch(`/admin/accounts/${staff}`, { role: "OWNER" })).status).toBe(400);
    expect((await owner.post("/admin/accounts", { email: "boss@example.com", role: "OWNER" })).status).toBe(400);

    expect((await owner.patch(`/admin/accounts/${staff}`, { enabled: false })).status).toBe(200);
    expect((await session.get("/admin/developer/status")).status).toBe(401);
    expect(await callbackLocation("staff@example.com", "sub-staff")).toBe(DENIED);
    expect((await owner.patch(`/admin/accounts/${staff}`, { enabled: true })).status).toBe(200);
    session = await googleSignIn("staff@example.com", "sub-staff");

    expect((await owner.delete(`/admin/accounts/${staff}`)).status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE id = ? AND removed_at IS NOT NULL AND enabled = FALSE", [staff])).toBe(1);
    expect((await owner.get("/admin/accounts")).text).not.toContain("staff@example.com");
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'ACCOUNT_REMOVE' AND resource_id = 'staff@example.com'")).toBe(1);
    expect((await session.get("/admin/developer/status")).status).toBe(401);
    expect((await session.get("/auth/me")).status).toBe(401);
    expect(await callbackLocation("staff@example.com", "sub-staff")).toBe(DENIED);
    expect((await owner.post("/admin/accounts", { email: "staff@example.com", role: "ADMIN" })).status).toBe(201);
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE email = 'staff@example.com' AND removed_at IS NULL AND id = ?", [staff])).toBe(1);
  });

  it("the primary owner is protected and signing out ends access", async () => {
    const owner = await googleSignIn(OWNER, "sub-owner");
    const ownerId = (await app.one("SELECT id FROM admin_users WHERE email = ?", [OWNER])).id;
    expect((await owner.delete(`/admin/accounts/${ownerId}`)).status).toBe(403);
    expect((await owner.patch(`/admin/accounts/${ownerId}`, { enabled: false })).status).toBe(403);
    expect((await owner.patch(`/admin/accounts/${ownerId}`, { role: "ADMIN" })).status).toBe(403);
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE id = ? AND role = 'OWNER' AND enabled = TRUE AND removed_at IS NULL", [ownerId])).toBe(1);
    expect((await owner.clone({ csrfHeader: false }).post("/admin/accounts", { email: "csrf@example.com", role: "ADMIN" })).status).toBe(403);
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE email = 'csrf@example.com'")).toBe(0);
    const sameCookies = owner.clone();
    expect((await owner.post("/auth/logout")).status).toBe(200);
    expect((await sameCookies.get("/admin/accounts")).status).toBe(401);
    expect((await sameCookies.get("/auth/me")).status).toBe(401);
  });

  it("forged or mismatched tokens are rejected", async () => {
    const error = `${SITE}/admin/login?error=google`;
    expect(await callbackLocation(OWNER, "sub-owner", (c) => { c.aud = "someone-elses-client.apps.googleusercontent.com"; }), "audience").toBe(error);
    expect(await callbackLocation(OWNER, "sub-owner", (c) => { c.iss = "https://evil.example.com"; }), "issuer").toBe(error);
    expect(await callbackLocation(OWNER, "sub-owner", (c) => { c.exp = Math.floor(Date.now() / 1000) - 600; }), "expired").toBe(error);
    expect(await callbackLocation(OWNER, "sub-owner", (c) => { c.nonce = "replayed-nonce"; }), "nonce").toBe(error);
    expect(await callbackLocation(OWNER, "sub-owner", (c) => { c.azp = "other-client"; }), "authorized party").toBe(error);
    signWith = attackerKey;
    expect(await callbackLocation(OWNER, "sub-owner"), "signature").toBe(error);
    signWith = googleKey;
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE email = ? AND google_subject IS NOT NULL", [OWNER])).toBe(0);

    let browser = new Client();
    let q = query((await browser.get("/auth/google/start")).headers.get("location")!);
    expect((await browser.get("/auth/google/callback?code=abc&state=forged")).headers.get("location")).toBe(`${SITE}/admin/login?error=expired`);
    expect((await browser.get(`/auth/google/callback?code=abc&state=${q.state}`)).headers.get("location"), "state was consumed").toBe(`${SITE}/admin/login?error=expired`);
    browser = new Client();
    q = query((await browser.get("/auth/google/start")).headers.get("location")!);
    expect((await browser.get(`/auth/google/callback?error=access_denied&state=${q.state}`)).headers.get("location")).toBe(`${SITE}/admin/login?error=cancelled`);
    await googleSignIn(OWNER, "sub-owner", "?next=//evil.example.com", `${SITE}/admin`);
  });

  it("an email linked to another Google account is refused", async () => {
    await googleSignIn(OWNER, "sub-owner");
    expect(await callbackLocation(OWNER, "sub-impostor")).toBe(DENIED);
    expect((await app.one("SELECT google_subject FROM admin_users WHERE email = ?", [OWNER])).google_subject).toBe("sub-owner");
  });

  it("sign-in options reveal no accounts", async () => {
    const options = await new Client().get("/auth/options");
    expect(options.status).toBe(200);
    expect(options.json).toEqual({ google: true, passwordLogin: true });
  });
});
