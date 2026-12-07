import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type App, Client, configured, form, login, startApp } from "./support";

/**
 * Port of the Java AdminControlCenterIntegrationTest: website content, notifications, notes, request management, the
 * dashboard, the media library and lead correction/erasure, against real MySQL.
 */
const run = configured() ? describe : describe.skip;

const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function png(w: number, h: number): Promise<Uint8Array> {
  const circle = Buffer.from(`<svg width="${w}" height="${h}"><ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 4}" ry="${h / 4}" fill="orange"/></svg>`);
  return new Uint8Array(await sharp({ create: { width: w, height: h, channels: 3, background: { r: 40, g: 120, b: 200 } } })
    .composite([{ input: circle }]).png().toBuffer());
}

run("admin control center (MySQL)", () => {
  let app: App;
  let admin: Client;
  beforeAll(async () => { app = await startApp(); });
  afterAll(async () => { await app?.close(); });
  beforeEach(async () => {
    await app.resetLimits();
    for (const t of ["admin_notes", "admin_notifications", "media_assets", "custom_requests", "cms_records"]) await app.exec(`DELETE FROM ${t}`);
    admin = await login();
  });
  const anon = () => new Client();
  const upload = async (as: Client | null, file: { name: string; type: string; bytes: Uint8Array } | null, query = "") =>
    (as ?? (await anon().csrf())).post(`/admin/media${query}`, form(null, file ? [{ field: "file", ...file }] : []));

  it("website content is validated, published and protected", async () => {
    expect((await anon().get("/admin/announcements")).status).toBe(401);
    const bad = await admin.post("/admin/announcements", { text: "Admissions open", linkUrl: "javascript:alert(1)" });
    expect(bad.status).toBe(400);
    expect(bad.text).toContain("Button link");
    expect((await admin.post("/admin/announcements", { text: "" })).status).toBe(400);

    const a = await admin.post("/admin/announcements", { text: "  Final-year projects:   book a slot ", linkLabel: "Book", linkUrl: "/custom-project", tone: "offer", startsOn: day(), evil: "<script>" });
    expect(a.status, a.text).toBe(201);
    const id = a.json.id;
    expect(a.json.title).toBe("Final-year projects: book a slot");
    expect(a.json.content).not.toHaveProperty("evil");
    expect((await anon().get("/content/site")).json.announcements, "drafts are not public").toEqual([]);

    expect((await admin.patch(`/admin/announcements/${id}/publish`, { published: true })).status).toBe(200);
    const expired = await admin.post("/admin/announcements", { text: "Old offer", endsOn: "2020-01-01" });
    await admin.patch(`/admin/announcements/${expired.json.id}/publish`, { published: true });
    const live = (await anon().get("/content/site")).json.announcements;
    expect(live.length, "ended announcements are hidden").toBe(1);
    expect(live[0].linkUrl).toBe("/custom-project");

    const edit = await admin.put(`/admin/announcements/${id}`, { text: "Updated text", tone: "info" });
    expect(edit.status, edit.text).toBe(200);
    expect((await anon().get("/content/site")).json.announcements[0].text).toBe("Updated text");
    expect((await admin.delete(`/admin/announcements/${id}`)).status).toBe(200);
    expect((await anon().get("/content/site")).json.announcements).toEqual([]);
    expect((await app.one("SELECT status FROM cms_records WHERE id = ?", [id])).status).toBe("ARCHIVED");

    expect((await admin.post("/admin/settings", { phone: "12" })).status).toBe(400);
    const s = await admin.post("/admin/settings", { companyName: "The Project Solution", whatsapp: "+91 98765 43210", email: "hello@example.com", instagram: "https://instagram.com/tps", heroTitle: "Build your project" });
    expect(s.status, s.text).toBe(201);
    const sid = s.json.id;
    expect((await admin.post("/admin/settings", { companyName: "Second" })).status).toBe(409);
    expect((await admin.put(`/admin/settings/${sid}`, { companyName: "Changed" })).status, "confirmation required").toBe(400);
    expect((await admin.patch(`/admin/settings/${sid}/publish`, { published: true })).status).toBe(200);
    expect((await admin.patch(`/admin/settings/${sid}/publish`, { published: false })).status).toBe(400);
    expect([404, 405]).toContain((await admin.delete(`/admin/settings/${sid}`)).status);
    expect((await app.one("SELECT status FROM cms_records WHERE id = ?", [sid])).status).toBe("PUBLISHED");
    expect((await admin.put(`/admin/settings/${sid}`, { companyName: "The Project Solution", whatsapp: "+91 98765 43210", heroTitle: "Start here", confirm: true })).status).toBe(200);
    const settings = (await anon().get("/content/site")).json.settings;
    expect(settings.heroTitle).toBe("Start here");
    expect(settings.instagram ?? null).toBeNull();
    expect((await anon().get("/content/site-settings")).json.heroTitle).toBe("Start here");
  });

  it("requests create notifications, notes, history and exports", async () => {
    const p = JSON.stringify({ projectName: "=Smart parking", idea: "Smart parking system that shows free slots using IR sensors", domain: "iot", category: "Final-year project",
      startingPoint: "scratch", services: ["Source code", "Free iPhone"], name: "Asha Patil", mobile: "98765 43210", websiteUrl: "https://asha.example.com", consent: true, elapsedMs: 9000 });
    const r = await (await anon().csrf()).post("/requests/custom", form(p));
    expect(r.status, r.text).toBe(201);
    const stored = await app.one("SELECT id, project_name, domain, status FROM custom_requests WHERE reference_id = ?", [r.json.referenceId]);
    const id = stored.id;
    expect(stored.project_name).toBe("=Smart parking");
    expect(stored.domain).toBe("iot");
    expect(stored.status).toBe("NEW");

    const feed = (await admin.get("/admin/notifications/feed")).json;
    expect(feed.unread).toBe(1);
    expect(feed.items[0].kind).toBe("REQUEST");
    expect(JSON.stringify(feed.items[0])).not.toContain("98765");

    expect((await admin.post("/admin/notes", { subjectType: "CUSTOM_REQUEST", subjectId: id, body: "  " })).status).toBe(400);
    expect((await admin.post("/admin/notes", { subjectType: "CUSTOM_REQUEST", subjectId: id + 999, body: "x" })).status).toBe(404);
    expect((await admin.post("/admin/notes", { subjectType: "CUSTOM_REQUEST", subjectId: id, body: "Called; wants Android app" })).status).toBe(201);

    expect((await admin.patch(`/admin/custom-requests/${id}/status`, { status: "IN_REVIEW" })).status).toBe(400);
    expect((await admin.patch(`/admin/custom-requests/${id}/status`, { status: "CLARIFICATION", note: "Asked for sensor list" })).status).toBe(200);
    expect((await admin.patch(`/admin/custom-requests/${id}`, { followUpOn: day(-1) })).status).toBe(200);

    const detail = (await admin.get(`/admin/custom-requests/${id}`)).json;
    expect(detail.notes.length).toBe(1);
    expect(detail.history.length).toBe(2);
    const page = (await admin.get("/admin/custom-requests?status=CLARIFICATION&domain=iot&q=parking")).json;
    expect(page.total).toBe(1);
    expect(page.followUpsDue).toBe(1);
    expect((await admin.get("/admin/custom-requests?status=COMPLETED")).json.total).toBe(0);

    const csv = await admin.get("/admin/custom-requests/export.csv");
    expect(csv.status).toBe(200);
    expect(csv.text).toContain(r.json.referenceId);
    expect(csv.text, "spreadsheet formulas are neutralised").toContain('"\'=Smart parking"');
    expect((await anon().get("/admin/custom-requests/export.csv")).status).toBe(401);

    const cards = (await admin.get("/admin/dashboard")).json.cards;
    expect(cards.totalRequests).toBe(1);
    expect(cards.pendingRequests).toBe(1);
    expect(cards.followUpsDue).toBe(1);
    expect(cards.unreadNotifications).toBe(2);
    expect((await admin.post("/admin/notifications/read-all", {})).status).toBe(200);
    expect((await admin.get("/admin/notifications/feed")).json.unread).toBe(0);
  });

  it("the media library optimises, de-duplicates and guards images in use", async () => {
    const big = await png(3200, 1800);
    expect((await upload(null, { name: "a.png", type: "image/png", bytes: big })).status).toBe(401);
    const up = await upload(admin, { name: "banner.png", type: "image/png", bytes: big }, "?folder=Banners&alt=Lab%20banner");
    expect(up.status, up.text).toBe(201);
    const id = up.json.id;
    expect(up.json.width, "large images are resized").toBeLessThanOrEqual(2000);
    const url = String(up.json.url);
    expect(url).toMatch(/^\/backend\/media\/[0-9a-f-]{36}\.(png|jpg)$/);

    const pub = await anon().get(`/media/${url.slice(url.lastIndexOf("/") + 1)}`);
    expect(pub.status).toBe(200);
    expect(pub.headers.get("x-content-type-options")).toBe("nosniff");
    expect([400, 404]).toContain((await anon().get("/media/..%2F..%2Fapplication.yml")).status);

    const dup = await upload(admin, { name: "copy.png", type: "image/png", bytes: big });
    expect([200, 201]).toContain(dup.status);
    expect(dup.json.duplicate).toBe(true);
    expect(await app.count("SELECT COUNT(*) FROM media_assets")).toBe(1);
    expect((await upload(admin, { name: "evil.png", type: "image/png", bytes: Uint8Array.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]) })).status).toBe(400);

    const promo = await admin.post("/admin/promotions", { title: "Lab offer", image: url });
    expect(promo.status, promo.text).toBe(201);
    const refused = await admin.delete(`/admin/media/${id}`);
    expect(refused.status).toBe(409);
    expect(refused.text).toContain("usedIn");
    expect((await admin.delete(`/admin/media/${id}?force=true`)).status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM media_assets")).toBe(0);
  });

  it("lead details can be corrected and erased completely", async () => {
    await app.exec("DELETE FROM leads");
    await app.exec("INSERT INTO leads (full_name, mobile, email, course, consent_at) VALUES ('Neha Joshi', '+919822001122', 'old@example.com', 'BE', CURRENT_TIMESTAMP(6))");
    const lead = (await app.one("SELECT id FROM leads WHERE mobile = '+919822001122'")).id;
    await app.exec("INSERT INTO project_interests (reference_id, lead_id, kind, project_title, domain, submission_json, follow_up_on) VALUES ('TPS-LEAD000001', ?, 'CATALOGUE', 'IoT catalogue', 'iot', '{}', '2026-01-02')", [lead]);
    const interest = (await app.one("SELECT id FROM project_interests WHERE reference_id = 'TPS-LEAD000001'")).id;
    expect((await admin.post("/admin/notes", { subjectType: "PROJECT_INTEREST", subjectId: interest, body: "Called" })).status).toBe(201);

    const row = (await admin.get("/admin/leads?q=TPS-LEAD000001")).json.items[0];
    expect(row.nextFollowUp).toBe("2026-01-02");

    expect((await admin.patch(`/admin/leads/${lead}`, { name: "Neha Joshi", email: "not-an-email" })).status).toBe(400);
    expect((await app.one("SELECT email FROM leads WHERE id = ?", [lead])).email).toBe("old@example.com");
    expect((await admin.patch(`/admin/leads/${lead}`, { name: "Neha R Joshi", email: "", college: "COEP" })).status).toBe(200);
    const fixed = await app.one("SELECT full_name, email, college FROM leads WHERE id = ?", [lead]);
    expect(fixed).toEqual({ full_name: "Neha R Joshi", email: null, college: "COEP" });

    expect((await admin.delete(`/admin/leads/${lead}`)).status).toBe(200);
    expect(await app.count("SELECT COUNT(*) FROM leads WHERE id = ?", [lead])).toBe(0);
    expect(await app.count("SELECT COUNT(*) FROM project_interests WHERE lead_id = ?", [lead])).toBe(0);
    expect(await app.count("SELECT COUNT(*) FROM admin_notes WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", [interest])).toBe(0);
    expect(await app.count("SELECT COUNT(*) FROM enquiry_status_history WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", [interest])).toBe(0);
    expect((await admin.delete(`/admin/leads/${lead}`)).status).toBe(404);
  });

  it("analytics: today's range and the funnel", async () => {
    const r = await admin.get("/admin/analytics/summary?days=1");
    expect(r.status, r.text).toBe(200);
    expect(r.json.funnel).toBeTruthy();
    expect(r.json.categories).toBeTruthy();
  });
});
