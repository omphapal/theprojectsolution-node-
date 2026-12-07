import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearGithubCache } from "../../src/services/github";
import { runImport } from "../../src/services/catalogue/importer";
import { invalidateCatalogue } from "../../src/services/catalogue/store";
import { type App, Client, configured, EXE, form, login, PDF, PNG, startApp, WEBP } from "./support";

/**
 * Port of the Java CustomizeIntegrationTest: catalogue project types, GitHub repository inspection (against a local
 * stand-in for the GitHub API, so every outcome is reproducible offline) and Customize My Project submissions with
 * real files, against real MySQL.
 */
const run = configured() ? describe : describe.skip;

const hits: string[] = [];
function fakeGithub(): Server {
  return createServer((req, res) => {
    const path = req.url ?? "/";
    hits.push(path);
    let status = 200, body = "{}";
    switch (path) {
      case "/repos/asha/parking": body = JSON.stringify({ name: "parking", full_name: "asha/parking", private: false, description: "Smart <b>parking</b> slots", default_branch: "main", stargazers_count: 3, archived: false, size: 120, pushed_at: "2026-11-01T00:00:00Z", license: null, topics: ["iot"] }); break;
      case "/repos/asha/parking/languages": body = JSON.stringify({ JavaScript: 9000, "C++": 3000 }); break;
      case "/repos/asha/parking/git/trees/main?recursive=1": body = JSON.stringify({ truncated: false, tree: [{ path: "package.json", type: "blob" }, { path: ".env", type: "blob" }, { path: "firmware", type: "tree" }, { path: "firmware/main.ino", type: "blob" }, { path: "README.md", type: "blob" }] }); break;
      case "/repos/asha/parking/readme": body = "# Parking\n## Features\n- Live slot status\n- SMS alert when full\n"; break;
      case "/repos/asha/parking/contents/package.json?ref=main": body = JSON.stringify({ dependencies: { react: "19", express: "5" } }); break;
      case "/repos/secret/repo": body = JSON.stringify({ name: "repo", private: true, default_branch: "main" }); break;
      case "/repos/limit/hit":
        status = 403; body = JSON.stringify({ message: "API rate limit exceeded" });
        res.setHeader("x-ratelimit-remaining", "0"); res.setHeader("x-ratelimit-reset", String(Math.floor(Date.now() / 1000) + 600)); break;
      case "/repos/slow/repo": setTimeout(() => { res.writeHead(200); res.end("{}"); }, 2500); return;
      case "/repos/old/name": res.writeHead(301, { Location: "http://evil.example/steal" }); res.end(); return;
      default: status = 404; body = JSON.stringify({ message: "Not Found" });
    }
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body);
  });
}

const payload = (extra: Record<string, unknown> = {}) => JSON.stringify({
  projectName: "Smart parking", idea: "Smart parking system that shows free slots using IR sensors and sends SMS alerts", domain: "iot", technologies: ["ESP32", "GSM"],
  requirements: "Add a mobile app. Add admin login.", name: "Asha Patil", mobile: "98765 43210", consent: true, elapsedMs: 9000, ...extra,
});

