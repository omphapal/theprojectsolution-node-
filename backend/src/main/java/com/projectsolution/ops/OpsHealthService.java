package com.projectsolution.ops;

import com.projectsolution.common.RateLimitFilter;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/**
 * Operational signals for the admin: backup health (from the status file deploy/backup/tps-backup.sh writes),
 * free disk space for uploads, refused requests (rate limits) and refused sign-ins. Everything here is read from
 * real sources; when a source is not configured the result says so instead of guessing.
 */
@Service
public class OpsHealthService {
    public record Alert(String level, String code, String title, String message, String link) {}

    private final JdbcTemplate jdbc;
    private final RateLimitFilter rateLimit;
    private final JsonMapper json;
    private final String backupStatusFile;
    private final long backupMaxAgeHours;
    private final long alertRefusedPerHour;
    private final long alertDeniedSignInsPerHour;
    private final String storageLocation;

    public OpsHealthService(JdbcTemplate jdbc, RateLimitFilter rateLimit, JsonMapper json,
                            @Value("${app.ops.backup-status-file:}") String backupStatusFile,
                            @Value("${app.ops.backup-max-age-hours:26}") long backupMaxAgeHours,
                            @Value("${app.ops.alert-refused-per-hour:100}") long alertRefusedPerHour,
                            @Value("${app.ops.alert-denied-sign-ins-per-hour:10}") long alertDeniedSignInsPerHour,
                            @Value("${app.storage-location:./storage}") String storageLocation) {
        this.jdbc = jdbc; this.rateLimit = rateLimit; this.json = json;
        this.backupStatusFile = backupStatusFile.trim(); this.backupMaxAgeHours = backupMaxAgeHours;
        this.alertRefusedPerHour = alertRefusedPerHour; this.alertDeniedSignInsPerHour = alertDeniedSignInsPerHour;
        this.storageLocation = storageLocation;
    }

    /** OK | STALE | FAILED | MISSING (configured, no file yet) | NOT_CONFIGURED, plus the details of the last run. */
    public Map<String, Object> backup() {
        Map<String, Object> out = new LinkedHashMap<>();
        if (backupStatusFile.isEmpty()) { out.put("state", "NOT_CONFIGURED"); return out; }
        Path file = Path.of(backupStatusFile);
        if (!Files.isRegularFile(file)) { out.put("state", "MISSING"); return out; }
        try {
            @SuppressWarnings("unchecked") Map<String, Object> s = json.readValue(Files.readString(file), Map.class);
            Instant finished = Instant.parse(String.valueOf(s.get("finishedAt")));
            boolean success = "success".equals(s.get("status"));
            boolean stale = Duration.between(finished, Instant.now()).toHours() >= backupMaxAgeHours;
            out.put("state", !success ? "FAILED" : stale ? "STALE" : "OK");
            out.put("finishedAt", finished);
            out.put("message", s.get("message"));
            out.put("sizeBytes", s.get("sizeBytes"));
            out.put("offsite", s.get("offsite"));
            out.put("encrypted", s.get("encrypted"));
            out.put("maxAgeHours", backupMaxAgeHours);
        } catch (Exception ex) { // unreadable or malformed status file is itself a problem worth showing
            out.put("state", "FAILED");
            out.put("message", "The backup status file could not be read (" + ex.getClass().getSimpleName() + ").");
        }
        return out;
    }

    public Map<String, Object> disk() {
        File dir = Path.of(storageLocation).toAbsolutePath().toFile();
        while (dir != null && !dir.exists()) dir = dir.getParentFile();
        if (dir == null) return Map.of("state", "UNKNOWN");
        long total = dir.getTotalSpace(), free = dir.getUsableSpace();
        boolean low = total > 0 && (free < 1024L * 1024 * 1024 || free * 10 < total);
        return Map.of("state", low ? "LOW" : "OK", "freeMb", free / (1024 * 1024), "totalMb", total / (1024 * 1024));
    }

    /** Refused sign-ins (password failures, unauthorized Google accounts, rejected Google tokens) per window. */
    public Map<String, Object> signIns() {
        String sql = "SELECT COUNT(*) FROM audit_logs WHERE action IN ('LOGIN_FAILED','LOGIN_DENIED','LOGIN_DENIED_GOOGLE_TOKEN') AND created_at >= ?";
        Long hour = jdbc.queryForObject(sql, Long.class, java.sql.Timestamp.from(Instant.now().minusSeconds(3600)));
        Long day = jdbc.queryForObject(sql, Long.class, java.sql.Timestamp.from(Instant.now().minusSeconds(86400)));
        Long ok = jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action IN ('LOGIN','LOGIN_GOOGLE') AND created_at >= ?", Long.class,
            java.sql.Timestamp.from(Instant.now().minusSeconds(86400)));
        return Map.of("refusedLastHour", hour == null ? 0 : hour, "refused24h", day == null ? 0 : day, "successful24h", ok == null ? 0 : ok);
    }

    /** Actionable alerts for the dashboard, most severe first. Each links to where it can be dealt with. */
    public List<Alert> alerts(boolean includeSecurity) {
        List<Alert> out = new ArrayList<>();
        Map<String, Object> b = backup();
        switch (String.valueOf(b.get("state"))) {
            case "FAILED" -> out.add(new Alert("critical", "BACKUP_FAILED", "The last backup failed", String.valueOf(b.getOrDefault("message", "")), "/admin/developer"));
            case "STALE" -> out.add(new Alert("critical", "BACKUP_STALE", "No successful backup recently",
                "The last successful backup finished at " + b.get("finishedAt") + ", more than " + backupMaxAgeHours + " hours ago.", "/admin/developer"));
            case "MISSING" -> out.add(new Alert("warning", "BACKUP_MISSING", "No backup has run yet", "Backups are configured but no run has been recorded.", "/admin/developer"));
            case "NOT_CONFIGURED" -> out.add(new Alert("warning", "BACKUP_NOT_CONFIGURED", "Backups are not being monitored",
                "Set BACKUP_STATUS_FILE so the dashboard can confirm nightly backups (see docs/BACKUP_AND_RECOVERY.md).", "/admin/developer"));
            default -> { }
        }
        if (b.get("offsite") != null && "failed".equals(b.get("offsite")))
            out.add(new Alert("warning", "BACKUP_OFFSITE_FAILED", "Off-site backup copy failed", "The local backup is fine; the off-site copy did not upload.", "/admin/developer"));
        if ("LOW".equals(disk().get("state")))
            out.add(new Alert("critical", "DISK_LOW", "Disk space is low", "Uploads and backups may start failing. Free space or enlarge the disk.", "/admin/developer"));
        if (includeSecurity) {
            Map<String, Object> s = rateLimit.summary();
            long refused = ((Number) s.get("refusedLastHour")).longValue();
            if (refused >= alertRefusedPerHour)
                out.add(new Alert("warning", "TRAFFIC_SPIKE", "Unusual traffic", refused + " requests were refused by rate limits in the last hour.", "/admin/security"));
            long denied = ((Number) signIns().get("refusedLastHour")).longValue();
            if (denied >= alertDeniedSignInsPerHour)
                out.add(new Alert("warning", "SIGN_IN_ABUSE", "Many refused sign-ins", denied + " admin sign-in attempts were refused in the last hour.", "/admin/security"));
        }
        out.sort((x, y) -> rank(x.level()) - rank(y.level()));
        return out;
    }

    private static int rank(String level) { return "critical".equals(level) ? 0 : "warning".equals(level) ? 1 : 2; }
}
