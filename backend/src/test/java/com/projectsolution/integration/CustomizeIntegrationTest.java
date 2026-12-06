package com.projectsolution.integration;

import static org.junit.jupiter.api.Assertions.*;

import com.projectsolution.catalogue.CatalogueImporter;
import com.projectsolution.catalogue.CatalogueStore;
import com.projectsolution.common.RateLimitFilter;
import com.projectsolution.github.GitHubInspector;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.net.InetSocketAddress;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.json.JsonMapper;

/**
 * Unlock Projects step 2 (catalogue project types), GitHub repository inspection (against a local stand-in for the
 * GitHub API, so every outcome is reproducible offline), and Customize My Project submissions with real files,
 * against real MySQL.
 */
class CustomizeIntegrationTest extends MysqlTestSupport {
    static final List<String> GITHUB_HITS = Collections.synchronizedList(new ArrayList<>());
    static final HttpServer GITHUB;
    static final Path STORAGE;
    static {
        try {
            STORAGE = Files.createTempDirectory("tps-uploads-");
            GITHUB = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            GITHUB.createContext("/", ex -> {
                String path = ex.getRequestURI().getRawPath() + (ex.getRequestURI().getRawQuery() == null ? "" : "?" + ex.getRequestURI().getRawQuery());
                GITHUB_HITS.add(path);
                int status = 200; String body = "{}";
                switch (path) {
                    case "/repos/asha/parking" -> body = "{\"name\":\"parking\",\"full_name\":\"asha/parking\",\"private\":false,\"description\":\"Smart <b>parking</b> slots\",\"default_branch\":\"main\",\"stargazers_count\":3,\"archived\":false,\"size\":120,\"pushed_at\":\"2026-11-01T00:00:00Z\",\"license\":null,\"topics\":[\"iot\"]}";
                    case "/repos/asha/parking/languages" -> body = "{\"JavaScript\":9000,\"C++\":3000}";
                    case "/repos/asha/parking/git/trees/main?recursive=1" -> body = "{\"truncated\":false,\"tree\":[{\"path\":\"package.json\",\"type\":\"blob\"},{\"path\":\".env\",\"type\":\"blob\"},{\"path\":\"firmware\",\"type\":\"tree\"},{\"path\":\"firmware/main.ino\",\"type\":\"blob\"},{\"path\":\"README.md\",\"type\":\"blob\"}]}";
                    case "/repos/asha/parking/readme" -> body = "# Parking\n## Features\n- Live slot status\n- SMS alert when full\n";
                    case "/repos/asha/parking/contents/package.json?ref=main" -> body = "{\"dependencies\":{\"react\":\"19\",\"express\":\"5\"}}";
                    case "/repos/secret/repo" -> body = "{\"name\":\"repo\",\"private\":true,\"default_branch\":\"main\"}";
                    case "/repos/limit/hit" -> { status = 403; body = "{\"message\":\"API rate limit exceeded\"}"; ex.getResponseHeaders().add("x-ratelimit-remaining", "0"); ex.getResponseHeaders().add("x-ratelimit-reset", String.valueOf(java.time.Instant.now().getEpochSecond() + 600)); }
                    case "/repos/slow/repo" -> { try { Thread.sleep(2500); } catch (InterruptedException ignored) { } }
                    case "/repos/old/name" -> { status = 301; ex.getResponseHeaders().add("Location", "http://evil.example/steal"); }
                    default -> { status = 404; body = "{\"message\":\"Not Found\"}"; }
                }
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                ex.sendResponseHeaders(status, status == 301 ? -1 : bytes.length);
                if (status != 301) try (var os = ex.getResponseBody()) { os.write(bytes); }
                ex.close();
            });
            GITHUB.setExecutor(java.util.concurrent.Executors.newFixedThreadPool(4));
            GITHUB.start();
        } catch (Exception e) { throw new ExceptionInInitializerError(e); }
    }
    @AfterAll static void stop() { GITHUB.stop(0); }

