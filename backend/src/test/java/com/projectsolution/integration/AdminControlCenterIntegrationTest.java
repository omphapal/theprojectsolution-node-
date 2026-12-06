package com.projectsolution.integration;

import static org.junit.jupiter.api.Assertions.*;
import com.projectsolution.common.RateLimitFilter;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.json.JsonMapper;

/** The admin control center against real MySQL: website content, notifications, notes, request management, the dashboard and the media library. */
class AdminControlCenterIntegrationTest extends MysqlTestSupport {
    static final Path STORAGE;
    static { try { STORAGE = Files.createTempDirectory("tps-admin-"); } catch (Exception e) { throw new ExceptionInInitializerError(e); } }
    @DynamicPropertySource static void storage(DynamicPropertyRegistry p) { p.add("app.storage-location", STORAGE::toString); }

    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired RateLimitFilter rateLimit;
    String[] admin;

    @BeforeEach void prepare() throws Exception {
        rateLimit.reset();
        for (String t : List.of("admin_notes", "admin_notifications", "media_assets", "custom_requests", "cms_records")) jdbc.update("DELETE FROM " + t);
        admin = login();
    }

    @SuppressWarnings("unchecked") Map<String, Object> obj(String body) { return json.readValue(body, Map.class); }
    @SuppressWarnings("unchecked") List<Map<String, Object>> list(Object o) { return (List<Map<String, Object>>) o; }
    HttpResponse<String> call(String method, String path, String body) throws Exception {
        var b = req(path).header("Cookie", admin[0]).header("X-XSRF-TOKEN", admin[1]);
        if (body != null) b.header("Content-Type", "application/json");
        return send(b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body)));
    }
    HttpResponse<String> anon(String path) throws Exception { return send(req(path).GET()); }
    long count(String sql, Object... a) { return jdbc.queryForObject(sql, Long.class, a); }
    String[] csrf() throws Exception {
        var r = send(req("/auth/csrf").GET());
        var m = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(r.body()); assertTrue(m.find());
        return new String[] { cookie(r, "XSRF-TOKEN"), m.group(1) };
    }
    HttpResponse<String> multipart(String path, String partName, String filename, String type, byte[] bytes, String jsonPart, String extraQuery, boolean asAdmin) throws Exception {
        String boundary = "----tps" + UUID.randomUUID();
        var out = new ByteArrayOutputStream();
        if (jsonPart != null) {
            out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"payload\"; filename=\"blob\"\r\nContent-Type: application/json\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            out.write(jsonPart.getBytes(StandardCharsets.UTF_8)); out.write("\r\n".getBytes(StandardCharsets.UTF_8));
        }
        if (bytes != null) {
            out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + partName + "\"; filename=\"" + filename + "\"\r\nContent-Type: " + type + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            out.write(bytes); out.write("\r\n".getBytes(StandardCharsets.UTF_8));
        }
        out.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        var b = req(path + (extraQuery == null ? "" : extraQuery)).header("Content-Type", "multipart/form-data; boundary=" + boundary).POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray()));
        if (asAdmin) b.header("Cookie", admin[0]).header("X-XSRF-TOKEN", admin[1]);
        else { String[] c = csrf(); b.header("Cookie", c[0]).header("X-XSRF-TOKEN", c[1]); }
        return send(b);
    }
    static byte[] png(int w, int h) throws Exception {
        var img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        var g = img.createGraphics(); g.setColor(new Color(40, 120, 200)); g.fillRect(0, 0, w, h); g.setColor(Color.ORANGE); g.fillOval(w / 4, h / 4, w / 2, h / 2); g.dispose();
        var out = new ByteArrayOutputStream(); ImageIO.write(img, "png", out); return out.toByteArray();
    }

    @Test void websiteContentIsValidatedPublishedAndProtected() throws Exception {
        assertEquals(401, send(req("/admin/announcements").GET()).statusCode(), "admin only");

        var bad = call("POST", "/admin/announcements", "{\"text\":\"Admissions open\",\"linkUrl\":\"javascript:alert(1)\"}");
        assertEquals(400, bad.statusCode());
        assertTrue(bad.body().contains("Button link"), bad.body());
        assertEquals(400, call("POST", "/admin/announcements", "{\"text\":\"\"}").statusCode(), "text is required");

        String today = LocalDate.now().toString();
        var a = call("POST", "/admin/announcements", "{\"text\":\"  Final-year projects:   book a slot \",\"linkLabel\":\"Book\",\"linkUrl\":\"/custom-project\",\"tone\":\"offer\",\"startsOn\":\"" + today + "\",\"evil\":\"<script>\"}");
        assertEquals(201, a.statusCode(), a.body());
        Map<String, Object> row = obj(a.body());
        long id = ((Number) row.get("id")).longValue();
        assertEquals("Final-year projects: book a slot", row.get("title"));
        assertFalse(((Map<?, ?>) row.get("content")).containsKey("evil"), "unknown fields are dropped");
        assertEquals(List.of(), obj(anon("/content/site").body()).get("announcements"), "drafts are not public");

        assertEquals(200, call("PATCH", "/admin/announcements/" + id + "/publish", "{\"published\":true}").statusCode());
        var expired = call("POST", "/admin/announcements", "{\"text\":\"Old offer\",\"endsOn\":\"2020-01-01\"}");
        long expiredId = ((Number) obj(expired.body()).get("id")).longValue();
        call("PATCH", "/admin/announcements/" + expiredId + "/publish", "{\"published\":true}");
        List<Map<String, Object>> live = list(obj(anon("/content/site").body()).get("announcements"));
        assertEquals(1, live.size(), "ended announcements are hidden");
        assertEquals("/custom-project", live.get(0).get("linkUrl"));

        var edit = call("PUT", "/admin/announcements/" + id, "{\"text\":\"Updated text\",\"tone\":\"info\"}");
        assertEquals(200, edit.statusCode(), edit.body());
        assertEquals("Updated text", list(obj(anon("/content/site").body()).get("announcements")).get(0).get("text"));
        assertEquals(200, call("DELETE", "/admin/announcements/" + id, null).statusCode());
        assertEquals(List.of(), obj(anon("/content/site").body()).get("announcements"), "removed items leave the website");
        assertEquals("ARCHIVED", jdbc.queryForObject("SELECT status FROM cms_records WHERE id = ?", String.class, id), "kept, not erased");

        // Website settings: one record, validated, changes need confirmation, never hidden or removed.
        assertEquals(400, call("POST", "/admin/settings", "{\"phone\":\"12\"}").statusCode());
        var s = call("POST", "/admin/settings", "{\"companyName\":\"The Project Solution\",\"whatsapp\":\"+91 98765 43210\",\"email\":\"hello@example.com\",\"instagram\":\"https://instagram.com/tps\",\"heroTitle\":\"Build your project\"}");
        assertEquals(201, s.statusCode(), s.body());
        long sid = ((Number) obj(s.body()).get("id")).longValue();
        assertEquals(409, call("POST", "/admin/settings", "{\"companyName\":\"Second\"}").statusCode());
        assertEquals(400, call("PUT", "/admin/settings/" + sid, "{\"companyName\":\"Changed\"}").statusCode(), "confirmation required");
        assertEquals(200, call("PATCH", "/admin/settings/" + sid + "/publish", "{\"published\":true}").statusCode());
        assertEquals(400, call("PATCH", "/admin/settings/" + sid + "/publish", "{\"published\":false}").statusCode());
        int del = call("DELETE", "/admin/settings/" + sid, null).statusCode();
        assertTrue(del == 404 || del == 405, "settings cannot be removed: " + del);
        assertEquals("PUBLISHED", jdbc.queryForObject("SELECT status FROM cms_records WHERE id = ?", String.class, sid));
        assertEquals(200, call("PUT", "/admin/settings/" + sid, "{\"companyName\":\"The Project Solution\",\"whatsapp\":\"+91 98765 43210\",\"heroTitle\":\"Start here\",\"confirm\":true}").statusCode());
        Map<?, ?> settings = (Map<?, ?>) obj(anon("/content/site").body()).get("settings");
        assertEquals("Start here", settings.get("heroTitle"));
        assertNull(settings.get("instagram"), "an emptied field is removed");
        assertEquals("Start here", obj(anon("/content/site-settings").body()).get("heroTitle"), "the older endpoint reads the same record");
    }

    @Test void requestsCreateNotificationsNotesHistoryAndExports() throws Exception {
        String payload = "{\"projectName\":\"=Smart parking\",\"idea\":\"Smart parking system that shows free slots using IR sensors\",\"domain\":\"iot\",\"category\":\"Final-year project\","
            + "\"startingPoint\":\"scratch\",\"services\":[\"Source code\",\"Free iPhone\"],\"name\":\"Asha Patil\",\"mobile\":\"98765 43210\",\"websiteUrl\":\"https://asha.example.com\",\"consent\":true,\"elapsedMs\":9000}";
        var r = multipart("/requests/custom", null, null, null, null, payload, null, false);
        assertEquals(201, r.statusCode(), r.body());
        String ref = String.valueOf(obj(r.body()).get("referenceId"));
        Map<String, Object> stored = jdbc.queryForMap("SELECT id, project_name, domain, status FROM custom_requests WHERE reference_id = ?", ref);
        long id = ((Number) stored.get("id")).longValue();
        assertEquals("=Smart parking", stored.get("project_name"));
        assertEquals("iot", stored.get("domain"));
        assertEquals("NEW", stored.get("status"));

        Map<String, Object> feed = obj(call("GET", "/admin/notifications/feed", null).body());
        assertEquals(1, ((Number) feed.get("unread")).intValue());
        Map<String, Object> note = list(feed.get("items")).get(0);
        assertEquals("REQUEST", note.get("kind"));
        assertFalse(String.valueOf(note).contains("98765"), "notifications never carry contact details");

        var bad = call("POST", "/admin/notes", "{\"subjectType\":\"CUSTOM_REQUEST\",\"subjectId\":" + id + ",\"body\":\"  \"}");
        assertEquals(400, bad.statusCode());
        assertEquals(404, call("POST", "/admin/notes", "{\"subjectType\":\"CUSTOM_REQUEST\",\"subjectId\":" + (id + 999) + ",\"body\":\"x\"}").statusCode());
        assertEquals(201, call("POST", "/admin/notes", "{\"subjectType\":\"CUSTOM_REQUEST\",\"subjectId\":" + id + ",\"body\":\"Called; wants Android app\"}").statusCode());

        assertEquals(400, call("PATCH", "/admin/custom-requests/" + id + "/status", "{\"status\":\"IN_REVIEW\"}").statusCode(), "old status names are no longer accepted");
        assertEquals(200, call("PATCH", "/admin/custom-requests/" + id + "/status", "{\"status\":\"CLARIFICATION\",\"note\":\"Asked for sensor list\"}").statusCode());
        assertEquals(200, call("PATCH", "/admin/custom-requests/" + id, "{\"followUpOn\":\"" + LocalDate.now().minusDays(1) + "\"}").statusCode());

        Map<String, Object> detail = obj(call("GET", "/admin/custom-requests/" + id, null).body());
        assertEquals(1, list(detail.get("notes")).size());
        assertEquals(2, list(detail.get("history")).size(), "submission plus the status change");

        Map<String, Object> page = obj(call("GET", "/admin/custom-requests?status=CLARIFICATION&domain=iot&q=parking", null).body());
        assertEquals(1, ((Number) page.get("total")).intValue());
        assertEquals(1, ((Number) page.get("followUpsDue")).intValue());
        assertEquals(0, ((Number) obj(call("GET", "/admin/custom-requests?status=COMPLETED", null).body()).get("total")).intValue());

        var csv = call("GET", "/admin/custom-requests/export.csv", null);
        assertEquals(200, csv.statusCode());
        assertTrue(csv.body().contains(ref));
        assertTrue(csv.body().contains("\"'=Smart parking\""), "spreadsheet formulas are neutralised");
        assertEquals(401, anon("/admin/custom-requests/export.csv").statusCode());

        Map<String, Object> dash = obj(call("GET", "/admin/dashboard", null).body());
        Map<?, ?> cards = (Map<?, ?>) dash.get("cards");
        assertEquals(1, ((Number) cards.get("totalRequests")).intValue());
        assertEquals(1, ((Number) cards.get("pendingRequests")).intValue());
        assertEquals(1, ((Number) cards.get("followUpsDue")).intValue());
        assertEquals(2, ((Number) cards.get("unreadNotifications")).intValue(), "the new request and the status change");

        assertEquals(200, call("POST", "/admin/notifications/read-all", "{}").statusCode());
        assertEquals(0, ((Number) obj(call("GET", "/admin/notifications/feed", null).body()).get("unread")).intValue());
    }

    @Test void mediaLibraryOptimisesDeduplicatesAndGuardsImagesInUse() throws Exception {
        byte[] big = png(3200, 1800);
        assertEquals(401, multipart("/admin/media", "file", "a.png", "image/png", big, null, null, false).statusCode(), "admin only");
        var up = multipart("/admin/media", "file", "banner.png", "image/png", big, null, "?folder=Banners&alt=Lab%20banner", true);
        assertEquals(201, up.statusCode(), up.body());
        Map<String, Object> m = obj(up.body());
        long id = ((Number) m.get("id")).longValue();
        assertTrue(((Number) m.get("width")).intValue() <= 2000, "large images are resized");
        String url = String.valueOf(m.get("url"));
        assertTrue(url.matches("/backend/media/[0-9a-f-]{36}\\.(png|jpg)"), url);

        var pub = anon("/media/" + url.substring(url.lastIndexOf('/') + 1));
        assertEquals(200, pub.statusCode());
        assertEquals("nosniff", pub.headers().firstValue("X-Content-Type-Options").orElse(""));
        int traversal = anon("/media/..%2F..%2Fapplication.yml").statusCode();
        assertTrue(traversal == 400 || traversal == 404, "path tricks are refused: " + traversal);

        var dup = multipart("/admin/media", "file", "copy.png", "image/png", big, null, null, true);
        assertTrue(dup.statusCode() == 200 || dup.statusCode() == 201, dup.body());
        assertEquals(true, obj(dup.body()).get("duplicate"));
        assertEquals(1, count("SELECT COUNT(*) FROM media_assets"));

        byte[] exe = {'M', 'Z', (byte) 0x90, 0, 3, 0, 0, 0};
        assertEquals(400, multipart("/admin/media", "file", "evil.png", "image/png", exe, null, null, true).statusCode(), "content is checked, not the name");

        var promo = call("POST", "/admin/promotions", "{\"title\":\"Lab offer\",\"image\":\"" + url + "\"}");
        assertEquals(201, promo.statusCode(), promo.body());
        var refused = call("DELETE", "/admin/media/" + id, null);
        assertEquals(409, refused.statusCode());
        assertTrue(refused.body().contains("usedIn"), refused.body());
        assertEquals(200, call("DELETE", "/admin/media/" + id + "?force=true", null).statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM media_assets"));
    }

    @Test void leadDetailsCanBeCorrectedAndErasedCompletely() throws Exception {
        jdbc.update("DELETE FROM leads");
        jdbc.update("INSERT INTO leads (full_name, mobile, email, course, consent_at) VALUES ('Neha Joshi', '+919822001122', 'old@example.com', 'BE', CURRENT_TIMESTAMP(6))");
        long lead = jdbc.queryForObject("SELECT id FROM leads WHERE mobile = '+919822001122'", Long.class);
        jdbc.update("INSERT INTO project_interests (reference_id, lead_id, kind, project_title, domain, submission_json, follow_up_on) VALUES ('TPS-LEAD000001', ?, 'CATALOGUE', 'IoT catalogue', 'iot', '{}', '2026-01-02')", lead);
        long interest = jdbc.queryForObject("SELECT id FROM project_interests WHERE reference_id = 'TPS-LEAD000001'", Long.class);
        assertEquals(201, call("POST", "/admin/notes", "{\"subjectType\":\"PROJECT_INTEREST\",\"subjectId\":" + interest + ",\"body\":\"Called\"}").statusCode());

        Map<String, Object> row = list(obj(call("GET", "/admin/leads?q=TPS-LEAD000001", null).body()).get("items")).get(0);
        assertEquals("2026-01-02", row.get("nextFollowUp"), "dates come back as plain YYYY-MM-DD");

        assertEquals(400, call("PATCH", "/admin/leads/" + lead, "{\"name\":\"Neha Joshi\",\"email\":\"not-an-email\"}").statusCode());
        assertEquals("old@example.com", jdbc.queryForObject("SELECT email FROM leads WHERE id = ?", String.class, lead), "a refused correction changes nothing");
        assertEquals(200, call("PATCH", "/admin/leads/" + lead, "{\"name\":\"Neha R Joshi\",\"email\":\"\",\"college\":\"COEP\"}").statusCode());
        Map<String, Object> fixed = jdbc.queryForMap("SELECT full_name, email, college FROM leads WHERE id = ?", lead);
        assertEquals("Neha R Joshi", fixed.get("full_name")); assertNull(fixed.get("email")); assertEquals("COEP", fixed.get("college"));

        assertEquals(200, call("DELETE", "/admin/leads/" + lead, null).statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM leads WHERE id = ?", lead));
        assertEquals(0, count("SELECT COUNT(*) FROM project_interests WHERE lead_id = ?", lead));
        assertEquals(0, count("SELECT COUNT(*) FROM admin_notes WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", interest));
        assertEquals(0, count("SELECT COUNT(*) FROM enquiry_status_history WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", interest));
        assertEquals(404, call("DELETE", "/admin/leads/" + lead, null).statusCode());
    }

    @Test void analyticsTodayRangeAndFunnel() throws Exception {
        var r = call("GET", "/admin/analytics/summary?days=1", null);
        assertEquals(200, r.statusCode(), r.body());
        Map<String, Object> s = obj(r.body());
        assertNotNull(s.get("funnel"));
        assertNotNull(s.get("categories"));
    }
}
