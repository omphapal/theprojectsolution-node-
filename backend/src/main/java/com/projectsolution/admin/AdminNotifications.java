package com.projectsolution.admin;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * The dashboard's notification center: new project requests, enquiries and leads, and request status changes.
 * A notification is written in the same transaction as the event it describes, so it never mentions something that
 * was not saved. Nothing is sent outside the dashboard (no WhatsApp or email); those need a configured integration.
 * Notifications carry a reference and a short title only, never a student's contact details.
 */
@Service
@RestController
public class AdminNotifications {
    public static final int KEEP_DAYS = 180;
    private final JdbcTemplate jdbc;

    public AdminNotifications(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Records a notification. kind: REQUEST, ENQUIRY, LEAD, STATUS. */
    public void add(String kind, String title, String message, String link) {
        jdbc.update("INSERT INTO admin_notifications (kind, title, message, link) VALUES (?, ?, ?, ?)",
            kind, clip(title, 200), message == null ? null : clip(message, 500), link == null ? null : clip(link, 255));
    }

    @GetMapping("/admin/notifications/feed") @Transactional(readOnly = true)
    public Map<String, Object> feed(@RequestParam(defaultValue = "false") boolean unreadOnly, @RequestParam(defaultValue = "30") int limit) {
        int n = Math.min(Math.max(limit, 1), 100);
        List<Map<String, Object>> items = jdbc.queryForList(
            "SELECT id, kind, title, message, link, read_at AS readAt, created_at AS createdAt FROM admin_notifications"
                + (unreadOnly ? " WHERE read_at IS NULL" : "") + " ORDER BY created_at DESC, id DESC LIMIT " + n);
        Long unread = jdbc.queryForObject("SELECT COUNT(*) FROM admin_notifications WHERE read_at IS NULL", Long.class);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("unread", unread == null ? 0 : unread);
        out.put("items", items);
        return out;
    }

    @PostMapping("/admin/notifications/{id}/read") @Transactional
    public Map<String, Object> read(@PathVariable long id) {
        if (jdbc.update("UPDATE admin_notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP(6)) WHERE id = ?", id) == 0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found");
        return Map.of("id", id, "read", true);
    }

    @PostMapping("/admin/notifications/read-all") @Transactional
    public Map<String, Object> readAll() {
        return Map.of("marked", jdbc.update("UPDATE admin_notifications SET read_at = CURRENT_TIMESTAMP(6) WHERE read_at IS NULL"));
    }

    private static String clip(String s, int n) { return s.length() <= n ? s : s.substring(0, n - 1) + "…"; }
}
