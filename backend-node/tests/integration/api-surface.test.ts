import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type App, Client, configured, login, startApp } from "./support";

/**
 * Endpoints the Java integration tests did not cover: the contact form, health, cron jobs, the read-only database
 * explorer, audit log, overview, catalogue administration, public CMS reads, taxonomy lists and the /api/v1 prefix.
 */
const run = configured() ? describe : describe.skip;

const CRON = "cron-secret-for-integration-tests-0123456789";

run("remaining API surface (MySQL)", () => {
  let app: App;
  let admin: Client;
  beforeAll(async () => { app = await startApp({ CRON_SECRET: CRON }); });
  afterAll(async () => { await app?.close(); });
  beforeEach(async () => { await app.resetLimits(); admin = await login(); });
  const anon = () => new Client();

  it("health answers UP on both prefixes", async () => {
    const h = await anon().get("/actuator/health");
    expect(h.status).toBe(200);
    expect(h.json).toEqual({ status: "UP" });
    const v1 = await new Client(undefined, "/api/v1").get("/actuator/health");
    expect(v1.status).toBe(200);
    expect(v1.json).toEqual({ status: "UP" });
  });

  it("the contact form validates, stores, notifies and is rate limited", async () => {
    const good = { name: "Asha Patil", email: "asha@example.com", mobile: "9876543210", domain: "iot", description: "I need help with an IoT parking project.", consentGiven: true };
    expect((await anon().post("/enquiries", good)).status, "CSRF applies").toBe(403);
    const bad = await (await anon().csrf()).post("/enquiries", { name: "", email: "nope", mobile: "12", description: "short" });
    expect(bad.status).toBe(400);
    for (const k of ["name", "email", "mobile", "description"]) expect(bad.json.fields, "Bean Validation errors (ApiExceptionHandler: fields)").toHaveProperty(k);
    expect((await (await anon().csrf()).post("/enquiries", { ...good, consentGiven: false })).status, "consent is required").toBe(400);

    const ok = await (await anon().csrf()).post("/enquiries", good);
    expect(ok.status, ok.text).toBe(201);
    expect(ok.json.referenceId).toMatch(/^TPS-/);
    expect(await app.count("SELECT COUNT(*) FROM enquiries WHERE reference_id = ? AND consent_given = TRUE AND status = 'NEW'", [ok.json.referenceId])).toBe(1);
    const list = (await admin.get("/admin/enquiries")).json;
    expect(JSON.stringify(list)).toContain(ok.json.referenceId);
    expect((await anon().get("/admin/enquiries")).status).toBe(401);

    await app.resetLimits();
    let last = 0;
    for (let i = 0; i < 9; i++) last = (await (await new Client("198.51.100.77").csrf()).post("/enquiries", good)).status;
    expect(last, "the 9th enquiry within an hour is refused").toBe(429);
  });

  it("cron jobs need the key, answer 404 otherwise, and clean up", async () => {
    expect((await anon().post("/internal/cron/retention")).status).toBe(404);
    expect((await anon().post("/internal/cron/retention", undefined, { "x-cron-key": "wrong" })).status).toBe(404);
    expect((await anon().post("/internal/cron/no-such-task", undefined, { "x-cron-key": CRON })).status).toBe(404);

    await app.exec("INSERT INTO admin_sessions (id_hash, username, data_json, created_at, last_seen_at) VALUES (REPEAT('a', 64), NULL, '{}', NOW(6) - INTERVAL 2 DAY, NOW(6) - INTERVAL 2 DAY)");
    await app.exec("INSERT INTO rate_limit_hits (rule, client, window_start, hits) VALUES ('login', '192.0.2.1', ?, 3)", [Math.floor(Date.now() / 1000) - 3 * 3600]);
    await app.exec("INSERT INTO security_events (occurred_at, rule, path, network) VALUES (NOW(6) - INTERVAL 2 DAY, 'login', '/auth/login', '192.0.2.0/24')");
    const r = await new Client(undefined, "/api/v1").post("/internal/cron/retention", undefined, { "x-cron-key": CRON });
    expect(r.status, r.text).toBe(200);
    expect(r.json.ok).toBe(true);
    expect(Object.keys(r.json.results).sort()).toEqual(["analytics-retention", "housekeeping", "lead-retention"]);
    expect(await app.count("SELECT COUNT(*) FROM admin_sessions WHERE id_hash = REPEAT('a', 64)")).toBe(0);
    expect(await app.count("SELECT COUNT(*) FROM rate_limit_hits WHERE client = '192.0.2.1'")).toBe(0);
    expect(await app.count("SELECT COUNT(*) FROM security_events WHERE network = '192.0.2.0/24'")).toBe(0);
    expect((await anon().get("/internal/cron/housekeeping", { "x-cron-key": CRON })).status).toBe(200);
  });

  it("the database explorer is read-only, masks nothing secret and exports CSV", async () => {
    expect((await anon().get("/admin/database/tables")).status).toBe(401);
    const tables = await admin.get("/admin/database/tables");
    expect(tables.status, tables.text).toBe(200);
    expect(tables.text).toContain("admin_users");
    expect(tables.text).not.toContain("admin_sessions");
    const users = await admin.get("/admin/database/tables/admin_users/records");
    expect(users.status).toBe(200);
    expect(users.text).toContain("integration-admin");
    expect(users.text).not.toMatch(/password_hash|\$2[aby]\$/);
    expect((await admin.get("/admin/database/tables/admin_sessions/records")).status).toBe(404);
    expect((await admin.get("/admin/database/tables/mysql.user/records")).status).toBe(404);
    const csv = await admin.get("/admin/database/tables/admin_users/export.csv");
    expect(csv.status).toBe(200);
    expect(csv.text.split("\r\n")[0]).toContain("username");
  });

  it("overview, audit log, notes and notifications answer for admins only", async () => {
    for (const path of ["/admin/overview", "/admin/audit-logs", "/admin/notes?subjectType=ENQUIRY&subjectId=1", "/admin/notifications/feed"]) {
      expect((await anon().get(path)).status, path).toBe(401);
      expect((await admin.get(path)).status, path).toBe(200);
    }
    const audit = (await admin.get("/admin/audit-logs?q=login")).json;
    expect(JSON.stringify(audit)).toContain("LOGIN");
  });

  it("catalogue administration: dry run, apply, idempotent re-apply, summary, batches, duplicates", async () => {
    const dry = await admin.post("/admin/catalogue/import?mode=dry-run");
    expect(dry.status, dry.text.slice(0, 300)).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM project_sources")).toBe(0);
    expect((await admin.post("/admin/catalogue/import?mode=wipe")).status).toBe(400);
    const applied = await admin.post("/admin/catalogue/import?mode=apply");
    expect(applied.status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM project_sources")).toBe(693);
    const projects = await app.count("SELECT COUNT(*) FROM projects");
    expect((await admin.post("/admin/catalogue/import?mode=apply")).status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM projects")).toBe(projects);

    const summary = (await admin.get("/admin/catalogue/summary")).json;
    expect(summary.sourceReferences).toBe(693);
    expect(summary.pendingDuplicates).toBe(16);
    expect((await admin.get("/admin/catalogue/batches")).json.length, "a dry run records no batch, as in Java").toBe(2);
    const dups = await admin.get("/admin/catalogue/duplicates");
    expect(dups.status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'IMPORT_APPLY'")).toBe(2);
    expect((await anon().post("/admin/catalogue/import?mode=apply")).status).toBeGreaterThanOrEqual(401);
  });

  it("public content and taxonomy lists answer without signing in", async () => {
    for (const path of ["/faqs", "/testimonials", "/articles", "/content/site", "/content/site-settings", "/domains", "/branches", "/degrees", "/project-types", "/technologies",
      "/catalogue/domains", "/catalogue/themes", "/catalogue/sitemap"]) {
      const r = await anon().get(path);
      expect(r.status, `${path} ${r.text.slice(0, 200)}`).toBe(200);
    }
    expect((await anon().get("/articles/no-such-article")).status).toBe(404);
    expect((await anon().delete("/faqs")).status, "CSRF is checked before routing, as in Spring").toBe(403);
    expect((await (await anon().csrf()).delete("/faqs")).status, "only GET /faqs is public (SecurityConfig)").toBe(401);
    expect((await admin.delete("/faqs")).status, "wrong method").toBe(405);
    expect((await anon().get("/definitely/not/an/endpoint")).status, "unknown paths need authentication first (anyRequest().authenticated())").toBe(401);
    expect((await admin.get("/definitely/not/an/endpoint")).status).toBe(404);
  });
});
