import { describe, expect, it } from "vitest";
import { Router } from "../../src/http/router";
import { buildRouter } from "../../src/routes";

/**
 * Every endpoint the Spring Boot controllers mapped (extracted from backend/src/main/java with their class-level
 * prefixes), and the Node.js route that must answer it. A Java endpoint served only by the CMS catch-all in Java is
 * listed with catchAll: true.
 */
const JAVA_ENDPOINTS: [string, string, { catchAll?: boolean }?][] = [
  ["GET", "/actuator/health"],
  // auth & accounts
  ["GET", "/auth/options"], ["GET", "/auth/csrf"], ["POST", "/auth/login"], ["GET", "/auth/me"], ["POST", "/auth/logout"],
  ["GET", "/auth/google/start"], ["GET", "/auth/google/callback"],
  ["GET", "/admin/accounts"], ["POST", "/admin/accounts"], ["PATCH", "/admin/accounts/{id}"], ["DELETE", "/admin/accounts/{id}"],
  ["POST", "/admin/account/password"],
  // public catalogue, projects, taxonomy, content
  ["GET", "/projects"], ["GET", "/projects/{slug}"], ["GET", "/projects/{slug}/related"],
  ["GET", "/domains"], ["GET", "/branches"], ["GET", "/degrees"], ["GET", "/project-types"], ["GET", "/technologies"],
  ["GET", "/catalogue/projects"], ["GET", "/catalogue/projects/{slug}"], ["GET", "/catalogue/projects/{slug}/details"],
  ["GET", "/catalogue/sitemap"], ["GET", "/catalogue/domains"], ["GET", "/catalogue/themes"], ["GET", "/catalogue/project-types"],
  ["POST", "/catalogue/recommend"],
  ["GET", "/faqs"], ["GET", "/testimonials"], ["GET", "/articles"], ["GET", "/articles/{slug}"],
  ["GET", "/content/pages/{slug}"], ["GET", "/content/site-settings"], ["GET", "/content/site"],
  ["GET", "/media/{key}"],
  // public writes
  ["POST", "/enquiries"], ["POST", "/requests/custom"], ["POST", "/github/inspect"], ["POST", "/analytics/events"],
  ["POST", "/leads/interest"], ["POST", "/leads/catalogue"], ["POST", "/leads/custom"], ["GET", "/leads/me"], ["POST", "/leads/forget"],
  ["POST", "/leads/activity"],
  // admin
  ["GET", "/admin/overview"], ["GET", "/admin/dashboard"], ["GET", "/admin/audit-logs"], ["GET", "/admin/security/overview"],
  ["GET", "/admin/developer/status"],
  ["GET", "/admin/projects"], ["POST", "/admin/projects"], ["GET", "/admin/projects/{id}"], ["PUT", "/admin/projects/{id}"],
  ["PATCH", "/admin/projects/{id}/publish"], ["PATCH", "/admin/projects/{id}/status"],
  ["GET", "/admin/domains"], ["POST", "/admin/domains"], ["GET", "/admin/branches"], ["POST", "/admin/branches"],
  ["GET", "/admin/technologies"], ["POST", "/admin/technologies"],
  ["GET", "/admin/enquiries"], ["PATCH", "/admin/enquiries/{id}/status"],
  ["GET", "/admin/custom-requests"], ["GET", "/admin/custom-requests/export.csv"], ["GET", "/admin/custom-requests/{id}"],
  ["PATCH", "/admin/custom-requests/{id}"], ["PATCH", "/admin/custom-requests/{id}/status"], ["GET", "/admin/custom-requests/{id}/files/{fileId}"],
  ["GET", "/admin/leads"], ["GET", "/admin/leads/stats"], ["GET", "/admin/leads/export.csv"], ["GET", "/admin/leads/{id}"],
  ["PATCH", "/admin/leads/{id}"], ["DELETE", "/admin/leads/{id}"], ["PATCH", "/admin/leads/interests/{id}"],
  ["GET", "/admin/notes"], ["POST", "/admin/notes"],
  ["GET", "/admin/notifications/feed"], ["POST", "/admin/notifications/{id}/read"], ["POST", "/admin/notifications/read-all"],
  ["GET", "/admin/database/tables"], ["GET", "/admin/database/tables/{table}/records"], ["GET", "/admin/database/tables/{table}/export.csv"],
  ["GET", "/admin/analytics/summary"], ["GET", "/admin/analytics/live"], ["GET", "/admin/analytics/sessions"], ["GET", "/admin/analytics/sessions/{id}"],
  ["GET", "/admin/catalogue/summary"], ["POST", "/admin/catalogue/import"], ["GET", "/admin/catalogue/batches"], ["GET", "/admin/catalogue/duplicates"],
  ["PATCH", "/admin/catalogue/duplicates/{id}"], ["GET", "/admin/catalogue/projects"], ["PATCH", "/admin/catalogue/projects/{id}/content-status"],
  ["GET", "/admin/media"], ["POST", "/admin/media"], ["PUT", "/admin/media/{id}"], ["POST", "/admin/media/{id}/replace"],
  ["GET", "/admin/media/{id}/usage"], ["DELETE", "/admin/media/{id}"],
  // CMS
  ["GET", "/admin/faqs", { catchAll: true }], ["POST", "/admin/faqs", { catchAll: true }], ["GET", "/admin/settings", { catchAll: true }],
  ["PUT", "/admin/faqs/{id}"], ["PUT", "/admin/settings/{id}"], ["DELETE", "/admin/faqs/{id}"], ["DELETE", "/admin/promotions/{id}"],
  ["PATCH", "/admin/faqs/{id}/publish"], ["PATCH", "/admin/testimonials/{id}/publish"], ["PATCH", "/admin/articles/{id}/publish"],
  ["PATCH", "/admin/pages/{id}/publish"], ["PATCH", "/admin/settings/{id}/publish"], ["PATCH", "/admin/announcements/{id}/publish"],
  ["PATCH", "/admin/promotions/{id}/publish"], ["PATCH", "/admin/topic-imports/{id}/publish"], ["PATCH", "/admin/topic-imports/{id}/status"],
];

