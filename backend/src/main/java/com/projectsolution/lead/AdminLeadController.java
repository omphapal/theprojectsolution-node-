package com.projectsolution.lead;

import com.projectsolution.audit.AuditService;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Admin lead management. Every route sits under /admin/** and requires the ADMIN role (SecurityConfig). */
@RestController
@RequestMapping("/admin/leads")
public class AdminLeadController {
    static final Set<String> STATUSES = Set.of("NEW", "CONTACTED", "PENDING", "COMPLETED", "CLOSED");
    private final JdbcTemplate jdbc;
    private final AuditService audit;
    public AdminLeadController(JdbcTemplate jdbc, AuditService audit) { this.jdbc = jdbc; this.audit = audit; }

    @GetMapping("/stats")
    public Map<String, Object> stats() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("totalLeads", count("SELECT COUNT(*) FROM leads"));
        m.put("leadsLast7Days", count("SELECT COUNT(*) FROM leads WHERE created_at > ?", Timestamp.from(java.time.Instant.now().minus(7, ChronoUnit.DAYS))));
        m.put("totalEnquiries", count("SELECT COUNT(*) FROM project_interests"));
        Map<String, Object> byStatus = new LinkedHashMap<>();
        for (String s : List.of("NEW", "CONTACTED", "PENDING", "COMPLETED", "CLOSED")) byStatus.put(s, 0L);
        for (Map<String, Object> r : jdbc.queryForList("SELECT status, COUNT(*) AS n FROM project_interests GROUP BY status")) byStatus.put(String.valueOf(r.get("status")), r.get("n"));
        m.put("byStatus", byStatus);
        m.put("iotEnquiries", count("SELECT COUNT(*) FROM project_interests WHERE domain IN ('iot','embedded','robotics')"));
        m.put("customRequests", count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CUSTOM'"));
        m.put("catalogueUnlocks", count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CATALOGUE'"));
        m.put("projectEnquiries", count("SELECT COUNT(*) FROM project_interests WHERE kind = 'PROJECT'"));
        m.put("unlocksLast7Days", count("SELECT COUNT(*) FROM project_interests WHERE kind = 'CATALOGUE' AND created_at > ?", Timestamp.from(java.time.Instant.now().minus(7, ChronoUnit.DAYS))));
        m.put("leadsWhoViewed", count("SELECT COUNT(DISTINCT lead_id) FROM project_views"));
        m.put("projectViews", count("SELECT COALESCE(SUM(view_count), 0) FROM project_views"));
        // Projects opened most after unlocking: real interest, as opposed to enquiries.
        m.put("topViewed", jdbc.queryForList("""
            SELECT p.title, p.slug, p.primary_domain AS domain, COUNT(*) AS leads, SUM(v.view_count) AS views
            FROM project_views v JOIN projects p ON p.id = v.project_id
            GROUP BY p.id, p.title, p.slug, p.primary_domain ORDER BY leads DESC, views DESC, p.title LIMIT 10"""));
        m.put("unlockSources", jdbc.queryForList("""
            SELECT COALESCE(i.domain, 'any') AS domain, COALESCE(t.name, 'All domains') AS name, COUNT(*) AS n
            FROM project_interests i LEFT JOIN taxonomies t ON t.kind = 'DOMAIN' AND t.slug = i.domain
            WHERE i.kind = 'CATALOGUE' GROUP BY i.domain, t.name ORDER BY n DESC LIMIT 10"""));
        m.put("topProjects", jdbc.queryForList("""
            SELECT i.project_title AS title, p.slug, COUNT(*) AS n FROM project_interests i LEFT JOIN projects p ON p.id = i.project_id
            WHERE i.kind = 'PROJECT' GROUP BY i.project_title, p.slug ORDER BY n DESC, title LIMIT 10"""));
        m.put("topDomains", jdbc.queryForList("""
            SELECT COALESCE(i.domain,'(none)') AS domain, COALESCE(t.name, i.domain, 'Unspecified') AS name, COUNT(*) AS n
            FROM project_interests i LEFT JOIN taxonomies t ON t.kind = 'DOMAIN' AND t.slug = i.domain
            GROUP BY i.domain, t.name ORDER BY n DESC LIMIT 10"""));
        return m;
    }

    @GetMapping
    public Map<String, Object> list(@RequestParam(required = false) String q, @RequestParam(required = false) String domain,
                                    @RequestParam(required = false) String status, @RequestParam(required = false) String kind,
                                    @RequestParam(required = false) String from, @RequestParam(required = false) String to,
                                    @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "25") int pageSize) {
        Filter f = filter(q, domain, status, kind, from, to);
        int size = Math.max(1, Math.min(pageSize, 100)); long offset = (Math.max(page, 1) - 1L) * size;
        Integer total = jdbc.queryForObject("SELECT COUNT(DISTINCT l.id) FROM leads l JOIN project_interests i ON i.lead_id = l.id" + f.where, Integer.class, f.args.toArray());
        List<Object> args = new ArrayList<>(f.args); args.add(size); args.add(offset);
        List<Map<String, Object>> items = jdbc.queryForList("""
            SELECT l.id, l.full_name AS name, l.mobile, l.email, l.course, l.college, l.academic_year AS academicYear,
                   l.created_at AS createdAt, l.last_activity_at AS lastActivityAt, COUNT(i.id) AS interests,
                   SUBSTRING_INDEX(GROUP_CONCAT(i.project_title ORDER BY i.created_at DESC SEPARATOR '\u001f'), '\u001f', 1) AS latestProject,
                   SUBSTRING_INDEX(GROUP_CONCAT(i.status ORDER BY i.created_at DESC SEPARATOR ','), ',', 1) AS latestStatus,
                   MAX(i.created_at) AS latestAt, DATE_FORMAT(MIN(i.follow_up_on), '%Y-%m-%d') AS nextFollowUp,
                   SUBSTRING_INDEX(GROUP_CONCAT(COALESCE(i.source_path, '') ORDER BY i.created_at DESC SEPARATOR '\u001f'), '\u001f', 1) AS latestSource,
                   GROUP_CONCAT(DISTINCT i.kind ORDER BY i.kind SEPARATOR ',') AS kinds,
                   GROUP_CONCAT(DISTINCT i.domain ORDER BY i.domain SEPARATOR ',') AS domains,
                   (SELECT COUNT(*) FROM project_views v WHERE v.lead_id = l.id) AS viewed
            FROM leads l JOIN project_interests i ON i.lead_id = l.id""" + f.where + " GROUP BY l.id ORDER BY latestAt DESC, l.id DESC LIMIT ? OFFSET ?", args.toArray());
        audit.record("VIEW_LIST", "LEAD", null);
        return Map.of("items", items, "total", total == null ? 0 : total, "page", Math.max(page, 1), "pageSize", size);
    }

