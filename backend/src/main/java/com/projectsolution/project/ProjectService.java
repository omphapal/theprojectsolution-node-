package com.projectsolution.project;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import com.projectsolution.audit.AuditService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

@Service
public class ProjectService {
    private final ProjectRepository projects;
    private final JsonMapper json;
    private final AuditService audit;
    private final com.projectsolution.catalogue.CatalogueStore catalogue;
    public ProjectService(ProjectRepository projects, JsonMapper json, AuditService audit, com.projectsolution.catalogue.CatalogueStore catalogue) { this.projects = projects; this.json = json; this.audit = audit; this.catalogue = catalogue; }

    @Transactional(readOnly = true)
    public Page<Map<String, Object>> find(boolean publicOnly, String q, String category, String branch, String degree,
                                          String type, String technology, boolean featured, String status, String sort, int page, int pageSize) {
        int safePage = Math.max(0, page - 1); int safeSize = Math.max(1, Math.min(pageSize, 50));
        Sort order = "featured".equalsIgnoreCase(sort)
            ? Sort.by(Sort.Order.desc("featured"), Sort.Order.asc("displayOrder"), Sort.Order.desc("updatedAt"))
            : Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.asc("id"));
        String boundedQ = blank(q) ? null : q.trim().substring(0, Math.min(q.trim().length(), 120));
        String boundedTechnology = blank(technology) ? null : technology.trim().substring(0, Math.min(technology.trim().length(), 80));
        Page<Project> result = projects.search(publicOnly, publicOnly ? null : status, blank(category) ? null : category,
            blank(branch) ? null : branch, blank(degree) ? null : degree, blank(type) ? null : type, boundedQ, boundedTechnology, featured,
            PageRequest.of(safePage, safeSize, order));
        java.util.function.Function<Project, Map<String, Object>> view = publicOnly ? p -> teaser(toMap(p)) : this::toMap;
        return result.map(view);
    }

    /**
     * Fields any visitor may see. Everything else in details_json (features, deliverables, modules, ...) is the
     * gated full detail, served only by GET /catalogue/projects/{slug}/details after a project-interest submission.
     */
    static final Set<String> PUBLIC_FIELDS = Set.of("id", "slug", "title", "abstract", "category", "branch", "degree", "projectType",
        "thumbnailUrl", "featured", "status", "published", "displayOrder", "seoTitle", "metaDescription", "publishedAt", "updatedAt",
        "technologies", "themes");
    static Map<String, Object> teaser(Map<String, Object> full) {
        Map<String, Object> out = new LinkedHashMap<>();
        full.forEach((k, v) -> { if (PUBLIC_FIELDS.contains(k)) out.put(k, v); });
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> bySlug(String slug) {
        return projects.findBySlugAndPublishedTrueAndStatus(slug, "PUBLISHED").map(p -> teaser(toMap(p)))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
    }
    @Transactional(readOnly = true)
    public Map<String, Object> byId(long id) { return toMap(get(id)); }
    @Transactional
    public Map<String, Object> create(Map<String, Object> body) { Project p = new Project(); apply(p, body); Project saved = projects.save(p); audit.record("CREATE", "PROJECT", saved.getId()); catalogue.invalidate(); return toMap(saved); }
    @Transactional
    public Map<String, Object> update(long id, Map<String, Object> body) { Project p = get(id); apply(p, body); audit.record("UPDATE", "PROJECT", id); catalogue.invalidate(); return toMap(p); }
    @Transactional
    public Map<String, Object> publish(long id, boolean published) { Project p = get(id); p.publish(published); audit.record(published ? "PUBLISH" : "UNPUBLISH", "PROJECT", id); catalogue.invalidate(); return toMap(p); }
    @Transactional
    public Map<String, Object> status(long id, String status) { Project p = get(id); p.status(status); audit.record(status, "PROJECT", id); catalogue.invalidate(); return toMap(p); }

    private Project get(long id) { return projects.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found")); }
    private void apply(Project p, Map<String, Object> body) {
        String title = text(body.get("title")); String slug = text(body.get("slug"));
        if (title == null || title.isBlank() || title.length() > 220) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Title is required (maximum 220 characters).");
        if (slug == null || !slug.matches("[a-z0-9]+(?:-[a-z0-9]+)*") || slug.length() > 180) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Slug must contain lowercase letters, numbers, and hyphens.");
        Map<String, Object> details = new LinkedHashMap<>(body);
        for (String field : Set.of("id", "title", "slug", "abstract", "category", "branch", "degree", "projectType", "thumbnailUrl", "featured", "displayOrder", "seoTitle", "metaDescription", "status", "published", "publishedAt", "createdAt", "updatedAt")) details.remove(field);
        p.update(slug, title, text(body.get("abstract")), text(body.get("category")), text(body.get("branch")), text(body.get("degree")),
            text(body.get("projectType")), text(body.get("thumbnailUrl")), Boolean.TRUE.equals(body.get("featured")), number(body.get("displayOrder")),
            text(body.get("seoTitle")), text(body.get("metaDescription")), json.writeValueAsString(details));
    }
    @SuppressWarnings("unchecked")
    private Map<String, Object> toMap(Project p) {
        Map<String, Object> result;
        try { result = new LinkedHashMap<>((Map<String, Object>) json.readValue(p.getDetailsJson(), Map.class)); }
        catch (RuntimeException ex) { result = new LinkedHashMap<>(); }
        result.put("id", p.getId()); result.put("slug", p.getSlug()); result.put("title", p.getTitle());
        put(result, "abstract", p.getAbstractText()); put(result, "category", p.getCategory()); put(result, "branch", p.getBranch());
        put(result, "degree", p.getDegree()); put(result, "projectType", p.getProjectType()); put(result, "thumbnailUrl", p.getThumbnailUrl());
        result.put("featured", p.isFeatured()); result.put("status", p.getStatus()); result.put("published", p.isPublished());
        result.put("displayOrder", p.getDisplayOrder()); put(result, "seoTitle", p.getSeoTitle()); put(result, "metaDescription", p.getMetaDescription());
        if (p.getPublishedAt() != null) result.put("publishedAt", p.getPublishedAt().toString());
        if (p.getUpdatedAt() != null) result.put("updatedAt", p.getUpdatedAt().toString());
        return result;
    }
    private static void put(Map<String, Object> map, String key, Object value) { if (value != null) map.put(key, value); }
    private static String text(Object o) { return o == null ? null : String.valueOf(o).trim(); }
    private static boolean blank(String s) { return s == null || s.isBlank(); }
    private static int number(Object o) { try { return o == null ? 0 : Integer.parseInt(String.valueOf(o)); } catch (NumberFormatException ex) { return 0; } }
}
