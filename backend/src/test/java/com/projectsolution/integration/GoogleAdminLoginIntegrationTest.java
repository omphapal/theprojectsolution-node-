package com.projectsolution.integration;

import static org.junit.jupiter.api.Assertions.*;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.projectsolution.auth.AdminBootstrap;
import com.projectsolution.common.RateLimitFilter;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.json.JsonMapper;

/**
 * Google admin sign-in end to end against real MySQL. Google itself is replaced by a local fake that behaves like it
 * where it matters: a token endpoint that returns an RS256-signed OpenID Connect ID token and a JWKS endpoint with the
 * public key, so the API's real signature, issuer, audience, expiry, nonce and email_verified checks all run.
 * The accounts here exist only in the test database.
 */
class GoogleAdminLoginIntegrationTest extends MysqlTestSupport {
    static final String CLIENT_ID = "test-client.apps.googleusercontent.com";
    static final String OWNER = "owner@example.com";
    static final String DEVELOPER = "omphapal181@gmail.com";
    static final String SITE = "https://www.theprojectsolution.in";
    static final String DENIED = SITE + "/admin/login?error=denied";

    static final RSAKey GOOGLE_KEY = key("google-key");
    static final RSAKey ATTACKER_KEY = key("google-key"); // same key id, different key
    static volatile Map<String, Object> nextClaims = Map.of();
    static volatile RSAKey signWith = GOOGLE_KEY;
    static volatile Map<String, String> lastTokenRequest = Map.of();
    static final HttpServer FAKE_GOOGLE = fakeGoogle();

