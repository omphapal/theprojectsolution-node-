import bcrypt from "bcryptjs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ADMIN, ADMIN_PASSWORD, type App, Client, configured, login, startApp, student } from "./support";

/**
 * Port of the Java AdminSecurityIntegrationTest: who can reach the admin API, against real MySQL. Students are
 * recognised by the "lead" cookie, which must never count as an admin sign-in.
 */
const run = configured() ? describe : describe.skip;

run("admin security (MySQL)", () => {
  let app: App;
  beforeAll(async () => { app = await startApp(); });
  afterAll(async () => { await app?.close(); });

  beforeEach(async () => {
    await app.resetLimits();
    await app.exec("DELETE FROM admin_users WHERE username <> ?", [ADMIN]);
    await app.exec("UPDATE admin_users SET enabled = TRUE WHERE username = ?", [ADMIN]);
  });
  afterEach(async () => {
    await app.exec("UPDATE admin_users SET enabled = TRUE, role = 'ADMIN', password_hash = ? WHERE username = ?", [await bcrypt.hash(ADMIN_PASSWORD, 4), ADMIN]);
    await app.exec("DELETE FROM admin_users WHERE username <> ?", [ADMIN]);
  });

  const anon = () => new Client();

  it("keeps visitors and students out of the admin API", async () => {
    // Bootstrap happens on the first request of the process.
    await anon().get("/auth/csrf");
    for (const path of ["/admin/accounts", "/admin/dashboard", "/admin/enquiries", "/admin/custom-requests/export.csv", "/admin/audit-logs"])
      expect((await anon().get(path)).status, path).toBe(401);

    const asha = await student("Asha Patil", "9822001122");
    expect((await asha.get("/admin/accounts")).status).toBe(401);
    expect((await asha.get("/admin/dashboard")).status).toBe(401);
    const admins = await app.count("SELECT COUNT(*) FROM admin_users");
    expect((await asha.post("/admin/accounts", { email: "asha@example.com", role: "ADMIN" })).status).toBe(401);
    expect((await asha.post("/auth/register", { username: "asha", password: "a-very-long-password-1", role: "ADMIN" })).status).toBe(401);
    expect(await app.count("SELECT COUNT(*) FROM admin_users")).toBe(admins);

    const ravi = await student("Ravi Kulkarni", "9822003344");
    const raviMe = (await ravi.get("/leads/me")).text;
    expect(raviMe).toContain("Ravi");
    expect(raviMe).not.toContain("Asha");
    expect((await ravi.get("/admin/leads")).status).toBe(401);

    expect((await anon().get("/catalogue/projects?pageSize=5")).status).toBe(200);
    expect((await anon().get("/projects?pageSize=5")).status, "names stay behind the free unlock form").toBe(403);
    expect((await ravi.get("/projects?pageSize=5")).status).toBe(200);
  });

  it("refuses unknown sessions and writes without the CSRF token", async () => {
    expect((await anon().setCookie("TPS_SESSION", "0123456789ABCDEF0123456789ABCDEF0123456789A").get("/admin/dashboard")).status).toBe(401);
    const admin = await login();
    const noHeader = admin.clone({ csrfHeader: false });
    expect((await noHeader.post("/admin/notes", { subjectType: "ENQUIRY", subjectId: 1, body: "csrf-test" })).status).toBe(403);
    expect(await app.count("SELECT COUNT(*) FROM admin_notes WHERE body = 'csrf-test'")).toBe(0);
  });

  it("an admin signs in, works with real data and loses access after signing out", async () => {
    const c = await anon().csrf();
    expect((await c.post("/auth/login", { username: ADMIN, password: "wrong-password-value" })).status).toBe(401);
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'LOGIN_FAILED' AND resource_id = ?", [ADMIN])).toBeGreaterThan(0);
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE resource_id LIKE '%wrong-password%'")).toBe(0);

    const admin = await login();
    const me = (await admin.get("/auth/me")).json;
    expect(me.roles).toContain("ROLE_ADMIN");
    expect(await app.count("SELECT COUNT(*) FROM admin_users WHERE username = ? AND last_login_at IS NOT NULL", [ADMIN])).toBe(1);

    const dashboard = await admin.get("/admin/dashboard");
    expect(dashboard.status).toBe(200);
    expect(dashboard.text, "hashes never leave the server").not.toContain("$2a$");
    expect(dashboard.text).not.toContain("$2b$");

    const created = await admin.post("/admin/projects", { title: "Security test project", slug: "security-test-project", abstract: "First" });
    expect(created.status, created.text).toBe(201);
    const id = created.json.id;
    const updated = await admin.put(`/admin/projects/${id}`, { title: "Security test project v2", slug: "security-test-project", abstract: "Second" });
    expect(updated.status, updated.text).toBe(200);
    expect((await app.one("SELECT title FROM projects WHERE id = ?", [id])).title).toBe("Security test project v2");

    await app.exec("INSERT INTO enquiries (reference_id, name, email, mobile, message, consent_given) VALUES ('TPS-SECTEST', 'A B', 'a@b.co', '9876543210', 'hello', TRUE)");
    const enquiry = (await app.one("SELECT id FROM enquiries WHERE reference_id = 'TPS-SECTEST'")).id;
    expect((await admin.patch(`/admin/enquiries/${enquiry}/status`, { status: "RESPONDED" })).status).toBe(200);
    expect((await app.one("SELECT status FROM enquiries WHERE id = ?", [enquiry])).status).toBe("RESPONDED");

    const sameCookies = admin.clone();
    expect((await admin.post("/auth/logout")).status).toBe(200);
    expect((await sameCookies.get("/admin/dashboard")).status).toBe(401);
    expect((await sameCookies.get("/auth/me")).status).toBe(401);

    await app.exec("DELETE FROM enquiries WHERE id = ?", [enquiry]);
    await app.exec("DELETE FROM projects WHERE id = ?", [id]);
  });

  it("password accounts keep working but cannot manage Google accounts", async () => {
    const admin = await login();
    const me = (await admin.get("/auth/me")).json;
    expect(me.role).toBe("ADMIN");
    expect(me.passwordAccount).toBe(true);
    expect((await admin.get("/admin/dashboard")).status).toBe(200);
    expect((await admin.get("/admin/developer/status")).status).toBe(200);
    const accounts = await admin.get("/admin/accounts");
    expect(accounts.status).toBe(403);
    expect(accounts.text).toContain("does not have permission");
    const before = await app.count("SELECT COUNT(*) FROM admin_users");
    expect((await admin.post("/admin/accounts", { email: "me-too@example.com", role: "ADMIN" })).status).toBe(403);
    expect(await app.count("SELECT COUNT(*) FROM admin_users")).toBe(before);

    await app.exec("INSERT INTO admin_users (username, display_name, enabled, email, role) VALUES ('google-only@example.com', 'G', TRUE, 'google-only@example.com', 'ADMIN')");
    const c = await anon().csrf();
    expect((await c.post("/auth/login", { username: "google-only@example.com", password: "anything-at-all-123" })).status).toBe(401);

    expect((await admin.post("/admin/account/password", { currentPassword: "not-it", newPassword: "another-long-password-2" })).status).toBe(400);
    expect((await admin.post("/admin/account/password", { currentPassword: ADMIN_PASSWORD, newPassword: "short" })).status).toBe(400);
    expect((await admin.post("/admin/account/password", { currentPassword: ADMIN_PASSWORD, newPassword: "another-long-password-2" })).status).toBe(200);
    await login(ADMIN, "another-long-password-2");
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'PASSWORD_CHANGE' AND resource_id = ?", [ADMIN])).toBeGreaterThan(0);

    await app.exec("UPDATE admin_users SET enabled = FALSE WHERE username = ?", [ADMIN]);
    expect((await admin.get("/admin/dashboard")).status).toBe(401);
  });

  it("the security overview is for admins; developers only see counts", async () => {
    expect((await anon().get("/admin/security/overview")).status).toBe(401);
    const admin = await login();
    for (let i = 0; i < 11; i++) await (await new Client("203.0.113.7").csrf()).post("/auth/login", { username: "nobody", password: "wrong-password-123" });
    const overview = await admin.get("/admin/security/overview");
    expect(overview.status, overview.text).toBe(200);
    for (const key of ["rateLimits", "recentRefused", "signIns", "signInActivity", "backup", "alerts"]) expect(overview.json, key).toHaveProperty(key);
    expect(overview.json.recentRefused.length).toBeGreaterThan(0);
    expect(overview.text, "only the masked network is shown").not.toContain("203.0.113.7");
    expect((await admin.get("/admin/dashboard")).text).toContain("BACKUP_NOT_CONFIGURED");

    await app.exec("UPDATE admin_users SET role = 'DEVELOPER' WHERE username = ?", [ADMIN]);
    expect((await admin.get("/admin/security/overview")).status).toBe(403);
    expect((await admin.get("/admin/dashboard")).status).toBe(403);
    const status = await admin.get("/admin/developer/status");
    expect(status.status).toBe(200);
    for (const key of ["backup", "disk", "rateLimits"]) expect(status.json).toHaveProperty(key);
    expect(status.text).not.toMatch(/recentRefused|topNetworks/);
  });
});
