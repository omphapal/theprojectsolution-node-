package com.projectsolution.integration;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class MysqlMigrationTest {
    @Container static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4").withDatabaseName("project_solution").withUsername("tps_test").withPassword("test-db-password");
    @DynamicPropertySource static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", MYSQL::getJdbcUrl);
        properties.add("spring.datasource.username", MYSQL::getUsername);
        properties.add("spring.datasource.password", MYSQL::getPassword);
        properties.add("app.admin.username", () -> "integration-admin");
        properties.add("app.admin.password", () -> "integration-only-password-123");
    }
    @Autowired JdbcTemplate jdbc;
    @LocalServerPort int port;
    private final HttpClient client = HttpClient.newHttpClient();
    @Test void flywayCreatesCoreTablesAndBootstrapAdmin() {
        assertTrue(jdbc.queryForObject("select count(*) from information_schema.tables where table_schema = database() and table_name = 'projects'", Integer.class) > 0);
        assertTrue(jdbc.queryForObject("select count(*) from admin_users where username = 'integration-admin'", Integer.class) == 1);
    }
    @Test void csrfLoginProtectsAdminEndpointsAndLogoutEndsSession() throws Exception {
        String root = "http://127.0.0.1:" + port + "/api";
        var csrf = client.send(HttpRequest.newBuilder(URI.create(root + "/auth/csrf")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(200, csrf.statusCode());
        var tokenMatch = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(csrf.body());
        assertTrue(tokenMatch.find());
        String token = tokenMatch.group(1);
        String csrfCookie = cookie(csrf, "XSRF-TOKEN");
        var forbidden = client.send(HttpRequest.newBuilder(URI.create(root + "/admin/overview")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(401, forbidden.statusCode());
        var login = client.send(HttpRequest.newBuilder(URI.create(root + "/auth/login")).header("Content-Type", "application/json").header("Cookie", csrfCookie).header("X-XSRF-TOKEN", token).POST(HttpRequest.BodyPublishers.ofString("{\"username\":\"integration-admin\",\"password\":\"integration-only-password-123\"}")).build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(200, login.statusCode());
        String sessionCookie = cookie(login, "JSESSIONID");
        var allowed = client.send(HttpRequest.newBuilder(URI.create(root + "/admin/overview")).header("Cookie", sessionCookie).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(200, allowed.statusCode());
        var logout = client.send(HttpRequest.newBuilder(URI.create(root + "/auth/logout")).header("Cookie", csrfCookie + "; " + sessionCookie).header("X-XSRF-TOKEN", token).POST(HttpRequest.BodyPublishers.noBody()).build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(200, logout.statusCode());
        var ended = client.send(HttpRequest.newBuilder(URI.create(root + "/auth/me")).header("Cookie", sessionCookie).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(401, ended.statusCode());
    }
    private static String cookie(HttpResponse<?> response, String name) {
        return response.headers().allValues("Set-Cookie").stream().filter(value -> value.startsWith(name + "=")).map(value -> value.substring(0, value.indexOf(';') < 0 ? value.length() : value.indexOf(';'))).findFirst().orElse("");
    }
}
