package com.projectsolution.integration;

import static org.junit.jupiter.api.Assertions.*;
import com.projectsolution.common.RateLimitFilter;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * Who can reach the admin API, against real MySQL. This application has one signed-in role (ADMIN). Students never
 * get passwords: they are recognised by a "lead" cookie, which must never count as an admin sign-in, so the lead
 * session plays the part of an ordinary user throughout.
 */
class AdminSecurityIntegrationTest extends MysqlTestSupport {
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired RateLimitFilter rateLimit;

    @BeforeEach void reset() {
        rateLimit.reset();
        jdbc.update("DELETE FROM admin_users WHERE username <> ?", ADMIN);
        jdbc.update("UPDATE admin_users SET enabled = TRUE WHERE username = ?", ADMIN);
    }

    /** Other test classes share this database and sign in with the standard test password, so always put it back. */
    @AfterEach void restoreAdmin() {
        jdbc.update("UPDATE admin_users SET enabled = TRUE, role = 'ADMIN', password_hash = ? WHERE username = ?", new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(4).encode(ADMIN_PASSWORD), ADMIN);
        jdbc.update("DELETE FROM admin_users WHERE username <> ?", ADMIN);
    }

    @SuppressWarnings("unchecked") Map<String, Object> obj(String body) { return json.readValue(body, Map.class); }

