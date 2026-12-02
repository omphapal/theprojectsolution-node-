package com.projectsolution.content;

import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.projectsolution.auth.AdminUserRepository;
import com.projectsolution.audit.AuditService;
import tools.jackson.databind.json.JsonMapper;

@RestController
public class CmsController {
    private final CmsRecordRepository records;
    private final JsonMapper json;
    private static final Map<String, String> ADMIN_TYPES = Map.ofEntries(
        Map.entry("topic-imports", "TOPIC_IMPORT"), Map.entry("students", "STUDENT"),
        Map.entry("chatbot/conversations", "CHAT_CONVERSATION"), Map.entry("faqs", "FAQ"), Map.entry("knowledge-documents", "KNOWLEDGE_DOCUMENT"),
        Map.entry("pages", "PAGE"), Map.entry("articles", "ARTICLE"), Map.entry("testimonials", "TESTIMONIAL"),
        Map.entry("media", "MEDIA"), Map.entry("notifications", "NOTIFICATION"), Map.entry("roles", "ROLE"),
        Map.entry("seo", "SEO"), Map.entry("settings", "SETTING"));
    private final AdminUserRepository users;
    private final AuditService audit;
    public CmsController(CmsRecordRepository records, JsonMapper json, AdminUserRepository users, AuditService audit) { this.records = records; this.json = json; this.users = users; this.audit = audit; }