run("customize, GitHub inspection and uploads (MySQL)", () => {
  let app: App;
  let github: Server;
  beforeAll(async () => {
    github = fakeGithub();
    await new Promise<void>((r) => github.listen(0, "127.0.0.1", r));
    const port = (github.address() as AddressInfo).port;
    app = await startApp({ GITHUB_API_BASE: `http://127.0.0.1:${port}`, GITHUB_TIMEOUT_MS: "1000", UPLOAD_MAX_FILES: "4" });
    expect((await runImport(false)).verified()).toBe(true);
    invalidateCatalogue();
  });
  afterAll(async () => { await app?.close(); github?.closeAllConnections(); await new Promise((r) => github?.close(r)); });
  beforeEach(async () => {
    await app.resetLimits(); clearGithubCache(); hits.length = 0;
    await app.exec("DELETE FROM custom_requests");
  });

  const anon = () => new Client();
  const postJson = async (path: string, body: unknown) => (await anon().csrf()).post(path, body);
  const submit = async (p: string, files: Parameters<typeof form>[1] = [], withCsrf = true) => (withCsrf ? await anon().csrf() : anon()).post("/requests/custom", form(p, files));
  const stored = () => readdirSync(app.storage).length;

  it("project types are the ones the catalogue has", async () => {
    const r = await anon().get("/catalogue/project-types?domain=robotics");
    expect(r.status).toBe(200);
    const keys = r.json.items.map((i: any) => i.key);
    expect(keys).toEqual(expect.arrayContaining(["line-following", "robotic-arm", "remote-controlled", "fire-fighting"]));
    expect(keys).not.toContain("obstacle-avoiding");
    expect(r.json.items.every((i: any) => i.count > 0)).toBe(true);
    expect(r.text).not.toMatch(/"title"|follows a line/);
    expect((await anon().get("/catalogue/project-types?domain=iot")).json.items.some((i: any) => String(i.key).startsWith("theme:"))).toBe(true);
    expect((await anon().get("/catalogue/project-types?domain=astrology")).json.items).toEqual([]);
    expect((await anon().get("/catalogue/project-types?domain=other")).json.items).toEqual([]);

    const rec = await postJson("/catalogue/recommend", { domain: "robotics", projectType: "line-following", technologies: [], requirements: "" });
    const first = rec.json.items[0];
    expect(first.reasons).toContain("Fits the project type you chose: Line Following Robot");
    expect(first.title ?? null).toBeNull();
  });

  it("a public repository is read and analysed from what was fetched", async () => {
    const r = await postJson("/github/inspect", { url: "https://github.com/asha/parking" });
    expect(r.status, r.text).toBe(200);
    expect(r.json.status).toBe("PUBLIC_RETRIEVED");
    expect(r.json.repository.description).toBe("Smart parking slots");
    expect(r.json.technologies).toEqual(expect.arrayContaining(["JavaScript", "React", "Express", "Arduino sketch"]));
    expect(r.json.features).toEqual(["Live slot status", "SMS alert when full"]);
    expect(r.text).toContain("Committed: .env.");
    expect(r.json.inspected).toEqual(["Repository details", "Language breakdown", "File and folder list", "README", "package.json"]);
    const n = hits.length;
    await postJson("/github/inspect", { url: "github.com/Asha/Parking" });
    expect(hits.length, "served from the cache").toBe(n);
  });

  it("unreachable repositories say why and never pretend", async () => {
    const missing = (await postJson("/github/inspect", { url: "https://github.com/ghost/missing" })).json;
    expect(missing.status).toBe("NOT_FOUND_OR_PRIVATE");
    expect(missing.inspected).toEqual([]);
    expect(missing.technologies ?? null).toBeNull();
    expect((await postJson("/github/inspect", { url: "https://github.com/secret/repo" })).json.status).toBe("PRIVATE_REQUIRES_AUTHORIZATION");
    expect(hits.some((h) => h.startsWith("/repos/secret/repo/"))).toBe(false);
    const limited = (await postJson("/github/inspect", { url: "https://github.com/limit/hit" })).json;
    expect(limited.status).toBe("RATE_LIMITED");
    expect(String(limited.message)).toContain("minutes");
    const t0 = Date.now();
    expect((await postJson("/github/inspect", { url: "https://github.com/slow/repo" })).json.status).toBe("UNAVAILABLE");
    expect(Date.now() - t0, "cut off by the timeout").toBeLessThan(2400);
    expect((await postJson("/github/inspect", { url: "https://github.com/old/name" })).json.status).toBe("NOT_FOUND_OR_PRIVATE");
  });

  it("invalid and forged addresses are refused without any request", async () => {
    for (const url of ["https://github.com@127.0.0.1/a/b", "http://169.254.169.254/latest/meta-data", "https://evil.example/a/b", "github.com/onlyowner", "file:///etc/passwd"]) {
      const r = await postJson("/github/inspect", { url });
      expect(r.status, url).toBe(400);
      expect(r.json.inspection.status).toBe("INVALID_URL");
    }
    expect(hits).toEqual([]);
    expect((await anon().post("/github/inspect", { url: "https://github.com/asha/parking" })).status, "CSRF applies").toBe(403);
  });

  it("one form stores the request, files, repository and summary", async () => {
    const before = stored();
    const key = randomUUID();
    const r = await submit(payload({ githubUrl: "https://github.com/asha/parking/tree/main", submissionKey: key, advanced: { deadline: "1–3 months", deliverables: ["Source code", "Circuit diagram", "Free iPhone"] } }),
      [{ name: "circuit photo.png", type: "image/png", bytes: PNG }, { name: "ui.webp", type: "image/webp", bytes: WEBP }, { name: "synopsis.pdf", type: "application/pdf", bytes: PDF }]);
    expect(r.status, r.text).toBe(201);
    const ref = r.json.referenceId;
    expect(ref).toMatch(/^TPS-[0-9A-F]{10}$/);
    expect(r.json.files.length).toBe(3);
    expect(r.json.repository).toEqual({ status: "PUBLIC_RETRIEVED", message: "Public repository details retrieved." });
    expect(Object.keys(r.json.summary).length).toBe(9);
    expect(String(r.json.summary.existingFunctionality)).toContain("README lists: Live slot status");

    const row = await app.one("SELECT id, email, mobile, github_url, submission_key, JSON_EXTRACT(payload_json, '$.advanced.deliverables') d FROM custom_requests WHERE reference_id = ?", [ref]);
    expect(row.email).toBeNull();
    expect(row.mobile).toBe("+919876543210");
    expect(row.github_url).toBe("https://github.com/asha/parking");
    expect(row.submission_key).toBe(key);
    expect(JSON.stringify(row.d)).not.toContain("iPhone");
    const id = row.id;
    expect(await app.count("SELECT COUNT(*) FROM custom_request_files WHERE custom_request_id = ?", [id])).toBe(3);
    expect(await app.count("SELECT COUNT(*) FROM custom_request_files WHERE custom_request_id = ? AND kind = 'IMAGE'", [id])).toBe(2);
    expect(stored()).toBe(before + 3);
    for (const k of await app.rows("SELECT storage_key FROM custom_request_files WHERE custom_request_id = ?", [id]))
      expect(k.storage_key).toMatch(/^[0-9a-f-]{36}\.(png|webp|pdf)$/);
    expect(await app.count("SELECT COUNT(*) FROM enquiry_status_history WHERE subject_type = 'CUSTOM_REQUEST' AND subject_id = ?", [id])).toBe(1);

    const again = await submit(payload({ submissionKey: key }), [{ name: "x.png", type: "image/png", bytes: PNG }]);
    expect(again.status, again.text).toBe(200);
    expect(again.json.referenceId).toBe(ref);
    expect(again.json.duplicate).toBe(true);
    expect(await app.count("SELECT COUNT(*) FROM custom_requests")).toBe(1);
    expect(stored()).toBe(before + 3);

    const fileId = (await app.one("SELECT id FROM custom_request_files WHERE custom_request_id = ? AND media_type = 'application/pdf'", [id])).id;
    const download = `/admin/custom-requests/${id}/files/${fileId}`;
    expect((await anon().get(download)).status).toBe(401);
    const admin = await login();
    const file = await admin.get(download);
    expect(file.status).toBe(200);
    expect(file.text).toBe(new TextDecoder().decode(PDF));
    expect(file.headers.get("content-disposition") ?? "").toMatch(/^attachment;/);
    expect(file.headers.get("x-content-type-options")).toBe("nosniff");
    expect(file.headers.get("content-security-policy") ?? "").toContain("sandbox");
    expect((await admin.get(`/admin/custom-requests/${id + 999}/files/${fileId}`)).status).toBe(404);
    const listed = (await admin.get("/admin/custom-requests")).json;
    expect(listed.items[0].files).toBe(3);
    const detail = (await admin.get(`/admin/custom-requests/${id}`)).json;
    expect(JSON.stringify(detail.files)).toContain(download);
    expect(detail.summary).toBeTruthy();

    const patch = await admin.patch(`/admin/custom-requests/${id}/status`, { status: "UNDER_REVIEW" });
    expect(patch.status, patch.text).toBe(200);
    expect((await app.one("SELECT status FROM custom_requests WHERE id = ?", [id])).status).toBe("UNDER_REVIEW");
    await app.exec("INSERT INTO enquiries (reference_id, name, email, mobile, message, consent_given) VALUES ('TPS-ENQSTATUS', 'A B', 'a@b.co', '9876543210', 'hello', TRUE)");
    const enquiry = (await app.one("SELECT id FROM enquiries WHERE reference_id = 'TPS-ENQSTATUS'")).id;
    await admin.patch(`/admin/enquiries/${enquiry}/status`, { status: "RESPONDED" });
    expect((await app.one("SELECT status FROM enquiries WHERE id = ?", [enquiry])).status).toBe("RESPONDED");
    await app.exec("DELETE FROM enquiries WHERE id = ?", [enquiry]);
  });

  it("bad submissions store nothing", async () => {
    const before = stored();
    expect((await submit(payload(), [], false)).status, "CSRF applies").toBe(403);

    const disguised = await submit(payload(), [{ name: "photo.png", type: "image/png", bytes: EXE }]);
    expect(disguised.status).toBe(400);
    expect(String(disguised.json.fieldErrors.files)).toContain("does not match");
    expect((await submit(payload(), [{ name: "logo.svg", type: "image/svg+xml", bytes: new TextEncoder().encode("<svg><script>alert(1)</script></svg>") }])).status).toBe(400);
    expect((await submit(payload(), [{ name: "ok.png", type: "image/png", bytes: PNG }, { name: "evil.pdf", type: "application/pdf", bytes: EXE }])).status).toBe(400);
    const tooMany = await submit(payload(), [1, 2, 3, 4, 5].map((i) => ({ name: `${i}.png`, type: "image/png", bytes: PNG })));
    expect(tooMany.status).toBe(400);
    expect(tooMany.text).toContain("at most 4 files");

    await app.resetLimits();
    const fields = await submit(JSON.stringify({ projectName: "x", idea: "short", domain: "astrology", githubUrl: "https://gitlab.com/a/b", name: "1", mobile: "12", email: "nope", consent: false, elapsedMs: 9000 }));
    expect(fields.status).toBe(400);
    expect(Object.keys(fields.json.fieldErrors).sort()).toEqual(["consent", "domain", "email", "githubUrl", "idea", "mobile", "name", "projectName"]);
    expect((await submit(payload({ fax: "http://spam" }))).status, "honeypot").toBe(400);
    expect((await submit("not json")).status).toBe(400);

    expect(await app.count("SELECT COUNT(*) FROM custom_requests")).toBe(0);
    expect(await app.count("SELECT COUNT(*) FROM custom_request_files")).toBe(0);
    expect(stored(), "no file is left behind").toBe(before);
    expect(hits).toEqual([]);
  });

  it("an unreadable repository never blocks the request", async () => {
    const r = await submit(payload({ githubUrl: "https://github.com/ghost/missing" }));
    expect(r.status, r.text).toBe(201);
    expect(r.json.repository.status).toBe("NOT_FOUND_OR_PRIVATE");
    expect(JSON.stringify(r.json.summary)).toContain("could not be read (not found or private)");
  });
});