const sample = (p: string) => p.replace("{slug}", "smart-parking").replace("{key}", "0b8c5f1e-1d2a-4c3b-9e8f-7a6b5c4d3e2f.png")
  .replace("{table}", "projects").replace("{fileId}", "7").replace(/\{id\}/g, "42");

describe("route table", () => {
  const router = buildRouter();

  it.each(JAVA_ENDPOINTS)("%s %s is served", (method, path, opts) => {
    const found = router.resolve(method, sample(path));
    expect(found, `${method} ${path}`).not.toBeNull();
    expect(found).not.toBe("method");
    const pattern = (found as { pattern: string }).pattern;
    if (opts?.catchAll) expect(pattern).toBe("/admin/*resource");
    else expect(pattern, `${method} ${path} must not fall through to the CMS catch-all`).not.toBe("/admin/*resource");
  });

  it("has no two routes with the same method and pattern", () => {
    const list = router.list();
    expect(new Set(list).size).toBe(list.length);
  });

  it("answers 405 (not 404) for a known path with another method, and 404 for unknown paths", () => {
    expect(router.resolve("DELETE", "/auth/login")).toBe("method");
    expect(router.resolve("GET", "/no/such/thing")).toBeNull();
  });

  it("prefers specific routes over variables and catch-alls", () => {
    const r = new Router();
    const h = () => null;
    r.get("/admin/*resource", h).get("/admin/leads/:id", h).get("/admin/leads/stats", h);
    expect((r.resolve("GET", "/admin/leads/stats") as { pattern: string }).pattern).toBe("/admin/leads/stats");
    expect((r.resolve("GET", "/admin/leads/9") as { pattern: string }).pattern).toBe("/admin/leads/:id");
    expect((r.resolve("GET", "/admin/other/x") as { pattern: string }).pattern).toBe("/admin/*resource");
  });

  it("restricts typed variables and decodes segments", () => {
    const r = new Router();
    r.put("/admin/:kind(faqs|settings)/:id", () => null);
    expect(r.resolve("PUT", "/admin/faqs/1")).not.toBeNull();
    expect(r.resolve("PUT", "/admin/projects/1")).toBeNull();
    r.get("/projects/:slug", () => null);
    expect((r.resolve("GET", "/projects/a%20b") as { params: Record<string, string> }).params.slug).toBe("a b");
    expect(r.resolve("GET", "/projects/%E0%A4")).toBeNull(); // malformed escape → 404, not a crash
  });
});