    String[] csrf() throws Exception {
        var r = send(req("/auth/csrf").GET());
        var m = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(r.body()); assertTrue(m.find());
        return new String[] { cookie(r, "XSRF-TOKEN"), m.group(1) };
    }
    HttpResponse<String> as(String[] session, String method, String path, String body) throws Exception {
        var b = req(path);
        if (session != null) { b.header("Cookie", session[0]); if (session.length > 1 && session[1] != null) b.header("X-XSRF-TOKEN", session[1]); }
        if (body != null) b.header("Content-Type", "application/json");
        return send(b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body)));
    }
    String[] signIn(String username, String password) throws Exception {
        String[] c = csrf();
        var r = as(c, "POST", "/auth/login", "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}");
        assertEquals(200, r.statusCode(), r.body());
        return new String[] { c[0] + "; " + cookie(r, "JSESSIONID"), c[1] };
    }
    /** A student session: unlocks the catalogue, which issues the tps_lead cookie. */
    String[] student(String name, String mobile) throws Exception {
        String[] c = csrf();
        var r = as(c, "POST", "/leads/catalogue", CatalogueAndLeadIntegrationTest.unlock("iot", name, mobile));
        assertEquals(201, r.statusCode(), r.body());
        String lead = cookie(r, "tps_lead"); assertFalse(lead.isEmpty());
        return new String[] { c[0] + "; " + lead, c[1] };
    }
    long count(String sql, Object... a) { return jdbc.queryForObject(sql, Long.class, a); }

    @Test void visitorsAndStudentsAreKeptOutOfTheAdminApi() throws Exception {
        // 1–2. Unauthenticated: every admin read and export answers 401, never data.
        for (String path : List.of("/admin/accounts", "/admin/dashboard", "/admin/enquiries", "/admin/custom-requests/export.csv", "/admin/audit-logs"))
            assertEquals(401, as(null, "GET", path, null).statusCode(), path);
        // 3–4. A student's lead session is not an admin sign-in, for reads and for writes carrying a valid CSRF token.
        String[] asha = student("Asha Patil", "9822001122");
        assertEquals(401, as(asha, "GET", "/admin/accounts", null).statusCode());
        assertEquals(401, as(asha, "GET", "/admin/dashboard", null).statusCode());
        long admins = count("SELECT COUNT(*) FROM admin_users");
        // 5. Role escalation: no sign-up endpoint exists, and a student cannot create an administrator.
        assertEquals(401, as(asha, "POST", "/admin/accounts", "{\"email\":\"asha@example.com\",\"role\":\"ADMIN\"}").statusCode());
        assertEquals(401, as(asha, "POST", "/auth/register", "{\"username\":\"asha\",\"password\":\"a-very-long-password-1\",\"role\":\"ADMIN\"}").statusCode());
        assertEquals(admins, count("SELECT COUNT(*) FROM admin_users"), "no account was created");
        // 6. One student cannot see another student's details.
        String[] ravi = student("Ravi Kulkarni", "9822003344");
        String raviMe = as(ravi, "GET", "/leads/me", null).body();
        assertTrue(raviMe.contains("Ravi"), raviMe);
        assertFalse(raviMe.contains("Asha"), raviMe);
        assertEquals(401, as(ravi, "GET", "/admin/leads", null).statusCode());
        // 13. Published projects stay public: the name-free catalogue for everyone, full listings once a student unlocks them.
        assertEquals(200, as(null, "GET", "/catalogue/projects?pageSize=5", null).statusCode());
        assertEquals(403, as(null, "GET", "/projects?pageSize=5", null).statusCode(), "names stay behind the free unlock form");
        assertEquals(200, as(ravi, "GET", "/projects?pageSize=5", null).statusCode());
    }

    @Test void expiredSessionsAndMissingCsrfAreRefused() throws Exception {
        // 7. A session id the server does not know (expired, or made up) gets 401.
        assertEquals(401, as(new String[] { "JSESSIONID=0123456789ABCDEF0123456789ABCDEF" }, "GET", "/admin/dashboard", null).statusCode());
        // A signed-in admin write without the CSRF token is refused (403), so another site cannot act for the admin.
        String[] admin = signIn(ADMIN, ADMIN_PASSWORD);
        assertEquals(403, as(new String[] { admin[0], null }, "POST", "/admin/notes", "{\"subjectType\":\"ENQUIRY\",\"subjectId\":1,\"body\":\"csrf-test\"}").statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM admin_notes WHERE body = 'csrf-test'"));
    }

    @Test void adminSignsInWorksWithRealDataAndLosesAccessAfterSigningOut() throws Exception {
        // Failed sign-ins are audited by username only; the password never reaches the audit log.
        String[] c = csrf();
        assertEquals(401, as(c, "POST", "/auth/login", "{\"username\":\"" + ADMIN + "\",\"password\":\"wrong-password-value\"}").statusCode());
        assertTrue(count("SELECT COUNT(*) FROM audit_logs WHERE action = 'LOGIN_FAILED' AND resource_id = ?", ADMIN) > 0);
        assertEquals(0, count("SELECT COUNT(*) FROM audit_logs WHERE resource_id LIKE '%wrong-password%'"));

        // 8. Sign in; the session reports the ADMIN role and the sign-in time is stored.
        String[] admin = signIn(ADMIN, ADMIN_PASSWORD);
        Map<String, Object> me = obj(as(admin, "GET", "/auth/me", null).body());
        assertTrue(((List<?>) me.get("roles")).contains("ROLE_ADMIN"), String.valueOf(me.get("roles")));
        assertEquals(1, count("SELECT COUNT(*) FROM admin_users WHERE username = ? AND last_login_at IS NOT NULL", ADMIN));

        // 9. Real database records, and no password hashes in the response.
        var dashboard = as(admin, "GET", "/admin/dashboard", null);
        assertEquals(200, dashboard.statusCode());
        assertFalse(dashboard.body().contains("$2a$"), "hashes never leave the server");

        // 10. Update a project.
        var created = as(admin, "POST", "/admin/projects", "{\"title\":\"Security test project\",\"slug\":\"security-test-project\",\"abstract\":\"First\"}");
        assertEquals(201, created.statusCode(), created.body());
        long id = ((Number) obj(created.body()).get("id")).longValue();
        var updated = as(admin, "PUT", "/admin/projects/" + id, "{\"title\":\"Security test project v2\",\"slug\":\"security-test-project\",\"abstract\":\"Second\"}");
        assertEquals(200, updated.statusCode(), updated.body());
        assertEquals("Security test project v2", jdbc.queryForObject("SELECT title FROM projects WHERE id = ?", String.class, id));

        // 11. Update an enquiry's status.
        jdbc.update("INSERT INTO enquiries (reference_id, name, email, mobile, message, consent_given) VALUES ('TPS-SECTEST', 'A B', 'a@b.co', '9876543210', 'hello', TRUE)");
        long enquiry = count("SELECT id FROM enquiries WHERE reference_id = 'TPS-SECTEST'");
        assertEquals(200, as(admin, "PATCH", "/admin/enquiries/" + enquiry + "/status", "{\"status\":\"RESPONDED\"}").statusCode());
        assertEquals("RESPONDED", jdbc.queryForObject("SELECT status FROM enquiries WHERE id = ?", String.class, enquiry));

        // 12. Sign out: the same cookies no longer open anything.
        assertEquals(200, as(admin, "POST", "/auth/logout", null).statusCode());
        assertEquals(401, as(admin, "GET", "/admin/dashboard", null).statusCode());
        assertEquals(401, as(admin, "GET", "/auth/me", null).statusCode());

        jdbc.update("DELETE FROM enquiries WHERE id = ?", enquiry);
        jdbc.update("DELETE FROM projects WHERE id = ?", id);
    }

    @Test void passwordAccountsKeepWorkingButCannotManageGoogleAccounts() throws Exception {
        // The original password administrator has the ADMIN role: full website management, but not the allowlist.
        String[] admin = signIn(ADMIN, ADMIN_PASSWORD);
        Map<String, Object> me = obj(as(admin, "GET", "/auth/me", null).body());
        assertEquals("ADMIN", me.get("role"));
        assertEquals(true, me.get("passwordAccount"));
        assertEquals(200, as(admin, "GET", "/admin/dashboard", null).statusCode());
        assertEquals(200, as(admin, "GET", "/admin/developer/status", null).statusCode());
        var accounts = as(admin, "GET", "/admin/accounts", null);
        assertEquals(403, accounts.statusCode());
        assertTrue(accounts.body().contains("does not have permission"), accounts.body());
        long before = count("SELECT COUNT(*) FROM admin_users");
        assertEquals(403, as(admin, "POST", "/admin/accounts", "{\"email\":\"me-too@example.com\",\"role\":\"ADMIN\"}").statusCode(), "no self-service escalation");
        assertEquals(before, count("SELECT COUNT(*) FROM admin_users"));

        // A Google-only account has no password, so the password form can never open it.
        jdbc.update("INSERT INTO admin_users (username, display_name, enabled, email, role) VALUES ('google-only@example.com', 'G', TRUE, 'google-only@example.com', 'ADMIN')");
        String[] c = csrf();
        assertEquals(401, as(c, "POST", "/auth/login", "{\"username\":\"google-only@example.com\",\"password\":\"anything-at-all-123\"}").statusCode());

        // Own password change needs the current password and is audited.
        assertEquals(400, as(admin, "POST", "/admin/account/password", "{\"currentPassword\":\"not-it\",\"newPassword\":\"another-long-password-2\"}").statusCode());
        assertEquals(400, as(admin, "POST", "/admin/account/password", "{\"currentPassword\":\"" + ADMIN_PASSWORD + "\",\"newPassword\":\"short\"}").statusCode());
        assertEquals(200, as(admin, "POST", "/admin/account/password", "{\"currentPassword\":\"" + ADMIN_PASSWORD + "\",\"newPassword\":\"another-long-password-2\"}").statusCode());
        signIn(ADMIN, "another-long-password-2");
        assertTrue(count("SELECT COUNT(*) FROM audit_logs WHERE action = 'PASSWORD_CHANGE' AND resource_id = ?", ADMIN) > 0);

        // Disabling the account (here directly in the database) ends its open session on the next request.
        jdbc.update("UPDATE admin_users SET enabled = FALSE WHERE username = ?", ADMIN);
        assertEquals(401, as(admin, "GET", "/admin/dashboard", null).statusCode());
    }

    @Test void securityOverviewIsForAdminsAndDevelopersOnlySeeCounts() throws Exception {
        assertEquals(401, as(null, "GET", "/admin/security/overview", null).statusCode());
        String[] admin = signIn(ADMIN, ADMIN_PASSWORD);
        // One refused request so the overview has something real to show.
        for (int i = 0; i < 11; i++) as(csrf(), "POST", "/auth/login", "{\"username\":\"nobody\",\"password\":\"wrong-password-123\"}");
        var overview = as(admin, "GET", "/admin/security/overview", null);
        assertEquals(200, overview.statusCode(), overview.body());
        Map<String, Object> body = obj(overview.body());
        for (String key : List.of("rateLimits", "recentRefused", "signIns", "signInActivity", "backup", "alerts")) assertTrue(body.containsKey(key), key);
        assertFalse(((List<?>) body.get("recentRefused")).isEmpty());
        assertFalse(overview.body().contains("127.0.0.1"), "only the masked network is shown");
        // The dashboard carries the same alerts (here: backups are not monitored in tests).
        assertTrue(as(admin, "GET", "/admin/dashboard", null).body().contains("BACKUP_NOT_CONFIGURED"));

        // The same session as a DEVELOPER (role changed by the owner): technical counts yes, security details no.
        jdbc.update("UPDATE admin_users SET role = 'DEVELOPER' WHERE username = ?", ADMIN);
        assertEquals(403, as(admin, "GET", "/admin/security/overview", null).statusCode());
        assertEquals(403, as(admin, "GET", "/admin/dashboard", null).statusCode());
        var status = as(admin, "GET", "/admin/developer/status", null);
        assertEquals(200, status.statusCode());
        Map<String, Object> dev = obj(status.body());
        assertTrue(dev.containsKey("backup") && dev.containsKey("disk") && dev.containsKey("rateLimits"));
        assertFalse(status.body().contains("recentRefused") || status.body().contains("topNetworks"), status.body());
    }
}
