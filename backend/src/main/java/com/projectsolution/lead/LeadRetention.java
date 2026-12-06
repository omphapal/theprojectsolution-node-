package com.projectsolution.lead;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Data retention for personal data submitted through the enquiry forms (see the privacy policy).
 * Leads with no activity for app.leads.retention-days (default 730 = 2 years) are deleted together with their
 * enquiries and sessions (ON DELETE CASCADE). Expired or revoked sessions are removed after 30 days. 0 disables.
 * Dashboard notifications are kept for AdminNotifications.KEEP_DAYS (180) days.
 */
@Component
public class LeadRetention {
    private static final Logger log = LoggerFactory.getLogger(LeadRetention.class);
    private final JdbcTemplate jdbc;
    private final int days;

    public LeadRetention(JdbcTemplate jdbc, @Value("${app.leads.retention-days:730}") int days) { this.jdbc = jdbc; this.days = days; }

    @Scheduled(cron = "0 45 3 * * *", zone = "UTC")
    public void purge() {
        int sessions = jdbc.update("DELETE FROM lead_sessions WHERE (revoked_at IS NOT NULL OR expires_at < CURRENT_TIMESTAMP(6)) AND last_used_at < ?",
            Timestamp.from(Instant.now().minus(30, ChronoUnit.DAYS)));
        int leads = 0;
        if (days > 0) {
            Timestamp cutoff = Timestamp.from(Instant.now().minus(days, ChronoUnit.DAYS));
            int n;
            do { n = jdbc.update("DELETE FROM leads WHERE last_activity_at < ? LIMIT 1000", cutoff); leads += n; } while (n == 1000);
        }
        // Private admin notes about enquiries that no longer exist (deleted with their lead) and old notifications.
        int notes = jdbc.update("""
            DELETE n FROM admin_notes n LEFT JOIN project_interests i ON i.id = n.subject_id
             WHERE n.subject_type = 'PROJECT_INTEREST' AND i.id IS NULL""");
        int notifications = jdbc.update("DELETE FROM admin_notifications WHERE created_at < ?",
            Timestamp.from(Instant.now().minus(com.projectsolution.admin.AdminNotifications.KEEP_DAYS, ChronoUnit.DAYS)));
        if (sessions + leads + notes + notifications > 0)
            log.info("Retention removed {} expired sessions, {} inactive leads, {} orphaned notes and {} old notifications", sessions, leads, notes, notifications);
    }
}
