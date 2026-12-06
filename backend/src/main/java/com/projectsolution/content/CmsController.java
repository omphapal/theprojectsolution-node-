package com.projectsolution.content;

import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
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
        Map.entry("media", "MEDIA"), Map.entry("notifications", "NOTIFICATION"),
        Map.entry("seo", "SEO"), Map.entry("settings", "SETTING"),
        Map.entry("announcements", "ANNOUNCEMENT"), Map.entry("promotions", "PROMO"));
    /** Website content the admin edits through visual forms (validated by {@link ContentRules}). */
    private static final Set<String> EDITABLE = Set.of("faqs", "testimonials", "announcements", "promotions", "settings");
    private final AuditService audit;
    private final ZoneOffset zone;

    public CmsController(CmsRecordRepository records, JsonMapper json, AuditService audit,
                         @Value("${app.analytics.timezone-offset:+05:30}") String offset) {
        this.records = records; this.json = json; this.audit = audit; this.zone = ZoneOffset.of(offset);
    }

    @GetMapping("/faqs") @Transactional(readOnly = true) public List<Map<String, Object>> faqs() { return publicRecords("FAQ"); }
    @GetMapping("/testimonials") @Transactional(readOnly = true) public List<Map<String, Object>> testimonials() { return publicRecords("TESTIMONIAL"); }
    @GetMapping("/articles") @Transactional(readOnly = true) public List<Map<String, Object>> articles() { return publicRecords("ARTICLE"); }
    @GetMapping("/articles/{slug}") @Transactional(readOnly = true)
    public Map<String, Object> article(@PathVariable String slug) { return records.findByResourceTypeAndSlugAndPublishedTrueAndStatus("ARTICLE", slug, "PUBLISHED").map(this::publicRow).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Article not found")); }
    @GetMapping("/content/pages/{slug}") @Transactional(readOnly = true)
    public Map<String, Object> page(@PathVariable String slug) { return records.findByResourceTypeAndSlugAndPublishedTrueAndStatus("PAGE", slug, "PUBLISHED").map(this::publicRow).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Page not found")); }
    @GetMapping("/content/site-settings") @Transactional(readOnly = true)
    public Map<String, Object> settings() { return records.findByResourceTypeAndPublishedTrueAndStatusOrderByUpdatedAtDesc("SETTING", "PUBLISHED").stream().findFirst().map(this::payload).orElseGet(Map::of); }

    /** Everything the public layout shows that the admin can change: settings, the active announcements and promotions. */
    @GetMapping("/content/site") @Transactional(readOnly = true)
    public Map<String, Object> site() {
        LocalDate today = LocalDate.now(zone);
        List<Map<String, Object>> announcements = publicRecords("ANNOUNCEMENT").stream().filter(a -> active(a, today)).limit(3).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("settings", settings());
        out.put("announcements", announcements);
        out.put("promotions", publicRecords("PROMO").stream().limit(6).toList());
        return out;
    }

    @GetMapping("/admin/{*resource}") @Transactional(readOnly = true)
    public Map<String, Object> adminList(HttpServletRequest request, @RequestParam(defaultValue = "1") int page,
        @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String q) {
        String resource = tail(request); String type = ADMIN_TYPES.get(resource);
        if (type == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin resource not found");
        var pageable = PageRequest.of(Math.max(page - 1, 0), Math.min(Math.max(pageSize, 1), 100), Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id")));
        Page<CmsRecord> result = q == null || q.isBlank() ? records.findByResourceType(type, pageable) : records.findByResourceTypeAndTitleContainingIgnoreCase(type, q.trim(), pageable);
        return Map.of("items", result.getContent().stream().map(this::adminRow).toList(), "total", result.getTotalElements(), "page", result.getNumber() + 1, "pageSize", result.getSize());
    }

    @PostMapping("/admin/{*resource}") @ResponseStatus(HttpStatus.CREATED) @Transactional
    public Map<String, Object> create(HttpServletRequest request, @RequestBody Map<String, Object> body) {
        String type = ADMIN_TYPES.get(tail(request)); if (type == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin resource not found");
        if ("SETTING".equals(type) && records.findByResourceType("SETTING", PageRequest.of(0, 1)).hasContent())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Website settings already exist. Edit them instead of adding new ones.");
        Map<String, Object> data = clean(type, body);
        String title = title(type, data, body);
        String slug = body.get("slug") == null ? null : String.valueOf(body.get("slug"));
        CmsRecord saved = records.save(new CmsRecord(type, slug, title, json.writeValueAsString(data)));
        audit.record("CREATE", type, saved.getId());
        return adminRow(saved);
    }

    /** Edits a content item. Changing website settings needs "confirm": true so an accidental request cannot alter them. */
    @PutMapping("/admin/{kind:faqs|testimonials|announcements|promotions|settings}/{id}") @Transactional
    public Map<String, Object> update(@PathVariable String kind, @PathVariable long id, @RequestBody Map<String, Object> body) {
        String type = ADMIN_TYPES.get(kind);
        if ("SETTING".equals(type) && !Boolean.TRUE.equals(body.get("confirm")))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please confirm the change to the website settings.");
        CmsRecord record = find(type, id);
        Map<String, Object> data = clean(type, body);
        record.edit(record.getSlug(), title(type, data, body), json.writeValueAsString(data));
        records.saveAndFlush(record);
        audit.record("UPDATE", type, id);
        return adminRow(record);
    }

    /** Removes a content item from the website and the editor list (kept as ARCHIVED, so nothing is lost). Settings cannot be removed. */
    @DeleteMapping("/admin/{kind:faqs|testimonials|announcements|promotions}/{id}") @Transactional
    public Map<String, Object> remove(@PathVariable String kind, @PathVariable long id) {
        String type = ADMIN_TYPES.get(kind);
        CmsRecord record = find(type, id);
        record.lifecycle("ARCHIVED", false);
        audit.record("ARCHIVE", type, id);
        return adminRow(record);
    }

    @PatchMapping("/admin/topic-imports/{id}/status")
    public Map<String, Object> status(HttpServletRequest request, @PathVariable long id, @RequestBody Map<String, String> body) { return change(request, id, body.get("status"), null); }
    @PatchMapping({"/admin/topic-imports/{id}/publish", "/admin/faqs/{id}/publish", "/admin/pages/{id}/publish", "/admin/articles/{id}/publish", "/admin/testimonials/{id}/publish",
        "/admin/announcements/{id}/publish", "/admin/promotions/{id}/publish", "/admin/settings/{id}/publish"}) @Transactional
    public Map<String, Object> publish(HttpServletRequest request, @PathVariable long id, @RequestBody Map<String, Boolean> body) {
        if (body.get("published") == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "published is required"); return change(request, id, null, body.get("published"));
    }

    private Map<String, Object> change(HttpServletRequest request, long id, String status, Boolean published) {
        String resource = tail(request); int suffix = resource.indexOf('/');
        if (suffix > 0) resource = resource.substring(0, suffix);
        String type = ADMIN_TYPES.get(resource); if (type == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin resource not found");
        CmsRecord record = find(type, id);
        if ("SETTING".equals(type) && Boolean.FALSE.equals(published))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Website settings are always visible. Edit them instead of hiding them.");
        try { record.lifecycle(status, published); } catch (IllegalArgumentException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage()); }
        audit.record(published == null ? "STATUS_" + status : published ? "PUBLISH" : "UNPUBLISH", type, id);
        return adminRow(record);
    }

    private CmsRecord find(String type, long id) {
        return records.findById(id).filter(r -> r.getResourceType().equals(type)).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "That item no longer exists."));
    }
    private static Map<String, Object> clean(String type, Map<String, Object> body) {
        try { return ContentRules.clean(type, body); } catch (ContentRules.Invalid ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage()); }
    }
    private static String title(String type, Map<String, Object> data, Map<String, Object> body) {
        String field = ContentRules.TITLE_FIELD.get(type);
        Object raw = field != null ? data.get(field) : body.getOrDefault("title", body.get("name"));
        String title = raw == null ? ("SETTING".equals(type) ? "Website settings" : "") : String.valueOf(raw).strip();
        if (title.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Title or name is required.");
        return title.length() > 220 ? title.substring(0, 219) + "…" : title;
    }
    private static boolean active(Map<String, Object> a, LocalDate today) {
        try {
            Object s = a.get("startsOn"), e = a.get("endsOn");
            return (s == null || !LocalDate.parse(String.valueOf(s)).isAfter(today)) && (e == null || !LocalDate.parse(String.valueOf(e)).isBefore(today));
        } catch (RuntimeException ex) { return false; }
    }
    private String tail(HttpServletRequest request) { String uri = request.getRequestURI().substring(request.getContextPath().length()); return uri.replaceFirst("^/admin/?", ""); }
    private List<Map<String, Object>> publicRecords(String type) { return records.findByResourceTypeAndPublishedTrueAndStatusOrderByUpdatedAtDesc(type, "PUBLISHED").stream().map(this::publicRow).toList(); }
    @SuppressWarnings("unchecked") private Map<String, Object> payload(CmsRecord r) { try { return new LinkedHashMap<>((Map<String, Object>) json.readValue(r.getPayloadJson(), Map.class)); } catch (RuntimeException ex) { return new LinkedHashMap<>(); } }
    private Map<String, Object> publicRow(CmsRecord r) { var m = payload(r); m.put("id", r.getId()); if (r.getSlug() != null) m.put("slug", r.getSlug()); m.putIfAbsent("title", r.getTitle()); if (r.getUpdatedAt() != null) m.putIfAbsent("updatedAt", r.getUpdatedAt().toString()); return m; }
    private Map<String, Object> adminRow(CmsRecord r) {
        var m = new LinkedHashMap<String, Object>(); m.put("id", r.getId()); m.put("title", r.getTitle()); if (r.getSlug() != null) m.put("slug", r.getSlug());
        m.put("status", r.getStatus()); m.put("published", r.isPublished()); if (r.getUpdatedAt() != null) m.put("updatedAt", r.getUpdatedAt().toString());
        // Only website content carries its fields to the editor; other record types (students, chats) stay summarised.
        if (ContentRules.governs(r.getResourceType())) m.put("content", payload(r));
        return m;
    }
}