    @DynamicPropertySource static void google(DynamicPropertyRegistry p) {
        String base = "http://127.0.0.1:" + FAKE_GOOGLE.getAddress().getPort();
        p.add("app.google.client-id", () -> CLIENT_ID);
        p.add("app.google.client-secret", () -> "test-client-secret");
        p.add("app.google.token-uri", () -> base + "/token");
        p.add("app.google.jwk-set-uri", () -> base + "/jwks");
        p.add("app.admin.owner-email", () -> OWNER);
        p.add("app.admin.developer-email", () -> DEVELOPER);
        p.add("app.admin.developer-enabled", () -> "false");
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired RateLimitFilter rateLimit;
    @Autowired AdminBootstrap bootstrap;

    /** Fresh allowlist each test: only the environment accounts (owner, disabled developer, password admin). */
    @BeforeEach void reset() throws Exception {
        rateLimit.reset();
        signWith = GOOGLE_KEY;
        jdbc.update("DELETE FROM admin_users WHERE username <> ?", ADMIN);
        bootstrap.run(null);
    }

    // ---------------------------------------------------------------- the twelve required scenarios

    @Test void ownerSignsInWithGoogle() throws Exception {
        // 1. The primary owner from ADMIN_OWNER_EMAIL.
        var start = send(req("/auth/google/start?next=/admin/enquiries").GET());
        assertEquals(302, start.statusCode());
        String location = start.headers().firstValue("Location").orElseThrow();
        assertTrue(location.startsWith("https://accounts.google.com/o/oauth2/v2/auth?"), location);
        Map<String, String> q = query(location);
        assertEquals(CLIENT_ID, q.get("client_id"));
        assertEquals(SITE + "/backend/auth/google/callback", q.get("redirect_uri"));
        assertEquals("code", q.get("response_type"));
        assertEquals("openid email profile", q.get("scope"));
        assertEquals("S256", q.get("code_challenge_method"));
        assertNotNull(q.get("code_challenge")); assertNotNull(q.get("state")); assertNotNull(q.get("nonce"));
        assertFalse(location.contains("test-client-secret"), "the secret never goes to the browser");

        long logins = count("SELECT COUNT(*) FROM audit_logs WHERE action = 'LOGIN_GOOGLE' AND resource_id = ?", OWNER);
        String[] owner = googleSignIn(start, OWNER, "sub-owner", c -> {}, SITE + "/admin/enquiries");
        // The code was exchanged server-side with the secret and the PKCE verifier.
        assertEquals("test-client-secret", lastTokenRequest.get("client_secret"));
        assertNotNull(lastTokenRequest.get("code_verifier"));
        Map<String, Object> me = obj(as(owner, "GET", "/auth/me", null).body());
        assertEquals("OWNER", me.get("role"));
        assertEquals(true, me.get("primaryOwner"));
        assertEquals(200, as(owner, "GET", "/admin/accounts", null).statusCode());
        assertEquals(200, as(owner, "GET", "/admin/dashboard", null).statusCode());
        assertEquals("sub-owner", jdbc.queryForObject("SELECT google_subject FROM admin_users WHERE email = ?", String.class, OWNER));
        assertEquals(1, count("SELECT COUNT(*) FROM admin_users WHERE email = ? AND last_login_at IS NOT NULL", OWNER));
        assertEquals(logins + 1, count("SELECT COUNT(*) FROM audit_logs WHERE action = 'LOGIN_GOOGLE' AND resource_id = ?", OWNER));
    }

    @Test void secondaryAdminSignsInAndCannotManageAccounts() throws Exception {
        String[] owner = signInAs(OWNER, "sub-owner");
        // 2. The owner authorizes another Google account as ADMIN; it signs in and manages the website.
        var added = as(owner, "POST", "/admin/accounts", "{\"email\":\"Helper@Example.com\",\"role\":\"ADMIN\"}");
        assertEquals(201, added.statusCode(), added.body());
        assertEquals("ADMIN", jdbc.queryForObject("SELECT role FROM admin_users WHERE email = 'helper@example.com'", String.class));
        assertEquals(OWNER, jdbc.queryForObject("SELECT added_by FROM admin_users WHERE email = 'helper@example.com'", String.class));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE action = 'ACCOUNT_ADD_ADMIN' AND resource_id = 'helper@example.com'"));
        String[] helper = signInAs("helper@example.com", "sub-helper");
        assertEquals(200, as(helper, "GET", "/admin/dashboard", null).statusCode());
        assertEquals(200, as(helper, "GET", "/admin/enquiries", null).statusCode());
        assertEquals(403, as(helper, "GET", "/admin/accounts", null).statusCode(), "only the owner manages accounts");
        long ownerId = count("SELECT id FROM admin_users WHERE email = ?", OWNER);
        assertEquals(403, as(helper, "DELETE", "/admin/accounts/" + ownerId, null).statusCode(), "an admin cannot remove the owner");
        assertEquals(403, as(helper, "POST", "/admin/accounts", "{\"email\":\"friend@example.com\",\"role\":\"ADMIN\"}").statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM admin_users WHERE email = 'friend@example.com'"));
    }

    @Test void developerIsDisabledUntilTheOwnerEnablesItAndSeesOnlyTechnicalTools() throws Exception {
        // The optional developer account exists but is disabled by default (ADMIN_DEVELOPER_ENABLED=false).
        assertEquals(0, count("SELECT COUNT(*) FROM admin_users WHERE email = ? AND enabled = TRUE", DEVELOPER));
        assertEquals("DEVELOPER", jdbc.queryForObject("SELECT role FROM admin_users WHERE email = ?", String.class, DEVELOPER));
        assertEquals(DENIED, googleCallbackLocation(DEVELOPER, "sub-dev", c -> {}));

        String[] owner = signInAs(OWNER, "sub-owner");
        long dev = count("SELECT id FROM admin_users WHERE email = ?", DEVELOPER);
        assertEquals(200, as(owner, "PATCH", "/admin/accounts/" + dev, "{\"enabled\":true}").statusCode());
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE action = 'ACCOUNT_ENABLE' AND resource_id = ?", DEVELOPER));

        // 3. The developer signs in and reaches technical tools only.
        String[] developer = signInAs(DEVELOPER, "sub-dev");
        assertEquals("DEVELOPER", obj(as(developer, "GET", "/auth/me", null).body()).get("role"));
        var status = as(developer, "GET", "/admin/developer/status", null);
        assertEquals(200, status.statusCode(), status.body());
        assertTrue(status.body().contains("\"UP\""), status.body());
        for (String path : List.of("/admin/enquiries", "/admin/leads", "/admin/custom-requests", "/admin/dashboard", "/admin/analytics/summary", "/admin/accounts", "/admin/audit-logs"))
            assertEquals(403, as(developer, "GET", path, null).statusCode(), path + " holds customer or account data");
    }

    @Test void unauthorizedAndUnverifiedGoogleAccountsAreRefused() throws Exception {
        long before = count("SELECT COUNT(*) FROM admin_users");
        // 4. A Gmail account nobody authorized.
        assertEquals(DENIED, googleCallbackLocation("stranger@gmail.com", "sub-stranger", c -> {}));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE action = 'LOGIN_DENIED' AND resource_id = 'stranger@gmail.com'"));
        // The owner's address, but Google has not verified it.
        assertEquals(DENIED, googleCallbackLocation(OWNER, "sub-owner", c -> c.put("email_verified", false)));
        assertEquals(before, count("SELECT COUNT(*) FROM admin_users"), "no account is ever created by signing in");
        assertNull(jdbc.queryForObject("SELECT google_subject FROM admin_users WHERE email = ?", String.class, OWNER));
    }

    @Test void studentsAndVisitorsCannotGetIntoTheAdminPanel() throws Exception {
        // 5. A normal user (a student with a lead session) tries the admin login with their own Google account.
        String[] c = csrf();
        var unlock = as(c, "POST", "/leads/catalogue", CatalogueAndLeadIntegrationTest.unlock("iot", "Asha Patil", "9822001122"));
        assertEquals(201, unlock.statusCode(), unlock.body());
        String[] student = { c[0] + "; " + cookie(unlock, "tps_lead"), c[1] };
        assertEquals(DENIED, googleCallbackLocation("asha.patil@gmail.com", "sub-asha", x -> {}));
        assertEquals(401, as(student, "GET", "/admin/dashboard", null).statusCode());
        assertEquals(401, as(student, "POST", "/admin/accounts", "{\"email\":\"asha.patil@gmail.com\",\"role\":\"ADMIN\"}").statusCode());
        // 6. Direct API access without signing in.
        for (String path : List.of("/admin/accounts", "/admin/dashboard", "/admin/enquiries", "/admin/developer/status", "/admin/custom-requests/export.csv"))
            assertEquals(401, as(null, "GET", path, null).statusCode(), path);
        assertEquals(0, count("SELECT COUNT(*) FROM admin_users WHERE email = 'asha.patil@gmail.com'"));
    }

    @Test void ownerManagesRolesAndRevocationTakesEffectImmediately() throws Exception {
        String[] owner = signInAs(OWNER, "sub-owner");
        assertEquals(201, as(owner, "POST", "/admin/accounts", "{\"email\":\"staff@example.com\",\"role\":\"ADMIN\"}").statusCode());
        long staff = count("SELECT id FROM admin_users WHERE email = 'staff@example.com'");
        String[] session = signInAs("staff@example.com", "sub-staff");
        assertEquals(200, as(session, "GET", "/admin/enquiries", null).statusCode());

        // 8. Role change ADMIN -> DEVELOPER applies to the already signed-in session at once.
        assertEquals(200, as(owner, "PATCH", "/admin/accounts/" + staff, "{\"role\":\"DEVELOPER\"}").statusCode());
        assertEquals("DEVELOPER", jdbc.queryForObject("SELECT role FROM admin_users WHERE id = ?", String.class, staff));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE action = 'ACCOUNT_ROLE_ADMIN_TO_DEVELOPER' AND resource_id = 'staff@example.com'"));
        assertEquals(403, as(session, "GET", "/admin/enquiries", null).statusCode());
        assertEquals(200, as(session, "GET", "/admin/developer/status", null).statusCode());
        // OWNER cannot be handed out from the panel.
        assertEquals(400, as(owner, "PATCH", "/admin/accounts/" + staff, "{\"role\":\"OWNER\"}").statusCode());
        assertEquals(400, as(owner, "POST", "/admin/accounts", "{\"email\":\"boss@example.com\",\"role\":\"OWNER\"}").statusCode());

        // 7. A disabled account cannot sign in, and its open session ends.
        assertEquals(200, as(owner, "PATCH", "/admin/accounts/" + staff, "{\"enabled\":false}").statusCode());
        assertEquals(401, as(session, "GET", "/admin/developer/status", null).statusCode());
        assertEquals(DENIED, googleCallbackLocation("staff@example.com", "sub-staff", c -> {}));
        assertEquals(200, as(owner, "PATCH", "/admin/accounts/" + staff, "{\"enabled\":true}").statusCode());
        session = signInAs("staff@example.com", "sub-staff");

        // 9. Remove: soft delete, gone from the list, row and history kept.
        assertEquals(200, as(owner, "DELETE", "/admin/accounts/" + staff, null).statusCode());
        assertEquals(1, count("SELECT COUNT(*) FROM admin_users WHERE id = ? AND removed_at IS NOT NULL AND enabled = FALSE", staff));
        assertFalse(as(owner, "GET", "/admin/accounts", null).body().contains("staff@example.com"));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE action = 'ACCOUNT_REMOVE' AND resource_id = 'staff@example.com'"));
        // 10. The revoked account's existing session no longer works, and it cannot sign in again.
        assertEquals(401, as(session, "GET", "/admin/developer/status", null).statusCode());
        assertEquals(401, as(session, "GET", "/auth/me", null).statusCode());
        assertEquals(DENIED, googleCallbackLocation("staff@example.com", "sub-staff", c -> {}));
        // Re-authorizing restores the same row.
        assertEquals(201, as(owner, "POST", "/admin/accounts", "{\"email\":\"staff@example.com\",\"role\":\"ADMIN\"}").statusCode());
        assertEquals(1, count("SELECT COUNT(*) FROM admin_users WHERE email = 'staff@example.com' AND removed_at IS NULL AND id = ?", staff));
    }

    @Test void thePrimaryOwnerIsProtectedAndLogoutEndsAccess() throws Exception {
        String[] owner = signInAs(OWNER, "sub-owner");
        long ownerId = count("SELECT id FROM admin_users WHERE email = ?", OWNER);
        // 11. The owner cannot be removed, disabled or demoted, not even by themselves.
        assertEquals(403, as(owner, "DELETE", "/admin/accounts/" + ownerId, null).statusCode());
        assertEquals(403, as(owner, "PATCH", "/admin/accounts/" + ownerId, "{\"enabled\":false}").statusCode());
        assertEquals(403, as(owner, "PATCH", "/admin/accounts/" + ownerId, "{\"role\":\"ADMIN\"}").statusCode());
        assertEquals(1, count("SELECT COUNT(*) FROM admin_users WHERE id = ? AND role = 'OWNER' AND enabled = TRUE AND removed_at IS NULL", ownerId));
        // Writes need the CSRF token.
        assertEquals(403, as(new String[] { owner[0], null }, "POST", "/admin/accounts", "{\"email\":\"csrf@example.com\",\"role\":\"ADMIN\"}").statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM admin_users WHERE email = 'csrf@example.com'"));
        // 12. Signing out ends the session.
        assertEquals(200, as(owner, "POST", "/auth/logout", null).statusCode());
        assertEquals(401, as(owner, "GET", "/admin/accounts", null).statusCode());
        assertEquals(401, as(owner, "GET", "/auth/me", null).statusCode());
    }

    // ---------------------------------------------------------------- token and flow checks

    @Test void forgedOrMismatchedTokensAreRejected() throws Exception {
        String error = SITE + "/admin/login?error=google";
        assertEquals(error, googleCallbackLocation(OWNER, "sub-owner", c -> c.put("aud", "someone-elses-client.apps.googleusercontent.com")), "audience");
        assertEquals(error, googleCallbackLocation(OWNER, "sub-owner", c -> c.put("iss", "https://evil.example.com")), "issuer");
        assertEquals(error, googleCallbackLocation(OWNER, "sub-owner", c -> c.put("exp", new Date(System.currentTimeMillis() - 600_000))), "expired");
        assertEquals(error, googleCallbackLocation(OWNER, "sub-owner", c -> c.put("nonce", "replayed-nonce")), "nonce");
        assertEquals(error, googleCallbackLocation(OWNER, "sub-owner", c -> c.put("azp", "other-client")), "authorized party");
        signWith = ATTACKER_KEY;
        assertEquals(error, googleCallbackLocation(OWNER, "sub-owner", c -> {}), "signature");
        signWith = GOOGLE_KEY;
        assertEquals(0, count("SELECT COUNT(*) FROM admin_users WHERE email = ? AND google_subject IS NOT NULL", OWNER));

        // State must match the one issued to this browser, and works once.
        var start = send(req("/auth/google/start").GET());
        String sessionCookie = cookie(start, "JSESSIONID");
        Map<String, String> q = query(start.headers().firstValue("Location").orElseThrow());
        var wrongState = send(req("/auth/google/callback?code=abc&state=forged").header("Cookie", sessionCookie).GET());
        assertEquals(SITE + "/admin/login?error=expired", wrongState.headers().firstValue("Location").orElseThrow());
        var replay = send(req("/auth/google/callback?code=abc&state=" + q.get("state")).header("Cookie", sessionCookie).GET());
        assertEquals(SITE + "/admin/login?error=expired", replay.headers().firstValue("Location").orElseThrow(), "state was consumed");
        // The user pressing Cancel on Google's screen.
        start = send(req("/auth/google/start").GET());
        q = query(start.headers().firstValue("Location").orElseThrow());
        var cancelled = send(req("/auth/google/callback?error=access_denied&state=" + q.get("state")).header("Cookie", cookie(start, "JSESSIONID")).GET());
        assertEquals(SITE + "/admin/login?error=cancelled", cancelled.headers().firstValue("Location").orElseThrow());
        // An open redirect through "next" is not possible.
        googleSignIn(send(req("/auth/google/start?next=//evil.example.com").GET()), OWNER, "sub-owner", c -> {}, SITE + "/admin");
    }

    @Test void anEmailLinkedToAnotherGoogleAccountIsRefused() throws Exception {
        signInAs(OWNER, "sub-owner");
        // Same address later presented by a different Google account (for example a reassigned Workspace address).
        assertEquals(DENIED, googleCallbackLocation(OWNER, "sub-impostor", c -> {}));
        assertEquals("sub-owner", jdbc.queryForObject("SELECT google_subject FROM admin_users WHERE email = ?", String.class, OWNER));
    }

    @Test void signInOptionsRevealNoAccounts() throws Exception {
        var options = as(null, "GET", "/auth/options", null);
        assertEquals(200, options.statusCode());
        assertEquals(Map.of("google", true, "passwordLogin", true), obj(options.body()));
    }

    // ---------------------------------------------------------------- helpers

    String[] signInAs(String email, String subject) throws Exception {
        return googleSignIn(send(req("/auth/google/start").GET()), email, subject, c -> {}, SITE + "/admin");
    }

    /** Completes the flow begun by {@code start}; asserts the redirect target and returns the signed-in cookies + CSRF token. */
    String[] googleSignIn(HttpResponse<String> start, String email, String subject, Consumer<Map<String, Object>> tweak, String expected) throws Exception {
        var callback = callback(start, email, subject, tweak);
        assertEquals(expected, callback.headers().firstValue("Location").orElse(""), callback.body());
        String session = cookie(callback, "JSESSIONID");
        assertFalse(session.isEmpty());
        assertNotEquals(cookie(start, "JSESSIONID"), session, "a new session id after signing in");
        String[] c = csrf();
        return new String[] { c[0] + "; " + session, c[1] };
    }

    String googleCallbackLocation(String email, String subject, Consumer<Map<String, Object>> tweak) throws Exception {
        var callback = callback(send(req("/auth/google/start").GET()), email, subject, tweak);
        assertEquals(302, callback.statusCode());
        return callback.headers().firstValue("Location").orElse("");
    }

    HttpResponse<String> callback(HttpResponse<String> start, String email, String subject, Consumer<Map<String, Object>> tweak) throws Exception {
        assertEquals(302, start.statusCode());
        Map<String, String> q = query(start.headers().firstValue("Location").orElseThrow());
        var claims = new HashMap<String, Object>();
        claims.put("iss", "https://accounts.google.com");
        claims.put("aud", CLIENT_ID);
        claims.put("azp", CLIENT_ID);
        claims.put("sub", subject);
        claims.put("email", email);
        claims.put("email_verified", true);
        claims.put("name", "Test Person");
        claims.put("nonce", q.get("nonce"));
        claims.put("iat", new Date());
        claims.put("exp", new Date(System.currentTimeMillis() + 3_600_000));
        tweak.accept(claims);
        nextClaims = claims;
        // The browser also tries to smuggle an email and role in the query; they must be ignored.
        return send(req("/auth/google/callback?code=one-time-code&state=" + q.get("state") + "&email=" + OWNER + "&role=OWNER")
            .header("Cookie", cookie(start, "JSESSIONID")).GET());
    }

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

    @SuppressWarnings("unchecked") Map<String, Object> obj(String body) { return json.readValue(body, Map.class); }
    long count(String sql, Object... a) { return jdbc.queryForObject(sql, Long.class, a); }

    static Map<String, String> query(String url) {
        var out = new HashMap<String, String>();
        for (String pair : url.substring(url.indexOf('?') + 1).split("&")) {
            int i = pair.indexOf('=');
            out.put(URLDecoder.decode(pair.substring(0, i), StandardCharsets.UTF_8), URLDecoder.decode(pair.substring(i + 1), StandardCharsets.UTF_8));
        }
        return out;
    }

    static RSAKey key(String id) {
        try { return new RSAKeyGenerator(2048).keyID(id).generate(); } catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    /** /token returns an ID token built from {@link #nextClaims}; /jwks publishes Google's (test) public key. */
    static HttpServer fakeGoogle() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/jwks", ex -> {
                byte[] body = new JWKSet(GOOGLE_KEY.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(200, body.length); ex.getResponseBody().write(body); ex.close();
            });
            server.createContext("/token", ex -> {
                String form = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                var params = new HashMap<String, String>();
                for (String pair : form.split("&")) { int i = pair.indexOf('='); params.put(pair.substring(0, i), URLDecoder.decode(pair.substring(i + 1), StandardCharsets.UTF_8)); }
                lastTokenRequest = params;
                byte[] body;
                try {
                    var claims = new JWTClaimsSet.Builder();
                    nextClaims.forEach(claims::claim);
                    var jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(signWith.getKeyID()).build(), claims.build());
                    jwt.sign(new RSASSASigner(signWith));
                    body = ("{\"access_token\":\"x\",\"token_type\":\"Bearer\",\"expires_in\":3599,\"id_token\":\"" + jwt.serialize() + "\"}").getBytes(StandardCharsets.UTF_8);
                } catch (Exception e) { throw new java.io.IOException(e); }
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(200, body.length); ex.getResponseBody().write(body); ex.close();
            });
            server.start();
            return server;
        } catch (java.io.IOException ex) { throw new IllegalStateException(ex); }
    }
}