    @GetMapping("/faqs") @Transactional(readOnly = true) public List<Map<String, Object>> faqs() { return publicRecords("FAQ"); }
    @GetMapping("/testimonials") @Transactional(readOnly = true) public List<Map<String, Object>> testimonials() { return publicRecords("TESTIMONIAL"); }
    @GetMapping("/articles") @Transactional(readOnly = true) public List<Map<String, Object>> articles() { return publicRecords("ARTICLE"); }
    @GetMapping("/articles/{slug}") @Transactional(readOnly = true)
    public Map<String, Object> article(@PathVariable String slug) { return records.findByResourceTypeAndSlugAndPublishedTrueAndStatus("ARTICLE", slug, "PUBLISHED").map(this::publicRow).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Article not found")); }
    @GetMapping("/content/pages/{slug}") @Transactional(readOnly = true)
    public Map<String, Object> page(@PathVariable String slug) { return records.findByResourceTypeAndSlugAndPublishedTrueAndStatus("PAGE", slug, "PUBLISHED").map(this::publicRow).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Page not found")); }
    @GetMapping("/content/site-settings") @Transactional(readOnly = true)
    public Map<String, Object> settings() { return records.findByResourceTypeAndPublishedTrueAndStatusOrderByUpdatedAtDesc("SETTING", "PUBLISHED").stream().findFirst().map(this::payload).orElseGet(Map::of); }

    @GetMapping("/admin/{*resource}") @Transactional(readOnly = true)
    public Map<String, Object> adminList(HttpServletRequest request, @RequestParam(defaultValue = "1") int page,
        @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String q) {
        String resource = tail(request); String type = ADMIN_TYPES.get(resource);
        if ("users".equals(resource)) {
            var pageable = PageRequest.of(Math.max(page - 1, 0), Math.min(Math.max(pageSize, 1), 100), Sort.by(Sort.Order.asc("username")));
            var admins = users.findAll(pageable);
            var filtered = q == null || q.isBlank() ? admins : users.findByUsernameContainingIgnoreCaseOrDisplayNameContainingIgnoreCase(q.trim(), q.trim(), pageable);
            return Map.of("items", filtered.getContent().stream().map(u -> Map.of("id", u.getId(), "username", u.getUsername(), "displayName", u.getDisplayName(), "enabled", u.isEnabled())).toList(), "total", filtered.getTotalElements(), "page", filtered.getNumber() + 1, "pageSize", filtered.getSize());
        }
        if (type == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin resource not found");
        var pageable = PageRequest.of(Math.max(page - 1, 0), Math.min(Math.max(pageSize, 1), 100), Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id")));
        Page<CmsRecord> result = q == null || q.isBlank() ? records.findByResourceType(type, pageable) : records.findByResourceTypeAndTitleContainingIgnoreCase(type, q.trim(), pageable);
        return Map.of("items", result.getContent().stream().map(this::adminRow).toList(), "total", result.getTotalElements(), "page", result.getNumber() + 1, "pageSize", result.getSize());
    }
    @PostMapping("/admin/{*resource}") @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> create(HttpServletRequest request, @RequestBody Map<String, Object> body) {
        String type = ADMIN_TYPES.get(tail(request)); if (type == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin resource not found");
        String title = String.valueOf(body.getOrDefault("title", body.getOrDefault("name", ""))).trim();
        String slug = body.get("slug") == null ? null : String.valueOf(body.get("slug"));
        if (title.isBlank() || title.length() > 220) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Title or name is required.");
        try { CmsRecord saved = records.save(new CmsRecord(type, slug, title, json.writeValueAsString(body))); audit.record("CREATE", type, saved.getId()); return adminRow(saved); }
        catch (org.springframework.dao.DataIntegrityViolationException ex) { throw ex; }
    }
    @PatchMapping("/admin/topic-imports/{id}/status")
    public Map<String, Object> status(HttpServletRequest request, @PathVariable long id, @RequestBody Map<String, String> body) { return change(request, id, body.get("status"), null); }
    @PatchMapping({"/admin/topic-imports/{id}/publish", "/admin/faqs/{id}/publish", "/admin/pages/{id}/publish", "/admin/articles/{id}/publish", "/admin/testimonials/{id}/publish"})
    public Map<String, Object> publish(HttpServletRequest request, @PathVariable long id, @RequestBody Map<String, Boolean> body) {
        if (body.get("published") == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "published is required"); return change(request, id, null, body.get("published"));
    }

    private Map<String, Object> change(HttpServletRequest request, long id, String status, Boolean published) {
        String resource = tail(request); int suffix = resource.indexOf('/');
        if (suffix > 0) resource = resource.substring(0, suffix);
        String type = ADMIN_TYPES.get(resource); if (type == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin resource not found");
        CmsRecord record = records.findById(id).filter(r -> r.getResourceType().equals(type)).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Record not found"));
        try { record.lifecycle(status, published); } catch (IllegalArgumentException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage()); }
        audit.record(published == null ? "STATUS_" + status : published ? "PUBLISH" : "UNPUBLISH", type, id);
        return adminRow(record);
    }
    private String tail(HttpServletRequest request) { String uri = request.getRequestURI().substring(request.getContextPath().length()); return uri.replaceFirst("^/admin/?", ""); }
    private List<Map<String, Object>> publicRecords(String type) { return records.findByResourceTypeAndPublishedTrueAndStatusOrderByUpdatedAtDesc(type, "PUBLISHED").stream().map(this::publicRow).toList(); }
    @SuppressWarnings("unchecked") private Map<String, Object> payload(CmsRecord r) { try { return new LinkedHashMap<>((Map<String, Object>) json.readValue(r.getPayloadJson(), Map.class)); } catch (RuntimeException ex) { return Map.of(); } }
    private Map<String, Object> publicRow(CmsRecord r) { var m = payload(r); if (r.getSlug() != null) m.put("slug", r.getSlug()); m.putIfAbsent("title", r.getTitle()); if (r.getUpdatedAt() != null) m.putIfAbsent("updatedAt", r.getUpdatedAt().toString()); return m; }
    private Map<String, Object> adminRow(CmsRecord r) { var m = new LinkedHashMap<String, Object>(); m.put("id", r.getId()); m.put("title", r.getTitle()); if (r.getSlug() != null) m.put("slug", r.getSlug()); m.put("status", r.getStatus()); m.put("published", r.isPublished()); if (r.getUpdatedAt() != null) m.put("updatedAt", r.getUpdatedAt().toString()); return m; }
}
