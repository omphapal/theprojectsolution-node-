package com.projectsolution.integration;

import static org.junit.jupiter.api.Assertions.*;

import com.projectsolution.catalogue.CatalogueImporter;
import com.projectsolution.catalogue.CatalogueStore;
import com.projectsolution.catalogue.ImportReport;
import com.projectsolution.common.RateLimitFilter;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

/** Catalogue import (idempotency, counts) and the server-side catalogue gate, against real MySQL. */
class CatalogueAndLeadIntegrationTest extends MysqlTestSupport {
    static final String DETAILED = "smart-irrigation-system-esp32";
    static final String OTHER = "fruit-disease-detection-cnn";

    @Autowired JdbcTemplate jdbc;
    @Autowired CatalogueImporter importer;
    @Autowired CatalogueStore store;
    @Autowired RateLimitFilter rateLimit;
    @Autowired JsonMapper json;

    @BeforeEach void prepare() {
        rateLimit.reset();
        Integer sources = jdbc.queryForObject("SELECT COUNT(*) FROM project_sources", Integer.class);
        if (sources == null || sources == 0) { assertTrue(importer.run(false).verified()); store.invalidate(); }
        jdbc.update("DELETE FROM leads"); // cascades to interests and sessions
        jdbc.update("DELETE FROM enquiry_status_history");
    }

    // ------------------------------------------------------------------ helpers

