package com.projectsolution.admin;

import com.projectsolution.audit.AuditService;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Private notes admins keep about a project request, a contact enquiry or a lead's enquiry. Notes are append-only
 * (each one shows who wrote it and when) and are never shown to students or included in WhatsApp messages.
 */
@RestController
@RequestMapping("/admin/notes")
public class AdminNotesController {
    /** subject type → the table that must contain the subject. */
    private static final Map<String, String> SUBJECTS = Map.of(
        "CUSTOM_REQUEST", "custom_requests", "ENQUIRY", "enquiries", "PROJECT_INTEREST", "project_interests");
    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public AdminNotesController(JdbcTemplate jdbc, AuditService audit) { this.jdbc = jdbc; this.audit = audit; }

    @GetMapping @Transactional(readOnly = true)
    public List<Map<String, Object>> list(@RequestParam String subjectType, @RequestParam long subjectId) {
        table(subjectType);
        return jdbc.queryForList("SELECT id, body, author_username AS author, created_at AS createdAt FROM admin_notes WHERE subject_type = ? AND subject_id = ? ORDER BY created_at DESC, id DESC",
            subjectType, subjectId);
    }

    @PostMapping @Transactional @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> add(@RequestBody Map<String, Object> body, Authentication auth) {
        String type = body.get("subjectType") == null ? null : String.valueOf(body.get("subjectType"));
        String table = table(type);
        long id;
        try { id = Long.parseLong(String.valueOf(body.get("subjectId"))); } catch (NumberFormatException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose what the note is about."); }
        String text = body.get("body") == null ? "" : String.valueOf(body.get("body")).strip();
        if (text.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Write a note first.");
        if (text.length() > 4000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Notes can be up to 4,000 characters.");
        Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE id = ?", Integer.class, id);
        if (exists == null || exists == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "That request no longer exists.");
        var key = new org.springframework.jdbc.support.GeneratedKeyHolder();
        jdbc.update(c -> {
            var ps = c.prepareStatement("INSERT INTO admin_notes (subject_type, subject_id, body, author_username) VALUES (?, ?, ?, ?)", java.sql.Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, type); ps.setLong(2, id); ps.setString(3, text); ps.setString(4, auth.getName());
            return ps;
        }, key);
        long noteId = key.getKey().longValue();
        audit.record("NOTE_ADDED", type, id);
        return jdbc.queryForMap("SELECT id, body, author_username AS author, created_at AS createdAt FROM admin_notes WHERE id = ?", noteId);
    }

    private static String table(String type) {
        String t = type == null ? null : SUBJECTS.get(type);
        if (t == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown note subject.");
        return t;
    }
}
