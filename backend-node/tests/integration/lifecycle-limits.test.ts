import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type App, Client, configured, login, startApp } from "./support";

/**
 * Ports of the Java ProjectLifecycleTest, EnquiryStatusTest, ActiveAdminFilterTest and the counting part of
 * RateLimitFilterTest, exercised through the API against real MySQL (the Java versions tested entities and filters directly).
 */
const run = configured() ? describe : describe.skip;

run("lifecycle rules, session lifetime and rate limits (MySQL)", () => {
  let app: App;
  let admin: Client;
  beforeAll(async () => { app = await startApp(); });
  afterAll(async () => { await app?.close(); });
  beforeEach(async () => { await app.resetLimits(); await app.exec("DELETE FROM security_events"); admin = await login(); });

  it("projects stay drafts until published; draft/archive hide them; publishing needs a summary", async () => {
    const created = await admin.post("/admin/projects", { title: "Sensor Monitor", slug: "sensor-monitor", abstract: "A useful summary", category: "IoT" });
    expect(created.status, created.text).toBe(201);
    const id = created.json.id;
    expect(created.json.status).toBe("DRAFT");
    expect(created.json.published).toBe(false);

    const published = await admin.patch(`/admin/projects/${id}/publish`, { published: true });
    expect(published.status, published.text).toBe(200);
    expect(published.json.status).toBe("PUBLISHED");
    expect(published.json.published).toBe(true);
    expect((await app.one("SELECT published_at FROM projects WHERE id = ?", [id])).published_at).not.toBeNull();

    const archived = await admin.patch(`/admin/projects/${id}/status`, { status: "ARCHIVED" });
    expect(archived.json).toMatchObject({ status: "ARCHIVED", published: false });
    expect((await admin.patch(`/admin/projects/${id}/status`, { status: "DRAFT" })).json.status).toBe("DRAFT");

    // Statuses that would bypass the lifecycle are refused and change nothing.
    for (const status of ["PUBLISHED", null]) {
      expect((await admin.patch(`/admin/projects/${id}/status`, { status })).status).toBeGreaterThanOrEqual(400);
      expect((await app.one("SELECT status FROM projects WHERE id = ?", [id])).status).toBe("DRAFT");
    }

    const blank = await admin.post("/admin/projects", { title: "No Summary", slug: "no-summary", abstract: " " });
    expect(blank.status, blank.text).toBe(201);
    expect((await admin.patch(`/admin/projects/${blank.json.id}/publish`, { published: true })).status).toBeGreaterThanOrEqual(400);
    expect((await app.one("SELECT published FROM projects WHERE id = ?", [blank.json.id])).published).toBe(0);
  });

  it("enquiries accept only the supported states", async () => {
    await app.exec("INSERT INTO enquiries (reference_id, name, email, mobile, message, consent_given) VALUES ('TPS-12345678', 'Test Person', 'test@example.com', '+1234567890', 'A test enquiry', TRUE)");
    const id = (await app.one("SELECT id FROM enquiries WHERE reference_id = 'TPS-12345678'")).id;
    expect((await admin.patch(`/admin/enquiries/${id}/status`, { status: "IN_REVIEW" })).status).toBe(200);
    expect((await app.one("SELECT status FROM enquiries WHERE id = ?", [id])).status).toBe("IN_REVIEW");
    for (const status of ["PUBLISHED", null]) expect((await admin.patch(`/admin/enquiries/${id}/status`, { status })).status).toBe(400);
    expect((await app.one("SELECT status FROM enquiries WHERE id = ?", [id])).status).toBe("IN_REVIEW");
  });

  it("a session older than the absolute lifetime ends even while in use (ActiveAdminFilter)", async () => {
    expect((await admin.get("/admin/dashboard")).status).toBe(200);
    await app.exec("UPDATE admin_sessions SET created_at = CURRENT_TIMESTAMP(6) - INTERVAL 13 HOUR, last_seen_at = CURRENT_TIMESTAMP(6)");
    const before = await app.count("SELECT COUNT(*) FROM admin_sessions");
    const ended = await admin.clone().get("/admin/dashboard");
    expect(ended.status).toBe(401);
    expect(ended.text).toContain("Sign in again");
    expect(await app.count("SELECT COUNT(*) FROM admin_sessions"), "the session is invalidated (session.isInvalid())").toBe(before - 1);
    expect((await admin.clone().get("/auth/me")).status).toBe(401);
  });

  it("sign-in is blocked after ten attempts per client; other clients and reads are unaffected", async () => {
    const attempt = (ip: string) => new Client(ip).post("/auth/login", { username: "x", password: "y" });
    for (let i = 0; i < 10; i++) expect((await attempt("203.0.113.5")).status).not.toBe(429);
    const blocked = await attempt("203.0.113.5");
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
    expect(blocked.text).toContain("Too many requests");
    expect((await attempt("203.0.113.6")).status).not.toBe(429);
    for (let i = 0; i < 50; i++) expect((await new Client("203.0.113.9").get("/catalogue/domains")).status).toBe(200);

    // Rotating spoofed left-most X-Forwarded-For entries does not give a new identity.
    for (let i = 0; i < 10; i++) await new Client().post("/auth/login", { username: "x", password: "y" }, { "x-forwarded-for": `10.9.9.${i}, 198.51.100.7` });
    expect((await new Client().post("/auth/login", { username: "x", password: "y" }, { "x-forwarded-for": "1.1.1.1, 198.51.100.7" })).status).toBe(429);
  });

  it("refusals are recorded with the masked network only", async () => {
    for (let i = 0; i < 11; i++) await new Client("203.0.113.88").post("/auth/login", { username: "x", password: "y" });
    const overview = (await admin.get("/admin/security/overview")).json;
    expect(overview.recentRefused.length).toBe(1);
    expect(overview.recentRefused[0]).toMatchObject({ rule: "login", network: "203.0.113.0/24" });
    expect(JSON.stringify(overview)).not.toContain("203.0.113.88");
    expect(overview.rateLimits.refusedLastHour).toBe(1);
  });
});