    record Csrf(String cookie, String token) {}
    Csrf csrf() throws Exception {
        var r = send(req("/auth/csrf").GET());
        var m = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(r.body());
        assertTrue(m.find());
        return new Csrf(cookie(r, "XSRF-TOKEN"), m.group(1));
    }
    HttpResponse<String> post(String path, String body, Csrf csrf, String extraCookie) throws Exception {
        var b = req(path).header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body));
        String cookies = (csrf == null ? "" : csrf.cookie()) + (extraCookie == null || extraCookie.isEmpty() ? "" : "; " + extraCookie);
        if (!cookies.isBlank()) b.header("Cookie", cookies);
        if (csrf != null) b.header("X-XSRF-TOKEN", csrf.token());
        return send(b);
    }
    HttpResponse<String> get(String path, String cookie) throws Exception {
        var b = req(path).GET();
        if (cookie != null && !cookie.isEmpty()) b.header("Cookie", cookie);
        return send(b);
    }
    @SuppressWarnings("unchecked") Map<String, Object> obj(String body) { return json.readValue(body, Map.class); }
    static String interest(String slug, String name, String mobile) {
        return "{\"projectSlug\":\"" + slug + "\",\"name\":\"" + name + "\",\"mobile\":\"" + mobile + "\",\"course\":\"BE E&TC\",\"consent\":true,\"elapsedMs\":5000}";
    }
    long count(String sql, Object... a) { return jdbc.queryForObject(sql, Long.class, a); }

    // ------------------------------------------------------------------ import

    @Test void importIsIdempotentAndMatchesTheSourceCounts() {
        long projects = count("SELECT COUNT(*) FROM projects");
        ImportReport again = importer.run(false);
        assertTrue(again.verified(), again.outcome);
        assertEquals(0, again.inserted, "a second import must not insert anything");
        assertEquals(688, again.sourceRecords);
        assertEquals(693, again.sourceReferences);
        assertEquals(projects, count("SELECT COUNT(*) FROM projects"));
        assertEquals(693, count("SELECT COUNT(*) FROM project_sources"));
        assertEquals(5, count("SELECT COUNT(*) FROM (SELECT project_id FROM project_sources GROUP BY project_id HAVING COUNT(*) > 1) d"), "exact duplicates are merged with every source kept");
        assertEquals(16, count("SELECT COUNT(*) FROM project_duplicate_candidates"), "near duplicates are queued, not merged");
        assertEquals(52, count("SELECT COUNT(*) FROM project_sources WHERE source_file = 'Final year topic Project.pdf'"));
        assertEquals(200, count("SELECT COUNT(*) FROM project_sources WHERE source_section = 'IoT' AND source_file = 'AI&ML TOPICS FINAL YEAR.pdf'"));
        assertEquals(0, count("SELECT COUNT(*) FROM projects p WHERE NOT EXISTS (SELECT 1 FROM project_media m WHERE m.project_id = p.id)"));
        ImportReport dry = importer.run(true);
        assertTrue(dry.outcome.startsWith("DRY RUN"));
        assertEquals(projects, count("SELECT COUNT(*) FROM projects"));
    }

    // ------------------------------------------------------------------ public catalogue never leaks gated detail

    @Test void lockedCatalogueShowsCountsButNoNamesAndPrioritisesIot() throws Exception {
        var list = get("/catalogue/projects?pageSize=1000", null);
        assertEquals(200, list.statusCode());
        assertFalse(list.body().contains("\"features\""));
        assertFalse(list.body().contains("\"deliverables\""));
        assertFalse(list.body().contains("\"title\""), "no project is named before the form is submitted");
        assertFalse(list.body().contains("\"slug\""));
        assertFalse(list.body().contains("\"abstract\""));
        assertFalse(list.body().contains("Smart Irrigation"));
        assertTrue(list.headers().firstValue("Cache-Control").orElse("").contains("no-store"), "per-visitor answers are never cached publicly");
        Map<String, Object> page = obj(list.body());
        assertEquals(true, page.get("locked"));
        assertTrue(((Number) page.get("total")).intValue() >= 688);
        assertEquals("iot", ((Map<?, ?>) ((List<?>) page.get("items")).get(0)).get("domain"), "IoT leads the default order");

        // Regression: (page - 1) * size + size overflowed int and subList threw (HTTP 500).
        var farPage = get("/catalogue/projects?page=2147484&pageSize=1000", null);
        assertEquals(200, farPage.statusCode(), farPage.body());
        assertTrue(((List<?>) obj(farPage.body()).get("items")).isEmpty());
        // Regression: client errors reached the catch-all handler and came back as 500 (logged as server errors).
        assertEquals(400, get("/catalogue/projects?page=abc", null).statusCode());
        assertEquals(404, get("/catalogue/no-such-route/at-all", null).statusCode());

        // Legacy lists name projects, so they are locked too; the single-project teaser stays public.
        assertEquals(403, get("/projects", null).statusCode());
        assertEquals(403, get("/projects/" + DETAILED + "/related", null).statusCode());
        var legacy = get("/projects/" + DETAILED, null);
        assertEquals(200, legacy.statusCode());
        assertFalse(legacy.body().contains("\"features\""), "the legacy public endpoint is teaser-only too");

        // One project page: title plus a one-line summary, for search engines and visitors from a search result.
        Map<String, Object> teaser = obj(get("/catalogue/projects/" + DETAILED, null).body());
        assertNotNull(teaser.get("title"));
        String summary = String.valueOf(teaser.get("abstract"));
        assertTrue(summary.length() <= 181 && !summary.contains(". "), "public summary is one sentence: " + summary);

        List<?> sitemap = json.readValue(get("/catalogue/sitemap", null).body(), List.class);
        assertTrue(sitemap.size() >= 688);
        assertFalse(String.valueOf(sitemap.get(0)).contains("title"));

        Map<?, ?> iot = ((List<Map<String, Object>>) (List<?>) json.readValue(get("/catalogue/domains", null).body(), List.class)).stream()
            .filter(d -> "iot".equals(d.get("slug"))).findFirst().orElseThrow();
        assertTrue(((Number) iot.get("count")).intValue() >= 200);
    }

    static String unlock(String domain, String name, String mobile) {
        return "{\"domain\":\"" + domain + "\",\"name\":\"" + name + "\",\"mobile\":\"" + mobile + "\",\"course\":\"BE Computer\",\"consent\":true,\"elapsedMs\":4000,\"sourcePath\":\"/projects?track=" + domain + "\"}";
    }

    @Test void oneShortFormUnlocksEveryDomainAndEveryProject() throws Exception {
        assertEquals(403, post("/leads/catalogue", unlock("iot", "Neha Joshi", "9822001122"), null, null).statusCode(), "CSRF protection applies");
        Csrf c = csrf();
        var bad = post("/leads/catalogue", "{\"domain\":\"astrology\",\"name\":\"N\",\"mobile\":\"12\",\"consent\":false,\"elapsedMs\":4000}", c, null);
        assertEquals(400, bad.statusCode());
        Map<?, ?> errors = (Map<?, ?>) obj(bad.body()).get("fieldErrors");
        assertTrue(errors.containsKey("domain") && errors.containsKey("name") && errors.containsKey("mobile") && errors.containsKey("consent"));
        assertEquals(0, count("SELECT COUNT(*) FROM leads"), "nothing is stored, and nothing unlocked, when validation fails");

        var ok = post("/leads/catalogue", unlock("iot", "Neha Joshi", "9822001122"), c, null);
        assertEquals(201, ok.statusCode(), ok.body());
        assertEquals(true, obj(ok.body()).get("unlocked"));
        String lead = cookie(ok, "tps_lead");
        assertFalse(lead.isEmpty());
        assertEquals(1, count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CATALOGUE' AND domain = 'iot' AND project_id IS NULL AND source_path = '/projects?track=iot'"));

        // Every domain is now readable from this browser.
        Map<String, Object> page = obj(get("/catalogue/projects?pageSize=1000", lead).body());
        assertEquals(false, page.get("locked"));
        Map<?, ?> first = (Map<?, ?>) ((List<?>) page.get("items")).get(0);
        assertNotNull(first.get("title")); assertNotNull(first.get("slug"));
        Map<String, Object> search = obj(get("/catalogue/projects?q=stock%20price%20prediction", lead).body());
        assertEquals("stock-price-prediction-lstm", ((Map<?, ?>) ((List<?>) search.get("items")).get(0)).get("slug"), "search ranks by relevance, not IoT preference");
        assertEquals(200, get("/projects?pageSize=5", lead).statusCode());

        // Every project's full details, not only one domain. Views are not recorded until the student agrees separately.
        assertEquals(200, get("/catalogue/projects/" + DETAILED + "/details", lead).statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM project_views"), "browsing is not linked to the lead without separate permission");
        assertEquals(403, post("/leads/activity", "{\"share\":true}", csrf(), null).statusCode(), "only the lead themselves can opt in");
        var optIn = post("/leads/activity", "{\"share\":true}", csrf(), lead);
        assertEquals(200, optIn.statusCode(), optIn.body());
        assertEquals(true, obj(get("/leads/me", lead).body()).get("shareActivity"));
        assertEquals(200, get("/catalogue/projects/" + DETAILED + "/details", lead).statusCode());
        assertEquals(200, get("/catalogue/projects/" + OTHER + "/details", lead).statusCode(), "an IoT unlock opens AI projects too");
        assertEquals(200, get("/catalogue/projects/" + OTHER + "/details", lead).statusCode());
        assertEquals(2, count("SELECT COUNT(*) FROM project_views"));
        assertEquals(2, count("SELECT view_count FROM project_views v JOIN projects p ON p.id = v.project_id WHERE p.slug = ?", OTHER));

        // Unlocking again from the same domain within 24 hours updates rather than duplicates.
        assertEquals(201, post("/leads/catalogue", unlock("iot", "Neha Joshi", "9822001122"), csrf(), lead).statusCode());
        assertEquals(1, count("SELECT COUNT(*) FROM project_interests"));
        assertEquals(1, count("SELECT COUNT(*) FROM leads"));

        // Admin sees the unlock, the domain it came from and what the lead opened.
        String[] admin = login();
        Map<String, Object> stats = obj(get("/admin/leads/stats", admin[0]).body());
        assertEquals(1, ((Number) stats.get("catalogueUnlocks")).intValue());
        assertEquals(1, ((Number) stats.get("leadsWhoViewed")).intValue());
        assertFalse(((List<?>) stats.get("topViewed")).isEmpty());
        Map<String, Object> list = obj(get("/admin/leads?kind=catalogue", admin[0]).body());
        assertEquals(1, ((Number) list.get("total")).intValue());
        Map<?, ?> row = (Map<?, ?>) ((List<?>) list.get("items")).get(0);
        assertEquals("CATALOGUE", row.get("kinds"));
        assertEquals("iot", row.get("domains"));
        assertEquals(2, ((Number) row.get("viewed")).intValue());
        Map<String, Object> detail = obj(get("/admin/leads/" + row.get("id"), admin[0]).body());
        assertEquals(2, ((List<?>) detail.get("views")).size());

        // "Not you?" locks the catalogue again for this browser; the stored lead stays.
        assertEquals(200, post("/leads/forget", "{}", csrf(), lead).statusCode());
        assertEquals(true, obj(get("/catalogue/projects?pageSize=5", lead).body()).get("locked"));
        assertEquals(403, get("/catalogue/projects/" + DETAILED + "/details", lead).statusCode());
        assertEquals(1, count("SELECT COUNT(*) FROM leads"));
    }

    // ------------------------------------------------------------------ the gate

    @Test void fullDetailsRequireAStoredSubmission() throws Exception {
        assertEquals(403, get("/catalogue/projects/" + DETAILED + "/details", null).statusCode());
        assertEquals(403, get("/catalogue/projects/" + DETAILED + "/details", "tps_lead=forged-token-value-that-is-long-enough").statusCode());

        // CSRF protection applies.
        assertEquals(403, post("/leads/interest", interest(DETAILED, "Asha Patil", "9876543210"), null, null).statusCode());

        Csrf c = csrf();
        var bad = post("/leads/interest", "{\"projectSlug\":\"" + DETAILED + "\",\"name\":\"1\",\"mobile\":\"12345\",\"consent\":false}", c, null);
        assertEquals(400, bad.statusCode());
        Map<?, ?> errors = (Map<?, ?>) obj(bad.body()).get("fieldErrors");
        assertTrue(errors.containsKey("name") && errors.containsKey("mobile") && errors.containsKey("course") && errors.containsKey("consent"));
        assertEquals(0, count("SELECT COUNT(*) FROM leads"));

        var ok = post("/leads/interest", interest(DETAILED, "Asha Patil", "98765 43210"), c, null);
        assertEquals(201, ok.statusCode(), ok.body());
        String lead = cookie(ok, "tps_lead");
        assertFalse(lead.isEmpty());
        assertTrue(ok.headers().allValues("Set-Cookie").stream().anyMatch(v -> v.startsWith("tps_lead=") && v.contains("HttpOnly")));
        assertEquals(1, count("SELECT COUNT(*) FROM leads WHERE mobile = '+919876543210'"));
        assertEquals(1, count("SELECT COUNT(*) FROM project_interests i JOIN projects p ON p.id = i.project_id WHERE p.slug = ?", DETAILED));
        assertEquals(1, count("SELECT COUNT(*) FROM project_interests WHERE JSON_EXTRACT(submission_json, '$.consent.given') = true AND JSON_UNQUOTE(JSON_EXTRACT(submission_json, '$.consent.notice')) = 'contact-about-this-enquiry/v1'"),
            "every submission records the consent it was given under");
        assertEquals(0, count("SELECT COUNT(*) FROM lead_sessions WHERE token_hash = ?", lead.substring("tps_lead=".length())), "only a hash of the token is stored");

        var details = get("/catalogue/projects/" + DETAILED + "/details", lead);
        assertEquals(200, details.statusCode());
        assertTrue(details.body().contains("\"features\"") && details.body().contains("Soil moisture monitoring"));
        assertEquals(200, get("/catalogue/projects/" + OTHER + "/details", lead).statusCode(), "one submission unlocks every project");

        Map<String, Object> me = obj(get("/leads/me", lead).body());
        assertEquals(true, me.get("known"));
        assertEquals("Asha Patil", ((Map<?, ?>) me.get("prefill")).get("name"));
        assertTrue(((List<?>) me.get("enquired")).contains(DETAILED));
        assertEquals("catalogue", me.get("access"));

        // A second project from the same browser: one lead, two interests.
        assertEquals(201, post("/leads/interest", interest(OTHER, "Asha Patil", "9876543210"), csrf(), lead).statusCode());
        assertEquals(1, count("SELECT COUNT(*) FROM leads"));
        assertEquals(2, count("SELECT COUNT(*) FROM project_interests"));
        assertEquals(200, get("/catalogue/projects/" + OTHER + "/details", lead).statusCode());

        // Someone else typing the same mobile number cannot rename the lead or read the first browser's prefill.
        var other = post("/leads/interest", interest(DETAILED, "Someone Else", "+91 98765 43210"), csrf(), null);
        assertEquals(201, other.statusCode());
        assertEquals("Asha Patil", jdbc.queryForObject("SELECT full_name FROM leads", String.class));
        Map<String, Object> otherMe = obj(get("/leads/me", cookie(other, "tps_lead")).body());
        assertEquals("Someone Else", ((Map<?, ?>) otherMe.get("prefill")).get("name"));
        assertFalse(((List<?>) otherMe.get("enquired")).contains(OTHER), "a known mobile number must not reveal that person's enquiry history");
        assertTrue(((List<?>) obj(get("/leads/me", lead).body()).get("enquired")).contains(OTHER), "the original browser still sees its own enquiries");
        assertEquals(2, count("SELECT COUNT(*) FROM project_interests"), "a repeat within 24 hours updates rather than duplicates");

        // Honeypot and "forget this device".
        assertEquals(400, post("/leads/interest", interest(DETAILED, "Bot Name", "9876500001").replace("}", ",\"website\":\"x\"}"), csrf(), null).statusCode());
        var forget = post("/leads/forget", "{}", csrf(), lead);
        assertEquals(200, forget.statusCode());
        assertEquals(403, get("/catalogue/projects/" + DETAILED + "/details", lead).statusCode());
    }

    @Test void customisationWizardRecommendsRealRecordsAndStoresTheRequest() throws Exception {
        String ask = "{\"domain\":\"iot\",\"technologies\":[\"Arduino\",\"GSM\"],\"requirements\":\"health monitoring with SMS alerts\"}";
        var locked = post("/catalogue/recommend", ask, csrf(), null);
        assertEquals(200, locked.statusCode());
        assertEquals(true, obj(locked.body()).get("locked"));
        List<?> blind = (List<?>) obj(locked.body()).get("items");
        assertTrue(blind.size() >= 3);
        assertNull(((Map<?, ?>) blind.get(0)).get("slug"), "matches are not named before the visitor's details are stored");
        assertNull(((Map<?, ?>) blind.get(0)).get("title"));
        assertFalse(((List<?>) ((Map<?, ?>) blind.get(0)).get("reasons")).isEmpty());

        var sent = post("/leads/custom", "{\"name\":\"Ravi Kumar\",\"mobile\":\"9123456780\",\"course\":\"Diploma E&TC\",\"consent\":true,\"elapsedMs\":9000,"
            + "\"answers\":{\"domain\":\"iot\",\"projectType\":\"modify\",\"technologies\":[\"Arduino\",\"GSM\"],\"requirements\":\"health monitoring with SMS alerts\"}}", csrf(), null);
        assertEquals(201, sent.statusCode(), sent.body());
        assertEquals(1, count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CUSTOM' AND domain = 'iot' AND requirements LIKE '%SMS%' AND JSON_EXTRACT(submission_json, '$.consent.given') = true"));
        String lead = cookie(sent, "tps_lead");

        var rec = post("/catalogue/recommend", ask, csrf(), lead);
        List<?> items = (List<?>) obj(rec.body()).get("items");
        Map<?, ?> first = (Map<?, ?>) items.get(0);
        assertNotNull(jdbc.queryForObject("SELECT id FROM projects WHERE slug = ?", Long.class, first.get("slug")), "recommendations are database records");
        assertEquals(200, get("/catalogue/projects/" + first.get("slug") + "/details", lead).statusCode());
    }

    // ------------------------------------------------------------------ admin

    @Test void adminCanSearchUpdateAndExportLeadsAndAnonymousCannot() throws Exception {
        assertEquals(201, post("/leads/interest", interest(DETAILED, "Asha Patil", "9876543210"), csrf(), null).statusCode());
        assertEquals(401, get("/admin/leads", null).statusCode());
        assertEquals(401, get("/admin/leads/export.csv", null).statusCode());

        String[] admin = login();
        Map<String, Object> stats = obj(get("/admin/leads/stats", admin[0]).body());
        assertEquals(1, ((Number) stats.get("totalLeads")).intValue());
        assertEquals(1, ((Number) stats.get("iotEnquiries")).intValue());

        // Regression: a large page number overflowed the int OFFSET (negative OFFSET -> SQL error -> 500).
        assertEquals(200, get("/admin/leads?page=2147483647&pageSize=100", admin[0]).statusCode());
        assertEquals(200, get("/admin/catalogue/projects?page=2147483647&pageSize=100", admin[0]).statusCode());

        Map<String, Object> list = obj(get("/admin/leads?q=98765", admin[0]).body());
        assertEquals(1, ((Number) list.get("total")).intValue());
        long leadId = ((Number) ((Map<?, ?>) ((List<?>) list.get("items")).get(0)).get("id")).longValue();
        Map<String, Object> detail = obj(get("/admin/leads/" + leadId, admin[0]).body());
        Map<?, ?> interest = (Map<?, ?>) ((List<?>) detail.get("interests")).get(0);
        assertNotNull(interest.get("submission"));

        var patch = req("/admin/leads/interests/" + interest.get("id")).header("Content-Type", "application/json").header("Cookie", admin[0]).header("X-XSRF-TOKEN", admin[1])
            .method("PATCH", HttpRequest.BodyPublishers.ofString("{\"status\":\"CONTACTED\",\"note\":\"Called on WhatsApp\",\"internalNotes\":\"Wants GSM add-on\"}"));
        assertEquals(200, send(patch).statusCode());
        assertEquals(2, count("SELECT COUNT(*) FROM enquiry_status_history WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", interest.get("id")));
        assertEquals(0, ((Number) obj(get("/admin/leads?status=NEW", admin[0]).body()).get("total")).intValue());

        var csv = get("/admin/leads/export.csv?status=CONTACTED", admin[0]);
        assertEquals(200, csv.statusCode());
        assertTrue(csv.body().contains(String.valueOf(interest.get("referenceId"))));
        assertTrue(count("SELECT COUNT(*) FROM audit_logs WHERE action = 'EXPORT' AND resource_type = 'LEAD'") >= 1);
    }
}
