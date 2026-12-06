package com.projectsolution.integration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.http.HttpRequest;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

class MysqlMigrationTest extends MysqlTestSupport {
    @Autowired JdbcTemplate jdbc;

    @Test void flywayCreatesCoreAndAnalyticsTablesAndBootstrapAdmin() {
        for (String table : new String[] { "projects", "enquiries", "analytics_events", "visitors", "visitor_sessions", "page_views", "visitor_events", "lead_sessions", "project_interests", "project_views" })
            assertEquals(1, jdbc.queryForObject("select count(*) from information_schema.tables where table_schema = database() and table_name = ?", Integer.class, table), table);
        assertEquals(1, jdbc.queryForObject("select count(*) from admin_users where username = ?", Integer.class, ADMIN));
        assertEquals(5, jdbc.queryForObject("select count(*) from information_schema.referential_constraints where constraint_schema = database() and table_name in ('visitor_sessions','page_views','visitor_events')", Integer.class));
    }

    @Test void sessionTimeZoneIsUtcSoDatabaseDefaultsMatchJavaInstants() {
        assertEquals("+00:00", jdbc.queryForObject("select @@session.time_zone", String.class));
    }

    @Test void csrfLoginProtectsAdminEndpointsAndLogoutEndsSession() throws Exception {
        var csrf = send(req("/auth/csrf").GET());
        assertEquals(200, csrf.statusCode());
        var tokenMatch = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(csrf.body());
        assertTrue(tokenMatch.find());
        String token = tokenMatch.group(1), csrfCookie = cookie(csrf, "XSRF-TOKEN");
        assertEquals(401, send(req("/admin/overview").GET()).statusCode());
        var login = send(req("/auth/login").header("Content-Type", "application/json").header("Cookie", csrfCookie).header("X-XSRF-TOKEN", token)
            .POST(HttpRequest.BodyPublishers.ofString("{\"username\":\"" + ADMIN + "\",\"password\":\"" + ADMIN_PASSWORD + "\"}")));
        assertEquals(200, login.statusCode());
        String sessionCookie = cookie(login, "JSESSIONID");
        assertEquals(200, send(req("/admin/overview").header("Cookie", sessionCookie).GET()).statusCode());
        var logout = send(req("/auth/logout").header("Cookie", csrfCookie + "; " + sessionCookie).header("X-XSRF-TOKEN", token).POST(HttpRequest.BodyPublishers.noBody()));
        assertEquals(200, logout.statusCode());
        assertEquals(401, send(req("/auth/me").header("Cookie", sessionCookie).GET()).statusCode());
    }

    @Test void stateChangingPublicFormsStillRequireCsrf() throws Exception {
        var res = send(req("/enquiries").header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString("{\"name\":\"A\",\"email\":\"a@example.com\",\"mobile\":\"9876543210\",\"description\":\"I need a final year project\",\"consentGiven\":true}")));
        assertEquals(403, res.statusCode());
    }
}