    @GetMapping("/{id}")
    public Map<String, Object> detail(@PathVariable long id) {
        List<Map<String, Object>> lead = jdbc.queryForList("""
            SELECT id, full_name AS name, mobile, email, course, college, academic_year AS academicYear, consent_at AS consentAt,
                   share_activity AS shareActivity, share_activity_at AS shareActivityAt,
                   created_at AS createdAt, last_activity_at AS lastActivityAt FROM leads WHERE id = ?""", id);
        if (lead.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Lead not found");
        List<Map<String, Object>> interests = jdbc.queryForList("""
            SELECT i.id, i.reference_id AS referenceId, i.kind, i.project_title AS projectTitle, p.slug AS projectSlug, i.domain, i.status,
                   i.requirements, i.submission_json AS submission, i.internal_notes AS internalNotes, i.source_path AS sourcePath,
                   DATE_FORMAT(i.follow_up_on, '%Y-%m-%d') AS followUpOn, i.created_at AS createdAt, i.updated_at AS updatedAt
            FROM project_interests i LEFT JOIN projects p ON p.id = i.project_id WHERE i.lead_id = ? ORDER BY i.created_at DESC""", id);
        for (Map<String, Object> i : interests) i.put("history", jdbc.queryForList(
            "SELECT from_status AS fromStatus, to_status AS toStatus, note, actor_username AS actor, created_at AS createdAt FROM enquiry_status_history WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ? ORDER BY id", i.get("id")));
        List<Map<String, Object>> views = jdbc.queryForList("""
            SELECT p.slug, p.title, p.primary_domain AS domain, p.catalogue_kind AS kind, v.view_count AS views,
                   v.first_viewed_at AS firstViewedAt, v.last_viewed_at AS lastViewedAt
            FROM project_views v JOIN projects p ON p.id = v.project_id WHERE v.lead_id = ? ORDER BY v.last_viewed_at DESC LIMIT 200""", id);
        audit.record("VIEW", "LEAD", id);
        Map<String, Object> out = new LinkedHashMap<>(lead.get(0));
        out.put("interests", interests);
        out.put("views", views);
        return out;
    }

    @PatchMapping("/interests/{id}")
    @Transactional
    public Map<String, Object> update(@PathVariable long id, @RequestBody Map<String, String> body, Authentication auth) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT status FROM project_interests WHERE id = ?", id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Enquiry not found");
        String current = String.valueOf(rows.get(0).get("status"));
        String next = body.get("status");
        String note = body.get("note") == null || body.get("note").isBlank() ? null : body.get("note").trim().substring(0, Math.min(2000, body.get("note").trim().length()));
        String notes = body.get("internalNotes");
        if (next != null && !STATUSES.contains(next)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status must be one of " + STATUSES);
        if (next != null && !next.equals(current)) {
            jdbc.update("UPDATE project_interests SET status = ? WHERE id = ?", next, id);
            jdbc.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, note, actor_username) VALUES ('PROJECT_INTEREST', ?, ?, ?, ?, ?)", id, current, next, note, auth.getName());
            audit.record("STATUS_" + next, "PROJECT_INTEREST", id);
        } else if (note != null) {
            jdbc.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, note, actor_username) VALUES ('PROJECT_INTEREST', ?, ?, ?, ?, ?)", id, current, current, note, auth.getName());
            audit.record("NOTE", "PROJECT_INTEREST", id);
        }
        if (notes != null) {
            jdbc.update("UPDATE project_interests SET internal_notes = ? WHERE id = ?", notes.length() > 5000 ? notes.substring(0, 5000) : notes, id);
            audit.record("NOTES", "PROJECT_INTEREST", id);
        }
        if (body.containsKey("followUpOn")) {
            String raw = body.get("followUpOn");
            java.sql.Date date;
            try { date = raw == null || raw.isBlank() ? null : java.sql.Date.valueOf(java.time.LocalDate.parse(raw)); }
            catch (java.time.format.DateTimeParseException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a valid follow-up date."); }
            jdbc.update("UPDATE project_interests SET follow_up_on = ? WHERE id = ?", date, id);
            audit.record(date == null ? "FOLLOW_UP_CLEARED" : "FOLLOW_UP_SET", "PROJECT_INTEREST", id);
        }
        return jdbc.queryForMap("SELECT id, status, internal_notes AS internalNotes, follow_up_on AS followUpOn, updated_at AS updatedAt FROM project_interests WHERE id = ?", id);
    }

    /** Correct a person's contact details when they ask (name, email, college). The mobile number identifies them and is not changed here. */
    @PatchMapping("/{id}")
    @Transactional
    public Map<String, Object> correct(@PathVariable long id, @RequestBody Map<String, String> body) {
        if (jdbc.queryForList("SELECT id FROM leads WHERE id = ?", id).isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Lead not found");
        if (body.containsKey("name")) {
            String name = body.get("name") == null ? "" : body.get("name").strip();
            if (!LeadValidation.validName(name)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter the full name (letters only).");
            jdbc.update("UPDATE leads SET full_name = ? WHERE id = ?", name, id);
        }
        if (body.containsKey("email")) {
            String email = body.get("email") == null || body.get("email").isBlank() ? null : body.get("email").strip().toLowerCase(java.util.Locale.ROOT);
            if (email != null && !LeadValidation.validEmail(email)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid email or leave it empty.");
            jdbc.update("UPDATE leads SET email = ? WHERE id = ?", email, id);
        }
        if (body.containsKey("college")) {
            String college = body.get("college") == null || body.get("college").isBlank() ? null : body.get("college").strip();
            jdbc.update("UPDATE leads SET college = ? WHERE id = ?", college == null ? null : college.substring(0, Math.min(200, college.length())), id);
        }
        audit.record("CORRECTED", "LEAD", id);
        return detail(id);
    }

    /** Erase a person and everything they submitted through the lead forms (their enquiries, sessions and project views). */
    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> erase(@PathVariable long id) {
        List<Long> interests = jdbc.queryForList("SELECT id FROM project_interests WHERE lead_id = ?", Long.class, id);
        if (jdbc.update("DELETE FROM leads WHERE id = ?", id) == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Lead not found");
        for (Long i : interests) {
            jdbc.update("DELETE FROM admin_notes WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", i);
            jdbc.update("DELETE FROM enquiry_status_history WHERE subject_type = 'PROJECT_INTEREST' AND subject_id = ?", i);
        }
        audit.record("ERASED", "LEAD", id);
        return Map.of("erased", true, "enquiries", interests.size());
    }

    /** One row per enquiry. Values that a spreadsheet would execute (=, +, -, @) are prefixed with an apostrophe. */
    @GetMapping(value = "/export.csv", produces = "text/csv")
    public ResponseEntity<byte[]> export(@RequestParam(required = false) String q, @RequestParam(required = false) String domain,
                                         @RequestParam(required = false) String status, @RequestParam(required = false) String kind,
                                         @RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        Filter f = filter(q, domain, status, kind, from, to);
        List<Map<String, Object>> rows = jdbc.queryForList("""
            SELECT i.reference_id, i.created_at, i.kind, i.status, i.project_title, i.domain, l.full_name, l.mobile, l.email, l.course, l.college, l.academic_year, i.requirements
            FROM leads l JOIN project_interests i ON i.lead_id = l.id""" + f.where + " ORDER BY i.created_at DESC LIMIT 20000", f.args.toArray());
        StringBuilder csv = new StringBuilder("reference,created_at_utc,kind,status,project,domain,name,mobile,email,course,college,academic_year,requirements\n");
        for (Map<String, Object> r : rows) {
            List<String> cells = new ArrayList<>();
            for (Object v : r.values()) cells.add(cell(v));
            csv.append(String.join(",", cells)).append('\n');
        }
        audit.record("EXPORT", "LEAD", rows.size());
        byte[] body = ("﻿" + csv).getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"enquiries-" + LocalDate.now(ZoneOffset.UTC) + ".csv\"")
            .header(HttpHeaders.CACHE_CONTROL, "no-store")
            .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8)).body(body);
    }

    private record Filter(String where, List<Object> args) {}

    private static Filter filter(String q, String domain, String status, String kind, String from, String to) {
        StringBuilder w = new StringBuilder(" WHERE 1=1");
        List<Object> a = new ArrayList<>();
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().substring(0, Math.min(q.trim().length(), 120)) + "%";
            String digits = q.replaceAll("\\D", "");
            w.append(" AND (l.full_name LIKE ? OR l.email LIKE ? OR i.project_title LIKE ? OR i.reference_id LIKE ?");
            a.add(like); a.add(like); a.add(like); a.add(like);
            if (digits.length() >= 4) { w.append(" OR l.mobile LIKE ?"); a.add("%" + digits + "%"); }
            w.append(")");
        }
        if (domain != null && !domain.isBlank()) { w.append(" AND i.domain = ?"); a.add(domain); }
        if (status != null && !status.isBlank()) {
            if (!STATUSES.contains(status)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown status");
            w.append(" AND i.status = ?"); a.add(status);
        }
        if (kind != null && !kind.isBlank()) { w.append(" AND i.kind = ?"); a.add(kind.toUpperCase()); }
        if (from != null && !from.isBlank()) { w.append(" AND i.created_at >= ?"); a.add(Timestamp.valueOf(parse(from).atStartOfDay())); }
        if (to != null && !to.isBlank()) { w.append(" AND i.created_at < ?"); a.add(Timestamp.valueOf(parse(to).plusDays(1).atStartOfDay())); }
        return new Filter(w.toString(), a);
    }

    private static LocalDate parse(String d) {
        try { return LocalDate.parse(d); } catch (RuntimeException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dates must be YYYY-MM-DD"); }
    }

    static String cell(Object v) {
        String s = v == null ? "" : String.valueOf(v);
        if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0 && !s.matches("^\\+\\d+$")) s = "'" + s;
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }

    private long count(String sql, Object... args) { Long n = jdbc.queryForObject(sql, Long.class, args); return n == null ? 0 : n; }
}
