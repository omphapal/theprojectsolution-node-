package com.projectsolution.admin;

import com.projectsolution.content.CmsRecordRepository;
import com.projectsolution.enquiry.CustomRequestRepository;
import com.projectsolution.enquiry.EnquiryRepository;
import com.projectsolution.project.ProjectRepository;
import com.projectsolution.taxonomy.TaxonomyRepository;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OverviewController {
    private final ProjectRepository projects;
    private final TaxonomyRepository taxonomies;
    private final EnquiryRepository enquiries;
    private final CustomRequestRepository requests;
    private final CmsRecordRepository content;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;
    private final com.projectsolution.analytics.AnalyticsStore analytics;
    private final com.projectsolution.ops.OpsHealthService ops;
    public OverviewController(ProjectRepository projects, TaxonomyRepository taxonomies, EnquiryRepository enquiries, CustomRequestRepository requests, CmsRecordRepository content,
                              org.springframework.jdbc.core.JdbcTemplate jdbc, com.projectsolution.analytics.AnalyticsStore analytics, com.projectsolution.ops.OpsHealthService ops) {
        this.projects = projects; this.taxonomies = taxonomies; this.enquiries = enquiries; this.requests = requests; this.content = content; this.jdbc = jdbc; this.analytics = analytics;
        this.ops = ops;
    }

    /**
     * The admin home: plain summary numbers and four small charts, all from the database (no sample data).
     * Visitor numbers come from consented analytics only, so they can be lower than real traffic.
     */
    @GetMapping("/admin/dashboard") @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public Map<String, Object> dashboard() {
        var cards = new java.util.LinkedHashMap<String, Object>();
        cards.put("totalRequests", n("SELECT COUNT(*) FROM custom_requests"));
        cards.put("newRequests", n("SELECT COUNT(*) FROM custom_requests WHERE status = 'NEW'"));
        cards.put("pendingRequests", n("SELECT COUNT(*) FROM custom_requests WHERE status IN ('UNDER_REVIEW','CLARIFICATION')"));
        cards.put("inProgress", n("SELECT COUNT(*) FROM custom_requests WHERE status = 'IN_PROGRESS'"));
        cards.put("completed", n("SELECT COUNT(*) FROM custom_requests WHERE status = 'COMPLETED'"));
        cards.put("newEnquiries", n("SELECT (SELECT COUNT(*) FROM enquiries WHERE status = 'NEW') + (SELECT COUNT(*) FROM project_interests WHERE status = 'NEW')"));
        cards.put("newLeads", n("SELECT COUNT(*) FROM leads WHERE created_at >= CURRENT_TIMESTAMP(6) - INTERVAL 7 DAY"));
        cards.put("unreviewed", n("SELECT (SELECT COUNT(*) FROM custom_requests WHERE status = 'NEW') + (SELECT COUNT(*) FROM enquiries WHERE status = 'NEW') + (SELECT COUNT(*) FROM project_interests WHERE status = 'NEW')"));
        cards.put("followUpsDue", n("""
            SELECT (SELECT COUNT(*) FROM custom_requests WHERE follow_up_on <= CURRENT_DATE AND status NOT IN ('COMPLETED','REJECTED','CLOSED'))
                 + (SELECT COUNT(*) FROM project_interests WHERE follow_up_on <= CURRENT_DATE AND status NOT IN ('COMPLETED','CLOSED'))"""));
        cards.put("publishedProjects", projects.countByPublishedTrueAndStatus("PUBLISHED"));
        cards.put("unreadNotifications", n("SELECT COUNT(*) FROM admin_notifications WHERE read_at IS NULL"));

        Map<String, Object> traffic = analytics.summary(30, java.time.Instant.now());
        @SuppressWarnings("unchecked") Map<String, Object> totals = (Map<String, Object>) traffic.get("totals");
        cards.put("visitors30", totals.get("visitors"));

        var out = new java.util.LinkedHashMap<String, Object>();
        out.put("cards", cards);
        // Backups, disk space, traffic spikes and refused sign-ins, each linking to where it can be handled.
        out.put("alerts", ops.alerts(true));
        out.put("visitorTrend", traffic.get("series"));
        // Requests and enquiries per day (India time), last 30 days, zero-filled.
        var days = new java.util.LinkedHashMap<String, long[]>();
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneOffset.ofHoursMinutes(5, 30));
        for (int i = 29; i >= 0; i--) days.put(today.minusDays(i).toString(), new long[2]);
        jdbc.query("SELECT DATE(created_at + INTERVAL 330 MINUTE) d, COUNT(*) FROM custom_requests WHERE created_at >= CURRENT_TIMESTAMP(6) - INTERVAL 31 DAY GROUP BY d",
            (org.springframework.jdbc.core.RowCallbackHandler) rs -> { long[] v = days.get(rs.getString(1)); if (v != null) v[0] = rs.getLong(2); });
        jdbc.query("SELECT DATE(created_at + INTERVAL 330 MINUTE) d, COUNT(*) FROM project_interests WHERE created_at >= CURRENT_TIMESTAMP(6) - INTERVAL 31 DAY GROUP BY d",
            (org.springframework.jdbc.core.RowCallbackHandler) rs -> { long[] v = days.get(rs.getString(1)); if (v != null) v[1] = rs.getLong(2); });
        out.put("requestTrend", days.entrySet().stream().map(e -> Map.<String, Object>of("bucket", e.getKey(), "requests", e.getValue()[0], "enquiries", e.getValue()[1])).toList());
        out.put("popularDomains", jdbc.queryForList("""
            SELECT domain, SUM(n) AS count FROM (
              SELECT domain, COUNT(*) n FROM custom_requests WHERE domain IS NOT NULL AND created_at >= CURRENT_TIMESTAMP(6) - INTERVAL 90 DAY GROUP BY domain
              UNION ALL
              SELECT domain, COUNT(*) n FROM project_interests WHERE domain IS NOT NULL AND created_at >= CURRENT_TIMESTAMP(6) - INTERVAL 90 DAY GROUP BY domain
            ) x GROUP BY domain ORDER BY count DESC LIMIT 9"""));
        // Lead conversion: people who left details → were contacted → completed.
        out.put("conversion", Map.of(
            "leads", n("SELECT COUNT(*) FROM leads"),
            "contacted", n("SELECT COUNT(DISTINCT lead_id) FROM project_interests WHERE status IN ('CONTACTED','PENDING','COMPLETED')"),
            "completed", n("SELECT COUNT(DISTINCT lead_id) FROM project_interests WHERE status = 'COMPLETED'"),
            "requests", cards.get("totalRequests"), "requestsCompleted", cards.get("completed")));
        out.put("recentRequests", jdbc.queryForList("""
            SELECT id, reference_id AS referenceId, name, COALESCE(project_name, LEFT(JSON_UNQUOTE(JSON_EXTRACT(payload_json, '$.idea')), 80)) AS projectName,
                   domain, status, created_at AS createdAt FROM custom_requests ORDER BY created_at DESC, id DESC LIMIT 5"""));
        return out;
    }

    private long n(String sql) { Long v = jdbc.queryForObject(sql, Long.class); return v == null ? 0 : v; }
    @GetMapping("/admin/overview") public Map<String, Object> overview() {
        Map<String, Long> totals = Map.ofEntries(
            Map.entry("projects", projects.count()), Map.entry("publishedProjects", projects.countByPublishedTrueAndStatus("PUBLISHED")),
            Map.entry("draftProjects", projects.countByStatus("DRAFT")), Map.entry("domains", taxonomies.countByKindAndActiveTrue("DOMAIN")),
            Map.entry("branches", taxonomies.countByKindAndActiveTrue("BRANCH")), Map.entry("technologies", taxonomies.countByKindAndActiveTrue("TECHNOLOGY")),
            Map.entry("enquiries", enquiries.count()), Map.entry("openEnquiries", enquiries.countByStatus("NEW") + enquiries.countByStatus("IN_REVIEW")),
            Map.entry("customRequests", requests.count()), Map.entry("openCustomRequests", requests.countByStatus("NEW") + requests.countByStatus("UNDER_REVIEW") + requests.countByStatus("CLARIFICATION")),
            Map.entry("faqs", content.countByResourceTypeAndPublishedTrueAndStatus("FAQ", "PUBLISHED")),
            Map.entry("articles", content.countByResourceTypeAndPublishedTrueAndStatus("ARTICLE", "PUBLISHED")));
        return Map.of("totals", totals);
    }
}
