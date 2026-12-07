import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type App, Client, configured, login, startApp } from "./support";

/** Port of the Java AnalyticsIntegrationTest: the visitor beacon, the admin summary and session explorer, and the login rate limit. */
const run = configured() ? describe : describe.skip;

const MOBILE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
const hit = (type: string, visitorId: string, sessionId: string, path: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ type, visitorId, sessionId, path, ...extra });

run("analytics (MySQL)", () => {
  let app: App;
  beforeAll(async () => { app = await startApp(); });
  afterAll(async () => { await app?.close(); });
  beforeEach(async () => { await app.resetLimits(); await app.exec("DELETE FROM visitors"); });

  /** No CSRF token: the beacon is exempt, as in Java. */
  const post = async (ua: string | null, body: string, headers: Record<string, string> = {}) =>
    (await new Client().post("/analytics/events", body, { ...(ua ? { "user-agent": ua } : {}), ...headers })).status;

  it("records the visitor, session, page views, engagement and conversions", async () => {
    const v = randomUUID(), s = randomUUID();
    expect(await post(MOBILE, hit("page_view", v, s, "/projects?x=1", { referrer: "https://www.google.com/", utmSource: "instagram", utmMedium: "paid_social", utmCampaign: "admissions-2026" }), { "cf-ipcountry": "IN" })).toBe(202);
    expect(await post(MOBILE, hit("page_view", v, s, "/projects"))).toBe(202);
    expect(await post(MOBILE, hit("page_view", v, s, "/projects/smart-irrigation-system"))).toBe(202);
    expect(await post(MOBILE, hit("engagement", v, s, "/projects/smart-irrigation-system", { seconds: 42 }))).toBe(202);
    expect(await post(MOBILE, hit("event", v, s, "/projects/smart-irrigation-system", { name: "whatsapp_click", label: "project" }))).toBe(202);
    expect(await post(MOBILE, hit("event", v, s, "/finder", { name: "finder_complete" }))).toBe(202);

    expect(await app.count("SELECT COUNT(*) FROM visitors")).toBe(1);
    const session = await app.one("SELECT * FROM visitor_sessions");
    expect(session).toMatchObject({ landing_path: "/projects", exit_path: "/projects/smart-irrigation-system", source: "social", referrer_host: "google.com",
      utm_campaign: "admissions-2026", device_type: "mobile", browser: "Chrome", os: "Android", country: "IN" });
    expect(Number(session.page_views)).toBe(2);
    expect(Number(session.event_count)).toBe(2);
    expect(Number(session.engaged_seconds)).toBe(42);
    expect(await app.count("SELECT engaged_seconds FROM page_views WHERE path = '/projects/smart-irrigation-system'")).toBe(42);
    expect(await app.count("SELECT COUNT(*) FROM visitor_events WHERE is_conversion = TRUE AND event_name = 'whatsapp_click'")).toBe(1);

    expect(await app.count("SELECT COUNT(*) FROM visitors WHERE visitor_key = ?", [v])).toBe(0);
    expect(await app.count("SELECT COUNT(*) FROM visitor_sessions WHERE session_key = ?", [s])).toBe(0);
    expect(await app.count("SELECT CHAR_LENGTH(visitor_key) FROM visitors")).toBe(64);

    const s2 = randomUUID();
    expect(await post(DESKTOP, hit("page_view", v, s2, "/"))).toBe(202);
    expect(await app.count("SELECT COUNT(*) FROM visitors")).toBe(1);
    expect(await app.count("SELECT session_count FROM visitors")).toBe(2);
    expect(await app.count("SELECT is_returning FROM visitor_sessions WHERE landing_path = '/'")).toBe(1);
  });

  it("rejects invalid input and drops bots silently", async () => {
    const v = randomUUID(), s = randomUUID();
    expect(await post(MOBILE, hit("page_view", v, s, "//evil.example"))).toBe(400);
    expect(await post(MOBILE, hit("page_view", v, s, "https://evil.example/"))).toBe(400);
    expect(await post(MOBILE, hit("event", v, s, "/", { name: "drop_tables" }))).toBe(400);
    expect(await post(MOBILE, hit("engagement", v, s, "/", { seconds: 99999 }))).toBe(400);
    expect(await post(MOBILE, hit("signup", v, s, "/"))).toBe(400);
    expect(await post(MOBILE, hit("page_view", "short", s, "/"))).toBe(400);
    expect(await post(MOBILE, "not json")).toBe(400);
    expect(await post("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", hit("page_view", v, s, "/"))).toBe(202);
    expect(await post(null, hit("page_view", v, s, "/"))).toBe(202);
    expect(await post(MOBILE, hit("page_view", v, s, "/admin/analytics"))).toBe(202);
    expect(await app.count("SELECT COUNT(*) FROM visitors")).toBe(0);
  });

  it("the summary is admin-only and aggregates real rows", async () => {
    for (let i = 0; i < 3; i++) {
      const v = randomUUID(), s = randomUUID();
      await post(i === 0 ? DESKTOP : MOBILE, hit("page_view", v, s, "/", i === 2 ? { referrer: "https://www.google.com/" } : {}));
      await post(MOBILE, hit("page_view", v, s, "/projects"));
      if (i === 0) await post(DESKTOP, hit("event", v, s, "/projects", { name: "enquiry_submit" }));
    }
    expect((await new Client().get("/admin/analytics/summary")).status).toBe(401);
    const admin = await login();
    const res = await admin.get("/admin/analytics/summary?days=30");
    expect(res.status, res.text).toBe(200);
    expect(res.json.totals).toMatchObject({ visitors: 3, newVisitors: 3, sessions: 3, pageViews: 6, pagesPerSession: 2, conversions: 1, conversionRate: 33.3, bounceRate: 0 });
    expect(res.json.periods.today).toBe(3);
    expect(res.json.series.length).toBe(31);
    expect(res.json.series.at(-1).visitors).toBe(3);
    for (const label of ['"label":"search"', '"label":"mobile"', '"label":"enquiry_submit"']) expect(res.text).toContain(label);
    expect(res.text).not.toContain("visitor_key");
    expect((await admin.get("/admin/analytics/summary?days=3")).status).toBe(400);

    const live = await admin.get("/admin/analytics/live");
    expect(live.status).toBe(200);
    expect(live.text).toContain('"activeSessions":3');
  });

  it("sign-in is rate limited per client", async () => {
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await new Client().post("/auth/login", { username: "x", password: "y" })).status;
    expect(last).toBe(429);
    await app.resetLimits();
    expect(await login()).toBeTruthy();
  });

  it("the session explorer filters and shows a timeline without identities", async () => {
    const v1 = randomUUID(), s1 = randomUUID(), v2 = randomUUID(), s2 = randomUUID();
    await post(MOBILE, hit("page_view", v1, s1, "/", { referrer: "https://www.google.com/" }), { "cf-ipcountry": "IN" });
    await post(MOBILE, hit("page_view", v1, s1, "/projects"));
    await post(MOBILE, hit("event", v1, s1, "/projects", { name: "enquiry_submit" }));
    await post(DESKTOP, hit("page_view", v2, s2, "/learn"), { "cf-ipcountry": "US" });
    expect((await new Client().get("/admin/analytics/sessions")).status).toBe(401);
    const admin = await login();
    expect((await admin.get("/admin/analytics/sessions")).json.total).toBe(2);
    const mobile = await admin.get("/admin/analytics/sessions?device=mobile&converted=true");
    expect(mobile.json.total, mobile.text).toBe(1);
    const row = mobile.json.items[0];
    expect(row.source).toBe("search");
    expect(row.country).toBe("IN");
    expect(row.conversions).toBe(1);
    expect(String(row.visitor).length).toBe(8);
    expect((await admin.get("/admin/analytics/sessions?country=us")).json.total).toBe(1);
    expect((await admin.get("/admin/analytics/sessions?device=fridge")).status).toBe(400);
    expect((await admin.get("/admin/analytics/sessions?from=2026-12-31&to=2026-01-01")).status).toBe(400);

    const timeline = await admin.get(`/admin/analytics/sessions/${row.id}`);
    expect(timeline.status, timeline.text).toBe(200);
    expect(timeline.json.steps.length).toBe(3);
    expect(timeline.json.steps[0].path).toBe("/");
    expect(timeline.text).toContain("enquiry_submit");
    expect(timeline.text).not.toContain(v1);
    expect((await admin.get("/admin/analytics/sessions/999999999")).status).toBe(404);
  });
});
