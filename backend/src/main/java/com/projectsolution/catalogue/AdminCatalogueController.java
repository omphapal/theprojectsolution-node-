package com.projectsolution.catalogue;

import com.projectsolution.audit.AuditService;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Admin tools for the imported catalogue: import runs, near-duplicate review and content status. ADMIN role (SecurityConfig). */
@RestController
@RequestMapping("/admin/catalogue")
public class AdminCatalogueController {
    private static final Set<String> CONTENT = Set.of("TOPIC_ONLY", "NEEDS_DESCRIPTION", "NEEDS_TECHNICAL_REVIEW", "READY_FOR_PUBLICATION", "PUBLISHED");
    private final CatalogueImporter importer;
    private final CatalogueStore store;
    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public AdminCatalogueController(CatalogueImporter importer, CatalogueStore store, JdbcTemplate jdbc, AuditService audit) {
        this.importer = importer; this.store = store; this.jdbc = jdbc; this.audit = audit;
    }

    @PostMapping("/import")
    public Map<String, Object> runImport(@RequestParam(defaultValue = "dry-run") String mode) {
        if (!"dry-run".equals(mode) && !"apply".equals(mode)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "mode must be dry-run or apply");
        ImportReport report = importer.run("dry-run".equals(mode));
        audit.record("IMPORT_" + mode.toUpperCase().replace('-', '_'), "CATALOGUE", report.batchId);
        if (!report.dryRun) store.invalidate();
        Map<String, Object> body = new java.util.LinkedHashMap<>(report.toMap());
        body.put("markdown", report.toMarkdown("the configured database"));
        return body;
    }

    @GetMapping("/batches")
    public List<Map<String, Object>> batches() {
        return jdbc.queryForList("SELECT id, batch_key AS batchKey, dataset_checksum AS checksum, mode, status, summary_json AS summary, started_at AS startedAt, finished_at AS finishedAt FROM import_batches ORDER BY id DESC LIMIT 50");
    }

    @GetMapping("/summary")
    public Map<String, Object> summary() {
        return Map.of(
            "byContentStatus", jdbc.queryForList("SELECT content_status AS status, COUNT(*) AS n FROM projects GROUP BY content_status ORDER BY n DESC"),
            "byDomain", jdbc.queryForList("SELECT COALESCE(primary_domain,'(none)') AS domain, COUNT(*) AS n FROM projects GROUP BY primary_domain ORDER BY n DESC"),
            "pendingDuplicates", jdbc.queryForObject("SELECT COUNT(*) FROM project_duplicate_candidates WHERE status = 'PENDING'", Integer.class),
            "sourceReferences", jdbc.queryForObject("SELECT COUNT(*) FROM project_sources", Integer.class));
    }

    @GetMapping("/duplicates")
    public List<Map<String, Object>> duplicates(@RequestParam(defaultValue = "PENDING") String status) {
        return jdbc.queryForList("""
            SELECT d.id, d.similarity, d.status, d.review_note AS note, d.reviewed_by AS reviewedBy, d.reviewed_at AS reviewedAt,
                   a.id AS aId, a.slug AS aSlug, a.title AS aTitle, a.primary_domain AS aDomain,
                   b.id AS bId, b.slug AS bSlug, b.title AS bTitle, b.primary_domain AS bDomain
            FROM project_duplicate_candidates d JOIN projects a ON a.id = d.project_a_id JOIN projects b ON b.id = d.project_b_id
            WHERE (? = 'ALL' OR d.status = ?) ORDER BY d.similarity DESC, d.id""", status, status);
    }

    /** Records a decision only. Merging two records is a deliberate admin edit (unpublish one), never automatic. */
    @PatchMapping("/duplicates/{id}")
    public Map<String, Object> review(@PathVariable long id, @RequestBody Map<String, String> body, Authentication auth) {
        String status = body.get("status");
        if (!Set.of("PENDING", "KEPT_SEPARATE", "CONFIRMED_DUPLICATE").contains(status)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid status");
        String note = body.get("note") == null ? null : body.get("note").substring(0, Math.min(500, body.get("note").length()));
        int n = jdbc.update("UPDATE project_duplicate_candidates SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP(6) WHERE id = ?", status, note, auth.getName(), id);
        if (n == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Candidate not found");
        audit.record("DUPLICATE_" + status, "PROJECT_DUPLICATE", id);
        return Map.of("id", id, "status", status);
    }

    @GetMapping("/projects")
    public Map<String, Object> projects(@RequestParam(required = false) String contentStatus, @RequestParam(required = false) String domain,
                                        @RequestParam(required = false) String q, @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "25") int pageSize) {
        int size = Math.max(1, Math.min(pageSize, 100)); long offset = (Math.max(page, 1) - 1L) * size;
        String like = q == null || q.isBlank() ? null : "%" + q.trim().substring(0, Math.min(q.trim().length(), 120)) + "%";
        String where = " WHERE (? IS NULL OR content_status = ?) AND (? IS NULL OR primary_domain = ?) AND (? IS NULL OR title LIKE ?) ";
        Object[] args = {blank(contentStatus), blank(contentStatus), blank(domain), blank(domain), like, like};
        Integer total = jdbc.queryForObject("SELECT COUNT(*) FROM projects" + where, Integer.class, args);
        Object[] pageArgs = java.util.Arrays.copyOf(args, args.length + 2); pageArgs[args.length] = size; pageArgs[args.length + 1] = offset;
        List<Map<String, Object>> items = jdbc.queryForList("""
            SELECT p.id, p.slug, p.title, p.primary_domain AS domain, p.catalogue_kind AS kind, p.content_status AS contentStatus, p.status, p.published,
                   (SELECT COUNT(*) FROM project_sources s WHERE s.project_id = p.id) AS sources,
                   (SELECT COUNT(*) FROM project_interests i WHERE i.project_id = p.id) AS interests
            FROM projects p""" + where + " ORDER BY p.updated_at DESC, p.id LIMIT ? OFFSET ?", pageArgs);
        return Map.of("items", items, "total", total == null ? 0 : total, "page", Math.max(page, 1), "pageSize", size);
    }

    @PatchMapping("/projects/{id}/content-status")
    public Map<String, Object> contentStatus(@PathVariable long id, @RequestBody Map<String, String> body) {
        String status = body.get("contentStatus");
        if (!CONTENT.contains(status)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid content status");
        if (jdbc.update("UPDATE projects SET content_status = ? WHERE id = ?", status, id) == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found");
        audit.record("CONTENT_" + status, "PROJECT", id);
        store.invalidate();
        return Map.of("id", id, "contentStatus", status);
    }

    private static String blank(String s) { return s == null || s.isBlank() ? null : s; }
}
