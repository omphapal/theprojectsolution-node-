import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runImport } from "../../src/services/catalogue/importer";
import { invalidateCatalogue } from "../../src/services/catalogue/store";
import { type App, Client, configured, login, startApp, unlock } from "./support";

/** Port of the Java CatalogueAndLeadIntegrationTest: catalogue import and the server-side catalogue gate. */
const run = configured() ? describe : describe.skip;

const DETAILED = "smart-irrigation-system-esp32";
const OTHER = "fruit-disease-detection-cnn";
const interest = (slug: string, name: string, mobile: string) =>
  JSON.stringify({ projectSlug: slug, name, mobile, course: "BE E&TC", consent: true, elapsedMs: 5000 });

run("catalogue import and lead gate (MySQL)", () => {
  let app: App;
  beforeAll(async () => {
    app = await startApp();
    const report = await runImport(false);
    expect(report.verified(), report.outcome).toBe(true);
    invalidateCatalogue();
  });
  afterAll(async () => { await app?.close(); });
  beforeEach(async () => {
    await app.resetLimits();
    await app.exec("DELETE FROM leads");
    await app.exec("DELETE FROM enquiry_status_history");
  });

  const anon = () => new Client();
  const withLead = (lead: Client) => { const c = new Client(); const t = lead.cookie("tps_lead"); if (t) c.setCookie("tps_lead", t); return c; };

  it("import is idempotent and matches the source counts", async () => {
    const projects = await app.count("SELECT COUNT(*) FROM projects");
    const again = await runImport(false);
    expect(again.verified(), again.outcome).toBe(true);
    expect(again.inserted, "a second import must not insert anything").toBe(0);
    expect(again.sourceRecords).toBe(688);
    expect(again.sourceReferences).toBe(693);
    expect(await app.count("SELECT COUNT(*) FROM projects")).toBe(projects);
    expect(await app.count("SELECT COUNT(*) FROM project_sources")).toBe(693);
    expect(await app.count("SELECT COUNT(*) FROM (SELECT project_id FROM project_sources GROUP BY project_id HAVING COUNT(*) > 1) d")).toBe(5);
    expect(await app.count("SELECT COUNT(*) FROM project_duplicate_candidates")).toBe(16);
    expect(await app.count("SELECT COUNT(*) FROM project_sources WHERE source_file = 'Final year topic Project.pdf'")).toBe(52);
    expect(await app.count("SELECT COUNT(*) FROM project_sources WHERE source_section = 'IoT' AND source_file = 'AI&ML TOPICS FINAL YEAR.pdf'")).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM projects p WHERE NOT EXISTS (SELECT 1 FROM project_media m WHERE m.project_id = p.id)")).toBe(0);
    const dry = await runImport(true);
    expect(dry.outcome.startsWith("DRY RUN"), dry.outcome).toBe(true);
    expect(await app.count("SELECT COUNT(*) FROM projects")).toBe(projects);
  });

  it("the locked catalogue shows counts but no names and puts IoT first", async () => {
    const list = await anon().get("/catalogue/projects?pageSize=1000");
    expect(list.status).toBe(200);
    for (const s of ['"features"', '"deliverables"', '"title"', '"slug"', '"abstract"', "Smart Irrigation"]) expect(list.text).not.toContain(s);
    expect(list.headers.get("cache-control") ?? "").toContain("no-store");
    expect(list.json.locked).toBe(true);
    expect(list.json.total).toBeGreaterThanOrEqual(688);
    expect(list.json.items[0].domain).toBe("iot");

    const far = await anon().get("/catalogue/projects?page=2147484&pageSize=1000");
    expect(far.status, far.text).toBe(200);
    expect(far.json.items).toEqual([]);
    expect((await anon().get("/catalogue/projects?page=abc")).status).toBe(400);
    expect((await anon().get("/catalogue/no-such-route/at-all")).status).toBe(404);

    expect((await anon().get("/projects")).status).toBe(403);
    expect((await anon().get(`/projects/${DETAILED}/related`)).status).toBe(403);
    const legacy = await anon().get(`/projects/${DETAILED}`);
    expect(legacy.status).toBe(200);
    expect(legacy.text).not.toContain('"features"');

    const teaser = (await anon().get(`/catalogue/projects/${DETAILED}`)).json;
    expect(teaser.title).toBeTruthy();
    const summary = String(teaser.abstract);
    expect(summary.length <= 181 && !summary.includes(". "), summary).toBe(true);

    const sitemap = (await anon().get("/catalogue/sitemap")).json;
    expect(sitemap.length).toBeGreaterThanOrEqual(688);
    expect(JSON.stringify(sitemap[0])).not.toContain("title");
    const iot = (await anon().get("/catalogue/domains")).json.find((d: any) => d.slug === "iot");
    expect(iot.count).toBeGreaterThanOrEqual(200);
  });

  it("one short form unlocks every domain and every project", async () => {
    expect((await anon().post("/leads/catalogue", unlock("iot", "Neha Joshi", "9822001122"))).status, "CSRF applies").toBe(403);
    const c = await anon().csrf();
    const bad = await c.post("/leads/catalogue", { domain: "astrology", name: "N", mobile: "12", consent: false, elapsedMs: 4000 });
    expect(bad.status).toBe(400);
    for (const k of ["domain", "name", "mobile", "consent"]) expect(bad.json.fieldErrors).toHaveProperty(k);
    expect(await app.count("SELECT COUNT(*) FROM leads")).toBe(0);

    const ok = await c.post("/leads/catalogue", unlock("iot", "Neha Joshi", "9822001122"));
    expect(ok.status, ok.text).toBe(201);
    expect(ok.json.unlocked).toBe(true);
    const lead = withLead(c);
    expect(lead.cookie("tps_lead")).toBeTruthy();
    expect(await app.count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CATALOGUE' AND domain = 'iot' AND project_id IS NULL AND source_path = '/projects?track=iot'")).toBe(1);

    const page = (await lead.get("/catalogue/projects?pageSize=1000")).json;
    expect(page.locked).toBe(false);
    expect(page.items[0].title).toBeTruthy();
    expect(page.items[0].slug).toBeTruthy();
    const search = (await lead.get("/catalogue/projects?q=stock%20price%20prediction")).json;
    expect(search.items[0].slug).toBe("stock-price-prediction-lstm");
    expect((await lead.get("/projects?pageSize=5")).status).toBe(200);

    expect((await lead.get(`/catalogue/projects/${DETAILED}/details`)).status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM project_views")).toBe(0);
    expect((await (await anon().csrf()).post("/leads/activity", { share: true })).status).toBe(403);
    const optIn = await (await lead.clone().csrf()).post("/leads/activity", { share: true });
    expect(optIn.status, optIn.text).toBe(200);
    expect((await lead.get("/leads/me")).json.shareActivity).toBe(true);
    expect((await lead.get(`/catalogue/projects/${DETAILED}/details`)).status).toBe(200);
    expect((await lead.get(`/catalogue/projects/${OTHER}/details`)).status).toBe(200);
    expect((await lead.get(`/catalogue/projects/${OTHER}/details`)).status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM project_views")).toBe(2);
    expect(await app.count("SELECT view_count FROM project_views v JOIN projects p ON p.id = v.project_id WHERE p.slug = ?", [OTHER])).toBe(2);

    expect((await (await lead.clone().csrf()).post("/leads/catalogue", unlock("iot", "Neha Joshi", "9822001122"))).status).toBe(201);
    expect(await app.count("SELECT COUNT(*) FROM project_interests")).toBe(1);
    expect(await app.count("SELECT COUNT(*) FROM leads")).toBe(1);

    const admin = await login();
    const stats = (await admin.get("/admin/leads/stats")).json;
    expect(stats.catalogueUnlocks).toBe(1);
    expect(stats.leadsWhoViewed).toBe(1);
    expect(stats.topViewed.length).toBeGreaterThan(0);
    const list = (await admin.get("/admin/leads?kind=catalogue")).json;
    expect(list.total).toBe(1);
    const row = list.items[0];
    expect(row.kinds).toBe("CATALOGUE");
    expect(row.domains).toBe("iot");
    expect(row.viewed).toBe(2);
    expect((await admin.get(`/admin/leads/${row.id}`)).json.views.length).toBe(2);

    expect((await (await lead.clone().csrf()).post("/leads/forget", {})).status).toBe(200);
    expect((await lead.get("/catalogue/projects?pageSize=5")).json.locked).toBe(true);
    expect((await lead.get(`/catalogue/projects/${DETAILED}/details`)).status).toBe(403);
    expect(await app.count("SELECT COUNT(*) FROM leads")).toBe(1);
  });

  it("full details require a stored submission", async () => {
    expect((await anon().get(`/catalogue/projects/${DETAILED}/details`)).status).toBe(403);
    expect((await anon().setCookie("tps_lead", "forged-token-value-that-is-long-enough").get(`/catalogue/projects/${DETAILED}/details`)).status).toBe(403);
    expect((await anon().post("/leads/interest", interest(DETAILED, "Asha Patil", "9876543210"))).status).toBe(403);

    const c = await anon().csrf();
    const bad = await c.post("/leads/interest", { projectSlug: DETAILED, name: "1", mobile: "12345", consent: false });
    expect(bad.status).toBe(400);
    for (const k of ["name", "mobile", "course", "consent"]) expect(bad.json.fieldErrors).toHaveProperty(k);
    expect(await app.count("SELECT COUNT(*) FROM leads")).toBe(0);

    const ok = await c.post("/leads/interest", interest(DETAILED, "Asha Patil", "98765 43210"));
    expect(ok.status, ok.text).toBe(201);
    const token = c.cookie("tps_lead")!;
    expect(token).toBeTruthy();
    expect(ok.headers.getSetCookie().some((v) => v.startsWith("tps_lead=") && v.includes("HttpOnly"))).toBe(true);
    expect(await app.count("SELECT COUNT(*) FROM leads WHERE mobile = '+919876543210'")).toBe(1);
    expect(await app.count("SELECT COUNT(*) FROM project_interests i JOIN projects p ON p.id = i.project_id WHERE p.slug = ?", [DETAILED])).toBe(1);
    expect(await app.count("SELECT COUNT(*) FROM project_interests WHERE JSON_EXTRACT(submission_json, '$.consent.given') = true AND JSON_UNQUOTE(JSON_EXTRACT(submission_json, '$.consent.notice')) = 'contact-about-this-enquiry/v1'")).toBe(1);
    expect(await app.count("SELECT COUNT(*) FROM lead_sessions WHERE token_hash = ?", [token]), "only a hash of the token is stored").toBe(0);

    const lead = withLead(c);
    const details = await lead.get(`/catalogue/projects/${DETAILED}/details`);
    expect(details.status).toBe(200);
    expect(details.text).toContain('"features"');
    expect(details.text).toContain("Soil moisture monitoring");
    expect((await lead.get(`/catalogue/projects/${OTHER}/details`)).status).toBe(200);

    const me = (await lead.get("/leads/me")).json;
    expect(me.known).toBe(true);
    expect(me.prefill.name).toBe("Asha Patil");
    expect(me.enquired).toContain(DETAILED);
    expect(me.access).toBe("catalogue");

    expect((await (await lead.clone().csrf()).post("/leads/interest", interest(OTHER, "Asha Patil", "9876543210"))).status).toBe(201);
    expect(await app.count("SELECT COUNT(*) FROM leads")).toBe(1);
    expect(await app.count("SELECT COUNT(*) FROM project_interests")).toBe(2);

    const otherBrowser = await anon().csrf();
    expect((await otherBrowser.post("/leads/interest", interest(DETAILED, "Someone Else", "+91 98765 43210"))).status).toBe(201);
    expect((await app.one("SELECT full_name FROM leads")).full_name).toBe("Asha Patil");
    const otherMe = (await withLead(otherBrowser).get("/leads/me")).json;
    expect(otherMe.prefill.name).toBe("Someone Else");
    expect(otherMe.enquired).not.toContain(OTHER);
    expect((await lead.get("/leads/me")).json.enquired).toContain(OTHER);
    expect(await app.count("SELECT COUNT(*) FROM project_interests")).toBe(2);

    const bot = JSON.parse(interest(DETAILED, "Bot Name", "9876500001"));
    expect((await (await anon().csrf()).post("/leads/interest", { ...bot, website: "x" })).status).toBe(400);
    expect((await (await lead.clone().csrf()).post("/leads/forget", {})).status).toBe(200);
    expect((await lead.get(`/catalogue/projects/${DETAILED}/details`)).status).toBe(403);
  });

  it("the customisation wizard recommends real records and stores the request", async () => {
    const ask = { domain: "iot", technologies: ["Arduino", "GSM"], requirements: "health monitoring with SMS alerts" };
    const locked = await (await anon().csrf()).post("/catalogue/recommend", ask);
    expect(locked.status).toBe(200);
    expect(locked.json.locked).toBe(true);
    const blind = locked.json.items;
    expect(blind.length).toBeGreaterThanOrEqual(3);
    expect(blind[0].slug ?? null).toBeNull();
    expect(blind[0].title ?? null).toBeNull();
    expect(blind[0].reasons.length).toBeGreaterThan(0);

    const c = await anon().csrf();
    const sent = await c.post("/leads/custom", { name: "Ravi Kumar", mobile: "9123456780", course: "Diploma E&TC", consent: true, elapsedMs: 9000,
      answers: { domain: "iot", projectType: "modify", technologies: ["Arduino", "GSM"], requirements: "health monitoring with SMS alerts" } });
    expect(sent.status, sent.text).toBe(201);
    expect(await app.count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CUSTOM' AND domain = 'iot' AND requirements LIKE '%SMS%' AND JSON_EXTRACT(submission_json, '$.consent.given') = true")).toBe(1);

    const rec = await (await withLead(c).csrf()).post("/catalogue/recommend", ask);
    const first = rec.json.items[0];
    expect(await app.count("SELECT COUNT(*) FROM projects WHERE slug = ?", [first.slug])).toBe(1);
    expect((await withLead(c).get(`/catalogue/projects/${first.slug}/details`)).status).toBe(200);
  });

  it("admins can search, update and export leads; anonymous visitors cannot", async () => {
    expect((await (await anon().csrf()).post("/leads/interest", interest(DETAILED, "Asha Patil", "9876543210"))).status).toBe(201);
    expect((await anon().get("/admin/leads")).status).toBe(401);
    expect((await anon().get("/admin/leads/export.csv")).status).toBe(401);

    const admin = await login();
    const stats = (await admin.get("/admin/leads/stats")).json;
    expect(stats.totalLeads).toBe(1);
    expect(stats.iotEnquiries).toBe(1);
    expect((await admin.get("/admin/leads?page=2147483647&pageSize=100")).status).toBe(200);
    expect((await admin.get("/admin/catalogue/projects?page=2147483647&pageSize=100")).status).toBe(200);

    const list = (await admin.get("/admin/leads?q=98765")).json;
    expect(list.total).toBe(1);
    const detail = (await admin.get(`/admin/leads/${list.items[0].id}`)).json;
    const item = detail.interests[0];
    expect(item.submission).toBeTruthy();

    expect((await admin.patch(`/admin/leads/interests/${item.id}`, { status: "CONTACTED", note: "Called on WhatsApp", internalNotes: "Wants GSM add-on" })).status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM enquiry_status_history WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", [item.id])).toBe(2);
    expect((await admin.get("/admin/leads?status=NEW")).json.total).toBe(0);

    const csv = await admin.get("/admin/leads/export.csv?status=CONTACTED");
    expect(csv.status).toBe(200);
    expect(csv.text).toContain(String(item.referenceId));
    expect(await app.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'EXPORT' AND resource_type = 'LEAD'")).toBeGreaterThanOrEqual(1);
  });
});
