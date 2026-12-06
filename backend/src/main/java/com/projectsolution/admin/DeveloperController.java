package com.projectsolution.admin;

import com.projectsolution.auth.AdminAccessSettings;
import com.projectsolution.auth.GoogleIdentityVerifier;
import java.lang.management.ManagementFactory;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Technical status for the DEVELOPER role (owners and admins can see it too). It contains no customer data:
 * no names, contacts, requests, messages or analytics. Only service health, schema migrations and runtime facts.
 */
@RestController
@RequestMapping("/admin/developer")
@PreAuthorize("hasAnyRole('ADMIN', 'DEVELOPER')")
public class DeveloperController {
    private final JdbcTemplate jdbc;
    private final GoogleIdentityVerifier google;
    private final AdminAccessSettings settings;
    private final com.projectsolution.ops.OpsHealthService ops;
    private final com.projectsolution.common.RateLimitFilter rateLimit;

    public DeveloperController(JdbcTemplate jdbc, GoogleIdentityVerifier google, AdminAccessSettings settings,
                               com.projectsolution.ops.OpsHealthService ops, com.projectsolution.common.RateLimitFilter rateLimit) {
        this.jdbc = jdbc; this.google = google; this.settings = settings; this.ops = ops; this.rateLimit = rateLimit;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        var body = new LinkedHashMap<String, Object>();
        body.put("checkedAt", Instant.now());
        var database = new LinkedHashMap<String, Object>();
        long started = System.nanoTime();
        try {
            jdbc.queryForObject("SELECT 1", Integer.class);
            database.put("status", "UP");
            database.put("responseMs", Duration.ofNanos(System.nanoTime() - started).toMillis());
            List<Map<String, Object>> migrations = jdbc.queryForList(
                "SELECT version, description, installed_on AS installedOn, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 20");
            database.put("migrations", migrations);
        } catch (DataAccessException ex) {
            database.put("status", "DOWN");
            database.put("problem", ex.getClass().getSimpleName()); // no SQL, credentials or stack trace
        }
        body.put("database", database);
        var runtime = ManagementFactory.getRuntimeMXBean();
        Runtime rt = Runtime.getRuntime();
        body.put("runtime", Map.of(
            "java", System.getProperty("java.version"),
            "uptimeSeconds", runtime.getUptime() / 1000,
            "processors", rt.availableProcessors(),
            "memoryUsedMb", (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024),
            "memoryMaxMb", rt.maxMemory() / (1024 * 1024)));
        body.put("signIn", Map.of(
            "googleConfigured", google.configured(),
            "googleRedirectUri", google.redirectUri(),
            "ownerConfigured", !settings.ownerEmail().isEmpty(),
            "passwordLogin", settings.passwordLogin()));
        body.put("backup", ops.backup());
        body.put("disk", ops.disk());
        // Counts only: client networks and account names stay on the owner/admin security page.
        Map<String, Object> limits = rateLimit.summary();
        body.put("rateLimits", Map.of("enabled", limits.get("enabled"), "refusedLastHour", limits.get("refusedLastHour"),
            "refused24h", limits.get("refused24h"), "byRule", limits.get("byRule")));
        body.put("alerts", ops.alerts(false));
        return body;
    }
}
