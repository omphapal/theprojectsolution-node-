package com.projectsolution.ops;

import com.projectsolution.common.RateLimitFilter;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Security overview for owners and admins: requests refused by rate limits (client network only, never the full
 * address), refused and successful admin sign-ins, and backup health. Developers see only counts, in
 * /admin/developer/status. Nothing here is public (SecurityConfig: /admin/** needs ADMIN).
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
public class SecurityOverviewController {
    private final RateLimitFilter rateLimit;
    private final OpsHealthService ops;
    private final JdbcTemplate jdbc;

    public SecurityOverviewController(RateLimitFilter rateLimit, OpsHealthService ops, JdbcTemplate jdbc) {
        this.rateLimit = rateLimit; this.ops = ops; this.jdbc = jdbc;
    }

    @GetMapping("/admin/security/overview")
    public Map<String, Object> overview() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("checkedAt", Instant.now());
        out.put("rateLimits", rateLimit.summary());
        out.put("recentRefused", rateLimit.recentEvents().stream().limit(100).toList());
        out.put("signIns", ops.signIns());
        List<Map<String, Object>> attempts = jdbc.queryForList("""
            SELECT created_at AS at, action, resource_id AS account, actor_username AS actor
              FROM audit_logs
             WHERE action IN ('LOGIN','LOGIN_GOOGLE','LOGIN_FAILED','LOGIN_DENIED','LOGIN_DENIED_GOOGLE_TOKEN','LOGOUT')
               AND created_at >= ?
             ORDER BY created_at DESC, id DESC LIMIT 50""", Timestamp.from(Instant.now().minusSeconds(7 * 86400)));
        out.put("signInActivity", attempts);
        out.put("backup", ops.backup());
        out.put("alerts", ops.alerts(true));
        return out;
    }
}
