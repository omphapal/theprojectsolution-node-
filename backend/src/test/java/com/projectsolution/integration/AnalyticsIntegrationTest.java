package com.projectsolution.integration;

import static org.junit.jupiter.api.Assertions.*;

import com.projectsolution.common.RateLimitFilter;
import java.net.http.HttpRequest;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

class AnalyticsIntegrationTest extends MysqlTestSupport {
    static final String MOBILE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
    static final String DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";

    @Autowired JdbcTemplate jdbc;
    @Autowired RateLimitFilter rateLimit;
    @Autowired JsonMapper json;

    @BeforeEach void clean() {
        rateLimit.reset();
        jdbc.update("DELETE FROM visitors"); // cascades to sessions, page views and events
    }

    private int post(String ua, String body, String... headers) throws Exception {
        var b = req("/analytics/events").header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body));
        if (ua != null) b.header("User-Agent", ua);
        for (int i = 0; i < headers.length; i += 2) b.header(headers[i], headers[i + 1]);
        return send(b).statusCode();
    }

    private static String hit(String type, String visitor, String session, String path, String extra) {
        return "{\"type\":\"" + type + "\",\"visitorId\":\"" + visitor + "\",\"sessionId\":\"" + session + "\",\"path\":\"" + path + "\"" + (extra == null ? "" : "," + extra) + "}";
    }

    private long count(String sql, Object... args) { return jdbc.queryForObject(sql, Long.class, args); }

    @Test void recordsVisitorSessionPageViewsEngagementAndConversions() throws Exception {
        String v = UUID.randomUUID().toString(), s = UUID.randomUUID().toString();
        // Landing from Google with a campaign, from India (edge header), on a phone. No CSRF token is needed for the beacon.
        assertEquals(202, post(MOBILE, hit("page_view", v, s, "/projects?x=1", "\"referrer\":\"https://www.google.com/\",\"utmSource\":\"instagram\",\"utmMedium\":\"paid_social\",\"utmCampaign\":\"admissions-2026\""), "CF-IPCountry", "IN"));
        assertEquals(202, post(MOBILE, hit("page_view", v, s, "/projects", null))); // duplicate within the window is ignored
        assertEquals(202, post(MOBILE, hit("page_view", v, s, "/projects/smart-irrigation-system", null)));
        assertEquals(202, post(MOBILE, hit("engagement", v, s, "/projects/smart-irrigation-system", "\"seconds\":42")));
        assertEquals(202, post(MOBILE, hit("event", v, s, "/projects/smart-irrigation-system", "\"name\":\"whatsapp_click\",\"label\":\"project\"")));
        assertEquals(202, post(MOBILE, hit("event", v, s, "/finder", "\"name\":\"finder_complete\"")));

        assertEquals(1, count("SELECT COUNT(*) FROM visitors"));
        Map<String, Object> session = jdbc.queryForMap("SELECT * FROM visitor_sessions");
        assertEquals("/projects", session.get("landing_path"));
        assertEquals("/projects/smart-irrigation-system", session.get("exit_path"));
        assertEquals("social", session.get("source"));
        assertEquals("google.com", session.get("referrer_host"));
        assertEquals("admissions-2026", session.get("utm_campaign"));
        assertEquals("mobile", session.get("device_type"));
        assertEquals("Chrome", session.get("browser"));
        assertEquals("Android", session.get("os"));
        assertEquals("IN", session.get("country"));
        assertEquals(2, ((Number) session.get("page_views")).intValue());
        assertEquals(2, ((Number) session.get("event_count")).intValue());
        assertEquals(42, ((Number) session.get("engaged_seconds")).intValue());
        assertEquals(42L, count("SELECT engaged_seconds FROM page_views WHERE path = '/projects/smart-irrigation-system'"));
        assertEquals(1, count("SELECT COUNT(*) FROM visitor_events WHERE is_conversion = TRUE AND event_name = 'whatsapp_click'"));

        // Raw browser IDs are never stored; only keyed digests.
        assertEquals(0, count("SELECT COUNT(*) FROM visitors WHERE visitor_key = ?", v));
        assertEquals(0, count("SELECT COUNT(*) FROM visitor_sessions WHERE session_key = ?", s));
        assertEquals(64, count("SELECT CHAR_LENGTH(visitor_key) FROM visitors"));

        // A second session by the same browser is a returning visit.
        String s2 = UUID.randomUUID().toString();
        assertEquals(202, post(DESKTOP, hit("page_view", v, s2, "/", null)));
        assertEquals(1, count("SELECT COUNT(*) FROM visitors"));
        assertEquals(2, count("SELECT session_count FROM visitors"));
        assertTrue(jdbc.queryForObject("SELECT is_returning FROM visitor_sessions WHERE landing_path = '/'", Boolean.class));
    }

    @Test void rejectsInvalidInputAndDropsBotsSilently() throws Exception {
        String v = UUID.randomUUID().toString(), s = UUID.randomUUID().toString();
        assertEquals(400, post(MOBILE, hit("page_view", v, s, "//evil.example", null)));
        assertEquals(400, post(MOBILE, hit("page_view", v, s, "https://evil.example/", null)));
        assertEquals(400, post(MOBILE, hit("event", v, s, "/", "\"name\":\"drop_tables\"")));
        assertEquals(400, post(MOBILE, hit("engagement", v, s, "/", "\"seconds\":99999")));
        assertEquals(400, post(MOBILE, hit("signup", v, s, "/", null)));
        assertEquals(400, post(MOBILE, hit("page_view", "short", s, "/", null)));
        assertEquals(400, post(MOBILE, "not json"));
        assertEquals(202, post("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", hit("page_view", v, s, "/", null)));
        assertEquals(202, post(null, hit("page_view", v, s, "/", null)));
        assertEquals(202, post(MOBILE, hit("page_view", v, s, "/admin/analytics", null)));
        assertEquals(0, count("SELECT COUNT(*) FROM visitors"));
    }

    @Test void summaryIsAdminOnlyAndAggregatesRealRows() throws Exception {
        for (int i = 0; i < 3; i++) {
            String v = UUID.randomUUID().toString(), s = UUID.randomUUID().toString();
            post(i == 0 ? DESKTOP : MOBILE, hit("page_view", v, s, "/", i == 2 ? "\"referrer\":\"https://www.google.com/\"" : null));
            post(MOBILE, hit("page_view", v, s, "/projects", null));
            if (i == 0) post(DESKTOP, hit("event", v, s, "/projects", "\"name\":\"enquiry_submit\""));
        }
        assertEquals(401, send(req("/admin/analytics/summary").GET()).statusCode());
        String[] auth = login();
        var res = send(req("/admin/analytics/summary?days=30").header("Cookie", auth[0]).GET());
        assertEquals(200, res.statusCode(), res.body());
        Map<?, ?> body = json.readValue(res.body(), Map.class);
        Map<?, ?> totals = (Map<?, ?>) body.get("totals");
        assertEquals(3, ((Number) totals.get("visitors")).intValue());
        assertEquals(3, ((Number) totals.get("newVisitors")).intValue());
        assertEquals(3, ((Number) totals.get("sessions")).intValue());
        assertEquals(6, ((Number) totals.get("pageViews")).intValue());
        assertEquals(2.0, ((Number) totals.get("pagesPerSession")).doubleValue());
        assertEquals(1, ((Number) totals.get("conversions")).intValue());
        assertEquals(33.3, ((Number) totals.get("conversionRate")).doubleValue());
        assertEquals(0.0, ((Number) totals.get("bounceRate")).doubleValue());
        assertEquals(3, ((Number) ((Map<?, ?>) body.get("periods")).get("today")).intValue());
        var series = (java.util.List<?>) body.get("series");
        assertEquals(31, series.size(), "one bucket per day including today, gaps filled");
        assertEquals(3, ((Number) ((Map<?, ?>) series.get(series.size() - 1)).get("visitors")).intValue());
        assertTrue(res.body().contains("\"label\":\"search\""));
        assertTrue(res.body().contains("\"label\":\"mobile\""));
        assertTrue(res.body().contains("\"label\":\"enquiry_submit\""));
        assertFalse(res.body().contains("visitor_key"));
        assertEquals(400, send(req("/admin/analytics/summary?days=3").header("Cookie", auth[0]).GET()).statusCode());

        var live = send(req("/admin/analytics/live").header("Cookie", auth[0]).GET());
        assertEquals(200, live.statusCode());
        assertTrue(live.body().contains("\"activeSessions\":3"), live.body());
    }

    @Test void loginIsRateLimitedPerClient() throws Exception {
        String[] auth = null;
        int last = 0;
        for (int i = 0; i < 11; i++) {
            var r = send(req("/auth/login").header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString("{\"username\":\"x\",\"password\":\"y\"}")));
            last = r.statusCode();
        }
        assertEquals(429, last);
        rateLimit.reset();
        auth = login();
        assertNotNull(auth);
    }

    @Test void sessionExplorerFiltersAndShowsATimelineWithoutIdentities() throws Exception {
        String v1 = UUID.randomUUID().toString(), s1 = UUID.randomUUID().toString();
        String v2 = UUID.randomUUID().toString(), s2 = UUID.randomUUID().toString();
        post(MOBILE, hit("page_view", v1, s1, "/", "\"referrer\":\"https://www.google.com/\""), "CF-IPCountry", "IN");
        post(MOBILE, hit("page_view", v1, s1, "/projects", null));
        post(MOBILE, hit("event", v1, s1, "/projects", "\"name\":\"enquiry_submit\""));
        post(DESKTOP, hit("page_view", v2, s2, "/learn", null), "CF-IPCountry", "US");
        assertEquals(401, send(req("/admin/analytics/sessions").GET()).statusCode());
        String[] auth = login();
        Map<?, ?> all = json.readValue(send(req("/admin/analytics/sessions").header("Cookie", auth[0]).GET()).body(), Map.class);
        assertEquals(2, ((Number) all.get("total")).intValue());
        var mobile = send(req("/admin/analytics/sessions?device=mobile&converted=true").header("Cookie", auth[0]).GET());
        Map<?, ?> m = json.readValue(mobile.body(), Map.class);
        assertEquals(1, ((Number) m.get("total")).intValue(), mobile.body());
        Map<?, ?> row = (Map<?, ?>) ((java.util.List<?>) m.get("items")).get(0);
        assertEquals("search", row.get("source"));
        assertEquals("IN", row.get("country"));
        assertEquals(1, ((Number) row.get("conversions")).intValue());
        assertEquals(8, String.valueOf(row.get("visitor")).length(), "short pseudonymous code only");
        assertEquals(1, ((Number) ((Map<?, ?>) json.readValue(send(req("/admin/analytics/sessions?country=us").header("Cookie", auth[0]).GET()).body(), Map.class)).get("total")).intValue());
        assertEquals(400, send(req("/admin/analytics/sessions?device=fridge").header("Cookie", auth[0]).GET()).statusCode());
        assertEquals(400, send(req("/admin/analytics/sessions?from=2026-12-31&to=2026-01-01").header("Cookie", auth[0]).GET()).statusCode());

        var timeline = send(req("/admin/analytics/sessions/" + row.get("id")).header("Cookie", auth[0]).GET());
        assertEquals(200, timeline.statusCode(), timeline.body());
        Map<?, ?> t = json.readValue(timeline.body(), Map.class);
        var steps = (java.util.List<?>) t.get("steps");
        assertEquals(3, steps.size(), timeline.body());
        assertEquals("/", ((Map<?, ?>) steps.get(0)).get("path"));
        assertTrue(timeline.body().contains("enquiry_submit"));
        assertFalse(timeline.body().contains(v1), "the visitor's browser id is never returned");
        assertEquals(404, send(req("/admin/analytics/sessions/999999999").header("Cookie", auth[0]).GET()).statusCode());
    }
}