    @DynamicPropertySource static void github(DynamicPropertyRegistry p) {
        p.add("app.github.api-base", () -> "http://127.0.0.1:" + GITHUB.getAddress().getPort());
        p.add("app.github.timeout-ms", () -> "1000");
        p.add("app.storage-location", STORAGE::toString);
        p.add("app.uploads.max-files", () -> "4");
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired CatalogueImporter importer;
    @Autowired CatalogueStore store;
    @Autowired RateLimitFilter rateLimit;
    @Autowired GitHubInspector inspector;
    @Autowired JsonMapper json;

    @BeforeEach void prepare() {
        rateLimit.reset(); inspector.clearCache(); GITHUB_HITS.clear();
        Integer sources = jdbc.queryForObject("SELECT COUNT(*) FROM project_sources", Integer.class);
        if (sources == null || sources == 0) { assertTrue(importer.run(false).verified()); store.invalidate(); }
        jdbc.update("DELETE FROM custom_requests");
    }

    // ------------------------------------------------------------------ helpers
    @SuppressWarnings("unchecked") Map<String, Object> obj(String body) { return json.readValue(body, Map.class); }
    String[] csrf() throws Exception {
        var r = send(req("/auth/csrf").GET());
        var m = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(r.body()); assertTrue(m.find());
        return new String[] { cookie(r, "XSRF-TOKEN"), m.group(1) };
    }
    HttpResponse<String> postJson(String path, String body) throws Exception {
        String[] c = csrf();
        return send(req(path).header("Content-Type", "application/json").header("Cookie", c[0]).header("X-XSRF-TOKEN", c[1]).POST(HttpRequest.BodyPublishers.ofString(body)));
    }
    record Part(String name, String type, byte[] bytes) {}
    HttpResponse<String> submit(String payload, List<Part> files, boolean withCsrf) throws Exception {
        String boundary = "----tps" + UUID.randomUUID();
        var out = new ByteArrayOutputStream();
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"payload\"; filename=\"blob\"\r\nContent-Type: application/json\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(payload.getBytes(StandardCharsets.UTF_8)); out.write("\r\n".getBytes(StandardCharsets.UTF_8));
        for (Part f : files) {
            out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"files\"; filename=\"" + f.name() + "\"\r\nContent-Type: " + f.type() + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            out.write(f.bytes()); out.write("\r\n".getBytes(StandardCharsets.UTF_8));
        }
        out.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        var b = req("/requests/custom").header("Content-Type", "multipart/form-data; boundary=" + boundary).POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray()));
        if (withCsrf) { String[] c = csrf(); b.header("Cookie", c[0]).header("X-XSRF-TOKEN", c[1]); }
        return send(b);
    }
    static String payload(String extra) {
        return "{\"projectName\":\"Smart parking\",\"idea\":\"Smart parking system that shows free slots using IR sensors and sends SMS alerts\",\"domain\":\"iot\",\"technologies\":[\"ESP32\",\"GSM\"],"
            + "\"requirements\":\"Add a mobile app. Add admin login.\",\"name\":\"Asha Patil\",\"mobile\":\"98765 43210\",\"consent\":true,\"elapsedMs\":9000"
            + (extra.isEmpty() ? "" : "," + extra) + "}";
    }
    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 'I', 'H', 'D', 'R', 1, 2, 3};
    static final byte[] WEBP = {'R', 'I', 'F', 'F', 0x24, 0, 0, 0, 'W', 'E', 'B', 'P', 'V', 'P', '8', ' ', 9};
    static final byte[] PDF = "%PDF-1.7\n1 0 obj << >> endobj\n%%EOF".getBytes(StandardCharsets.US_ASCII);
    static final byte[] EXE = {'M', 'Z', (byte) 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, (byte) 0xff, (byte) 0xff, 0, 0};
    long count(String sql, Object... a) { return jdbc.queryForObject(sql, Long.class, a); }
    long stored() throws Exception { try (var s = Files.list(STORAGE)) { return s.count(); } }

    // ------------------------------------------------------------------ Unlock Projects: project types

    @Test void projectTypesAreTheOnesTheCatalogueHas() throws Exception {
        var r = get("/catalogue/project-types?domain=robotics");
        assertEquals(200, r.statusCode());
        List<Map<String, Object>> items = (List<Map<String, Object>>) obj(r.body()).get("items");
        List<Object> keys = items.stream().map(i -> i.get("key")).toList();
        assertTrue(keys.containsAll(List.of("line-following", "robotic-arm", "remote-controlled", "fire-fighting")), keys.toString());
        assertFalse(keys.contains("obstacle-avoiding"), "no robotics project avoids obstacles, so the type is not offered");
        assertTrue(items.stream().allMatch(i -> ((Number) i.get("count")).intValue() > 0));
        assertFalse(r.body().contains("\"title\"") || r.body().contains("follows a line"), "labels and counts only: no project is named");
        assertTrue(((List<?>) obj(get("/catalogue/project-types?domain=iot").body()).get("items")).stream().anyMatch(i -> String.valueOf(((Map<?, ?>) i).get("key")).startsWith("theme:")));
        assertEquals(List.of(), obj(get("/catalogue/project-types?domain=astrology").body()).get("items"));
        assertEquals(List.of(), obj(get("/catalogue/project-types?domain=other").body()).get("items"));

        String[] c = csrf();
        var rec = send(req("/catalogue/recommend").header("Content-Type", "application/json").header("Cookie", c[0]).header("X-XSRF-TOKEN", c[1])
            .POST(HttpRequest.BodyPublishers.ofString("{\"domain\":\"robotics\",\"projectType\":\"line-following\",\"technologies\":[],\"requirements\":\"\"}")));
        Map<?, ?> first = (Map<?, ?>) ((List<?>) obj(rec.body()).get("items")).get(0);
        assertTrue(((List<?>) first.get("reasons")).contains("Fits the project type you chose: Line Following Robot"), first.toString());
        assertNull(first.get("title"), "still locked: no names");
    }

    @SuppressWarnings("unchecked")
    HttpResponse<String> get(String path) throws Exception { return send(req(path).GET()); }

    // ------------------------------------------------------------------ GitHub inspection

    @Test void publicRepositoryIsReadAndAnalysedFromWhatWasFetched() throws Exception {
        var r = postJson("/github/inspect", "{\"url\":\"https://github.com/asha/parking\"}");
        assertEquals(200, r.statusCode(), r.body());
        Map<String, Object> m = obj(r.body());
        assertEquals("PUBLIC_RETRIEVED", m.get("status"));
        assertEquals("Smart parking slots", ((Map<?, ?>) m.get("repository")).get("description"), "markup from GitHub is reduced to text");
        assertTrue(((List<?>) m.get("technologies")).containsAll(List.of("JavaScript", "React", "Express", "Arduino sketch")));
        assertEquals(List.of("Live slot status", "SMS alert when full"), m.get("features"));
        assertTrue(r.body().contains("Committed: .env."), "the committed .env file is flagged");
        assertEquals(List.of("Repository details", "Language breakdown", "File and folder list", "README", "package.json"), m.get("inspected"));
        int hits = GITHUB_HITS.size();
        postJson("/github/inspect", "{\"url\":\"github.com/Asha/Parking\"}");
        assertEquals(hits, GITHUB_HITS.size(), "a second look within 15 minutes is served from the cache");
    }

    @Test void unreachableRepositoriesSayWhyAndNeverPretend() throws Exception {
        Map<String, Object> missing = obj(postJson("/github/inspect", "{\"url\":\"https://github.com/ghost/missing\"}").body());
        assertEquals("NOT_FOUND_OR_PRIVATE", missing.get("status"));
        assertEquals(List.of(), missing.get("inspected"));
        assertNull(missing.get("technologies"));
        assertEquals("PRIVATE_REQUIRES_AUTHORIZATION", obj(postJson("/github/inspect", "{\"url\":\"https://github.com/secret/repo\"}").body()).get("status"));
        assertFalse(GITHUB_HITS.stream().anyMatch(h -> h.startsWith("/repos/secret/repo/")), "a private repository is not read further");
        Map<String, Object> limited = obj(postJson("/github/inspect", "{\"url\":\"https://github.com/limit/hit\"}").body());
        assertEquals("RATE_LIMITED", limited.get("status"));
        assertTrue(String.valueOf(limited.get("message")).contains("minutes"));
        long t0 = System.nanoTime();
        assertEquals("UNAVAILABLE", obj(postJson("/github/inspect", "{\"url\":\"https://github.com/slow/repo\"}").body()).get("status"));
        assertTrue((System.nanoTime() - t0) / 1_000_000 < 2400, "the request is cut off by the timeout");
        assertEquals("NOT_FOUND_OR_PRIVATE", obj(postJson("/github/inspect", "{\"url\":\"https://github.com/old/name\"}").body()).get("status"), "redirects off the API base are not followed");
    }

    @Test void invalidAndForgedAddressesAreRefusedWithoutAnyRequest() throws Exception {
        for (String url : List.of("https://github.com@127.0.0.1/a/b", "http://169.254.169.254/latest/meta-data", "https://evil.example/a/b", "github.com/onlyowner", "file:///etc/passwd")) {
            var r = postJson("/github/inspect", "{\"url\":\"" + url + "\"}");
            assertEquals(400, r.statusCode(), url);
            assertEquals("INVALID_URL", ((Map<?, ?>) obj(r.body()).get("inspection")).get("status"));
        }
        assertEquals(List.of(), GITHUB_HITS, "nothing was fetched for an invalid address");
        assertEquals(403, send(req("/github/inspect").header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString("{\"url\":\"https://github.com/asha/parking\"}"))).statusCode(), "CSRF applies");
    }

    // ------------------------------------------------------------------ Customize My Project

    @Test void oneFormStoresTheRequestFilesRepositoryAndSummary() throws Exception {
        long before = stored();
        String key = UUID.randomUUID().toString();
        var r = submit(payload("\"githubUrl\":\"https://github.com/asha/parking/tree/main\",\"submissionKey\":\"" + key + "\",\"advanced\":{\"deadline\":\"1–3 months\",\"deliverables\":[\"Source code\",\"Circuit diagram\",\"Free iPhone\"]}"),
            List.of(new Part("circuit photo.png", "image/png", PNG), new Part("ui.webp", "image/webp", WEBP), new Part("synopsis.pdf", "application/pdf", PDF)), true);
        assertEquals(201, r.statusCode(), r.body());
        Map<String, Object> body = obj(r.body());
        String ref = String.valueOf(body.get("referenceId"));
        assertTrue(ref.matches("TPS-[0-9A-F]{10}"));
        assertEquals(3, ((List<?>) body.get("files")).size());
        assertEquals(Map.of("status", "PUBLIC_RETRIEVED", "message", "Public repository details retrieved."), body.get("repository"));
        Map<?, ?> summary = (Map<?, ?>) body.get("summary");
        assertEquals(9, summary.size());
        assertTrue(summary.get("existingFunctionality").toString().contains("README lists: Live slot status"));

        Map<String, Object> row = jdbc.queryForMap("SELECT id, email, mobile, github_url, submission_key, JSON_EXTRACT(payload_json, '$.advanced.deliverables') d FROM custom_requests WHERE reference_id = ?", ref);
        assertNull(row.get("email"), "email is optional");
        assertEquals("+919876543210", row.get("mobile"));
        assertEquals("https://github.com/asha/parking", row.get("github_url"), "stored normalised");
        assertEquals(key, row.get("submission_key"));
        assertFalse(String.valueOf(row.get("d")).contains("iPhone"), "only known deliverables are stored");
        long id = ((Number) row.get("id")).longValue();
        assertEquals(3, count("SELECT COUNT(*) FROM custom_request_files WHERE custom_request_id = ?", id));
        assertEquals(2, count("SELECT COUNT(*) FROM custom_request_files WHERE custom_request_id = ? AND kind = 'IMAGE'", id));
        assertEquals(before + 3, stored());
        for (String k : jdbc.queryForList("SELECT storage_key FROM custom_request_files WHERE custom_request_id = ?", String.class, id))
            assertTrue(k.matches("[0-9a-f-]{36}\\.(png|webp|pdf)"), "server-generated name: " + k);
        assertEquals(1, count("SELECT COUNT(*) FROM enquiry_status_history WHERE subject_type = 'CUSTOM_REQUEST' AND subject_id = ?", id));

        // Pressing submit again (double click, retry after a lost response) returns the first request; nothing new is stored.
        var again = submit(payload("\"submissionKey\":\"" + key + "\""), List.of(new Part("x.png", "image/png", PNG)), true);
        assertEquals(200, again.statusCode(), again.body());
        assertEquals(ref, obj(again.body()).get("referenceId"));
        assertEquals(true, obj(again.body()).get("duplicate"));
        assertEquals(1, count("SELECT COUNT(*) FROM custom_requests"));
        assertEquals(before + 3, stored());

        // Admin: listed with downloadable files; anonymous visitors get nothing.
        long fileId = jdbc.queryForObject("SELECT id FROM custom_request_files WHERE custom_request_id = ? AND media_type = 'application/pdf'", Long.class, id);
        String download = "/admin/custom-requests/" + id + "/files/" + fileId;
        assertEquals(401, get(download).statusCode());
        String[] admin = login();
        var file = send(req(download).header("Cookie", admin[0]).GET());
        assertEquals(200, file.statusCode());
        assertEquals(new String(PDF, StandardCharsets.US_ASCII), file.body());
        assertTrue(file.headers().firstValue("Content-Disposition").orElse("").startsWith("attachment;"));
        assertEquals("nosniff", file.headers().firstValue("X-Content-Type-Options").orElse(""));
        assertTrue(file.headers().firstValue("Content-Security-Policy").orElse("").contains("sandbox"));
        assertEquals(404, send(req("/admin/custom-requests/" + (id + 999) + "/files/" + fileId).header("Cookie", admin[0]).GET()).statusCode(), "a file is only reachable through its own request");
        Map<String, Object> listed = obj(send(req("/admin/custom-requests").header("Cookie", admin[0]).GET()).body());
        Map<?, ?> item = (Map<?, ?>) ((List<?>) listed.get("items")).get(0);
        assertEquals(3, ((Number) item.get("files")).intValue(), "the list shows how many files; the detail lists them");
        Map<String, Object> detail = obj(send(req("/admin/custom-requests/" + id).header("Cookie", admin[0]).GET()).body());
        assertTrue(String.valueOf(detail.get("files")).contains(download));
        assertNotNull(detail.get("summary"));

        // Regression: status changes were returned but never written (detached entity, no transaction).
        var patch = send(req("/admin/custom-requests/" + id + "/status").header("Content-Type", "application/json").header("Cookie", admin[0]).header("X-XSRF-TOKEN", admin[1])
            .method("PATCH", HttpRequest.BodyPublishers.ofString("{\"status\":\"UNDER_REVIEW\"}")));
        assertEquals(200, patch.statusCode(), patch.body());
        assertEquals("UNDER_REVIEW", jdbc.queryForObject("SELECT status FROM custom_requests WHERE id = ?", String.class, id));
        jdbc.update("INSERT INTO enquiries (reference_id, name, email, mobile, message, consent_given) VALUES ('TPS-ENQSTATUS', 'A B', 'a@b.co', '9876543210', 'hello', TRUE)");
        long enquiry = jdbc.queryForObject("SELECT id FROM enquiries WHERE reference_id = 'TPS-ENQSTATUS'", Long.class);
        send(req("/admin/enquiries/" + enquiry + "/status").header("Content-Type", "application/json").header("Cookie", admin[0]).header("X-XSRF-TOKEN", admin[1])
            .method("PATCH", HttpRequest.BodyPublishers.ofString("{\"status\":\"RESPONDED\"}")));
        assertEquals("RESPONDED", jdbc.queryForObject("SELECT status FROM enquiries WHERE id = ?", String.class, enquiry));
        jdbc.update("DELETE FROM enquiries WHERE id = ?", enquiry);
    }

    @Test void badSubmissionsStoreNothing() throws Exception {
        long before = stored();
        assertEquals(403, submit(payload(""), List.of(), false).statusCode(), "CSRF applies");

        var disguised = submit(payload(""), List.of(new Part("photo.png", "image/png", EXE)), true);
        assertEquals(400, disguised.statusCode());
        assertTrue(String.valueOf(((Map<?, ?>) obj(disguised.body()).get("fieldErrors")).get("files")).contains("does not match"));
        var svg = submit(payload(""), List.of(new Part("logo.svg", "image/svg+xml", "<svg><script>alert(1)</script></svg>".getBytes(StandardCharsets.UTF_8))), true);
        assertEquals(400, svg.statusCode());
        var mixed = submit(payload(""), List.of(new Part("ok.png", "image/png", PNG), new Part("evil.pdf", "application/pdf", EXE)), true);
        assertEquals(400, mixed.statusCode(), "one bad file rejects the request, and the good one is not kept either");
        var tooMany = submit(payload(""), List.of(new Part("1.png", "image/png", PNG), new Part("2.png", "image/png", PNG), new Part("3.png", "image/png", PNG), new Part("4.png", "image/png", PNG), new Part("5.png", "image/png", PNG)), true);
        assertEquals(400, tooMany.statusCode());
        assertTrue(tooMany.body().contains("at most 4 files"));

        rateLimit.reset();
        var fields = submit("{\"projectName\":\"x\",\"idea\":\"short\",\"domain\":\"astrology\",\"githubUrl\":\"https://gitlab.com/a/b\",\"name\":\"1\",\"mobile\":\"12\",\"email\":\"nope\",\"consent\":false,\"elapsedMs\":9000}", List.of(), true);
        assertEquals(400, fields.statusCode());
        assertEquals(java.util.Set.of("projectName", "idea", "domain", "githubUrl", "name", "mobile", "email", "consent"), ((Map<?, ?>) obj(fields.body()).get("fieldErrors")).keySet());
        assertEquals(400, submit(payload("\"fax\":\"http://spam\""), List.of(), true).statusCode(), "honeypot");
        assertEquals(400, submit("not json", List.of(), true).statusCode());

        assertEquals(0, count("SELECT COUNT(*) FROM custom_requests"));
        assertEquals(0, count("SELECT COUNT(*) FROM custom_request_files"));
        assertEquals(before, stored(), "no file is left behind by a refused request");
        assertTrue(GITHUB_HITS.isEmpty(), "an invalid form does not trigger repository inspection");
    }

    @Test void anUnreadableRepositoryNeverBlocksTheRequest() throws Exception {
        var r = submit(payload("\"githubUrl\":\"https://github.com/ghost/missing\""), List.of(), true);
        assertEquals(201, r.statusCode(), r.body());
        assertEquals("NOT_FOUND_OR_PRIVATE", ((Map<?, ?>) obj(r.body()).get("repository")).get("status"));
        assertTrue(obj(r.body()).get("summary").toString().contains("could not be read (not found or private)"));
    }
}
