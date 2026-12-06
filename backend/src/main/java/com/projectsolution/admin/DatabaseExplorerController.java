package com.projectsolution.admin;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
public class DatabaseExplorerController {
    private static final int EXPORT_LIMIT = 10_000;
    private static final Map<String, Table> TABLES = tableDefinitions();
    private final JdbcTemplate jdbc;
    public DatabaseExplorerController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @GetMapping("/admin/database/tables")
    public List<Map<String, String>> tables() { return TABLES.keySet().stream().sorted().map(name -> Map.of("name", name)).toList(); }

    @GetMapping("/admin/database/tables/{table}/records")
    public Map<String, Object> records(@PathVariable String table, @RequestParam(defaultValue = "1") int page,
        @RequestParam(defaultValue = "25") int pageSize, @RequestParam(required = false) String q) {
        Table definition = definition(table); int size = Math.min(Math.max(pageSize, 1), 100); int pageNumber = Math.max(page, 1);
        long offset = (long) (pageNumber - 1) * size; String where = where(definition, q);
        List<Object> searchArgs = searchArgs(definition, q);
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM `" + table + "`" + where, Long.class, searchArgs.toArray());
        String columns = String.join(", ", definition.columns().stream().map(DatabaseExplorerController::quote).toList());
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT " + columns + " FROM `" + table + "`" + where + " ORDER BY `id` DESC LIMIT ? OFFSET ?", append(searchArgs, size, offset).toArray());
        return Map.of("items", rows.stream().map(this::mask).toList(), "total", total == null ? 0L : total, "page", pageNumber, "pageSize", size);
    }

