package com.projectsolution.integration;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.regex.Pattern;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.junit.jupiter.EnabledIf;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.MySQLContainer;

/**
 * Real-MySQL integration tests. Uses IT_DB_URL / IT_DB_USERNAME / IT_DB_PASSWORD when set
 * (an existing empty MySQL 8 database), otherwise a Testcontainers MySQL when Docker is running,
 * otherwise the tests are skipped.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@EnabledIf(expression = "#{T(com.projectsolution.integration.MysqlTestSupport).available()}", loadContext = false)
abstract class MysqlTestSupport {
    static final String ADMIN = "integration-admin";
    static final String ADMIN_PASSWORD = "integration-only-password-123";
    static final String EXTERNAL = System.getenv("IT_DB_URL");
    private static MySQLContainer<?> container;

    public static boolean available() {
        if (EXTERNAL != null && !EXTERNAL.isBlank()) return true;
        try { return DockerClientFactory.instance().isDockerAvailable(); } catch (RuntimeException ex) { return false; }
    }

    @DynamicPropertySource static void database(DynamicPropertyRegistry p) {
        if (EXTERNAL != null && !EXTERNAL.isBlank()) {
            p.add("spring.datasource.url", () -> EXTERNAL);
            p.add("spring.datasource.username", () -> System.getenv().getOrDefault("IT_DB_USERNAME", "root"));
            p.add("spring.datasource.password", () -> System.getenv().getOrDefault("IT_DB_PASSWORD", ""));
        } else {
            synchronized (MysqlTestSupport.class) {
                if (container == null) {
                    container = new MySQLContainer<>("mysql:8.4").withDatabaseName("project_solution").withUsername("tps_test").withPassword("test-db-password")
                        // Same session settings as application.yml, so the container behaves like the real datasource.
                        .withUrlParam("connectionTimeZone", "UTC").withUrlParam("forceConnectionTimeZoneToSession", "true");
                    container.start();
                }
            }
            p.add("spring.datasource.url", container::getJdbcUrl);
            p.add("spring.datasource.username", container::getUsername);
            p.add("spring.datasource.password", container::getPassword);
        }
        p.add("app.admin.username", () -> ADMIN);
        p.add("app.admin.password", () -> ADMIN_PASSWORD);
        p.add("app.analytics.salt", () -> "integration-test-salt-0123456789");
        p.add("app.frontend-url", () -> "https://www.theprojectsolution.in");
    }

    @LocalServerPort int port;
    final HttpClient client = HttpClient.newHttpClient();

    String root() { return "http://127.0.0.1:" + port + "/api"; }

    HttpResponse<String> send(HttpRequest.Builder builder) throws Exception {
        return client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    HttpRequest.Builder req(String path) { return HttpRequest.newBuilder(URI.create(root() + path)); }

    /** Logs in and returns a Cookie header carrying the session and CSRF cookies, plus the token. */
    String[] login() throws Exception {
        var csrf = send(req("/auth/csrf").GET());
        var m = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(csrf.body());
        if (!m.find()) throw new IllegalStateException("no csrf token");
        String token = m.group(1), csrfCookie = cookie(csrf, "XSRF-TOKEN");
        var login = send(req("/auth/login").header("Content-Type", "application/json").header("Cookie", csrfCookie).header("X-XSRF-TOKEN", token)
            .POST(HttpRequest.BodyPublishers.ofString("{\"username\":\"" + ADMIN + "\",\"password\":\"" + ADMIN_PASSWORD + "\"}")));
        if (login.statusCode() != 200) throw new IllegalStateException("login failed " + login.statusCode());
        return new String[] { csrfCookie + "; " + cookie(login, "JSESSIONID"), token };
    }

    static String cookie(HttpResponse<?> response, String name) {
        return response.headers().allValues("Set-Cookie").stream().filter(value -> value.startsWith(name + "="))
            .map(value -> value.substring(0, value.indexOf(';') < 0 ? value.length() : value.indexOf(';'))).findFirst().orElse("");
    }
}