    @GetMapping("/admin/database/tables/{table}/export.csv")
    public void export(@PathVariable String table, @RequestParam(required = false) String q, HttpServletResponse response) throws IOException {
        Table definition = definition(table); String where = where(definition, q); List<Object> args = searchArgs(definition, q);
        String columns = String.join(", ", definition.columns().stream().map(DatabaseExplorerController::quote).toList());
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT " + columns + " FROM `" + table + "`" + where + " ORDER BY `id` DESC LIMIT ?", append(args, EXPORT_LIMIT).toArray());
        response.setStatus(HttpStatus.OK.value()); response.setContentType("text/csv;charset=UTF-8");
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + table + ".csv\"");
        StringBuilder csv = new StringBuilder();
        csv.append(String.join(",", definition.columns().stream().map(DatabaseExplorerController::csv).toList())).append("\r\n");
        for (Map<String, Object> row : rows) {
            Map<String, Object> safe = mask(row);
            csv.append(String.join(",", definition.columns().stream().map(c -> csv(String.valueOf(safe.getOrDefault(c, "")))).toList())).append("\r\n");
        }
        response.getOutputStream().write(csv.toString().getBytes(StandardCharsets.UTF_8));
    }

    private Table definition(String table) {
        Table result = TABLES.get(table);
        if (result == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Table is not available in the read-only explorer.");
        return result;
    }
    private String where(Table table, String q) {
        if (q == null || q.isBlank() || table.searchColumns().isEmpty()) return "";
        return " WHERE " + String.join(" OR ", table.searchColumns().stream().map(c -> "LOWER(CAST(" + quote(c) + " AS CHAR)) LIKE ?").toList());
    }
    private List<Object> searchArgs(Table table, String q) {
        if (q == null || q.isBlank()) return List.of();
        String bounded = q.trim().substring(0, Math.min(q.trim().length(), 100));
        return table.searchColumns().stream().map(c -> (Object) ("%" + bounded.toLowerCase(java.util.Locale.ROOT) + "%")).toList();
    }
    private Map<String, Object> mask(Map<String, Object> row) {
        var safe = new LinkedHashMap<>(row);
        for (var entry : safe.entrySet()) {
            String key = entry.getKey().toLowerCase(java.util.Locale.ROOT); Object value = entry.getValue();
            if (value == null) continue;
            if (key.equals("email")) entry.setValue(maskEmail(String.valueOf(value)));
            else if (key.equals("mobile")) entry.setValue(maskMobile(String.valueOf(value)));
            else if (key.equals("name") && value instanceof String name) entry.setValue(name.isBlank() ? "" : name.substring(0, 1) + "***");
            else if (key.equals("request_id")) entry.setValue("***");
        }
        return safe;
    }
    private static String maskEmail(String email) { int at = email.indexOf('@'); return at <= 0 ? "***" : email.substring(0, 1) + "***" + email.substring(at); }
    private static String maskMobile(String value) { String digits = value.replaceAll("\\D", ""); return digits.length() < 4 ? "***" : "***" + digits.substring(digits.length() - 4); }
    private static String quote(String column) { return "`" + column + "`"; }
    private static String csv(String value) {
        String safe = value.replace("\r", " ").replace("\n", " ");
        if (safe.matches("^[=+@-].*")) safe = "'" + safe;
        return "\"" + safe.replace("\"", "\"\"") + "\"";
    }
    private static List<Object> append(List<Object> initial, Object... values) { var result = new ArrayList<>(initial); java.util.Collections.addAll(result, values); return result; }
    private static Map<String, Table> tableDefinitions() {
        var m = new LinkedHashMap<String, Table>();
        m.put("admin_users", new Table(List.of("id", "username", "display_name", "enabled", "created_at", "updated_at"), List.of("username", "display_name")));
        m.put("projects", new Table(List.of("id", "slug", "title", "abstract", "category", "branch", "degree", "project_type", "thumbnail_url", "featured", "status", "published", "display_order", "seo_title", "meta_description", "published_at", "created_at", "updated_at", "version"), List.of("slug", "title", "abstract", "category", "branch", "status")));
        m.put("taxonomies", new Table(List.of("id", "kind", "slug", "name", "description", "image_url", "display_order", "active", "created_at", "updated_at"), List.of("kind", "slug", "name", "description")));
        m.put("enquiries", new Table(List.of("id", "reference_id", "name", "email", "mobile", "branch", "domain", "project_type", "project_slug", "status", "consent_given", "created_at", "updated_at"), List.of("reference_id", "name", "email", "status")));
        m.put("custom_requests", new Table(List.of("id", "reference_id", "name", "email", "mobile", "status", "created_at", "updated_at"), List.of("reference_id", "name", "email", "status")));
        m.put("cms_records", new Table(List.of("id", "resource_type", "slug", "title", "status", "published", "created_at", "updated_at"), List.of("resource_type", "slug", "title", "status")));
        m.put("analytics_events", new Table(List.of("id", "event_type", "page_path", "referrer_host", "viewport", "created_at"), List.of("event_type", "page_path", "referrer_host")));
        // Analytics tables: hashed visitor/session keys are deliberately not exposed.
        m.put("visitors", new Table(List.of("id", "first_seen_at", "last_seen_at", "session_count", "first_source", "first_referrer_host", "first_utm_campaign"), List.of("first_source", "first_referrer_host", "first_utm_campaign")));
        m.put("visitor_sessions", new Table(List.of("id", "visitor_id", "started_at", "last_seen_at", "landing_path", "exit_path", "source", "referrer_host", "utm_source", "utm_medium", "utm_campaign", "device_type", "browser", "os", "country", "page_views", "event_count", "engaged_seconds", "is_returning"), List.of("landing_path", "exit_path", "source", "referrer_host", "utm_campaign", "browser", "os", "country")));
        m.put("page_views", new Table(List.of("id", "session_id", "visitor_id", "path", "viewed_at", "engaged_seconds"), List.of("path")));
        m.put("visitor_events", new Table(List.of("id", "session_id", "visitor_id", "event_name", "is_conversion", "path", "label", "occurred_at"), List.of("event_name", "path", "label")));
        m.put("audit_logs", new Table(List.of("id", "actor_username", "action", "resource_type", "resource_id", "request_id", "created_at"), List.of("actor_username", "action", "resource_type", "resource_id")));
        return Map.copyOf(m);
    }
    private record Table(List<String> columns, List<String> searchColumns) {}
}
