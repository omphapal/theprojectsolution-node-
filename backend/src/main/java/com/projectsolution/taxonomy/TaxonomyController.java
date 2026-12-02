package com.projectsolution.taxonomy;

import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.projectsolution.audit.AuditService;

@RestController
public class TaxonomyController {
    private final TaxonomyRepository taxonomies;
    private final AuditService audit;
    private static final Map<String, String> PUBLIC = Map.of("domains", "DOMAIN", "branches", "BRANCH", "degrees", "DEGREE", "project-types", "PROJECT_TYPE", "technologies", "TECHNOLOGY");
    private static final Map<String, String> ADMIN = Map.of("domains", "DOMAIN", "branches", "BRANCH", "technologies", "TECHNOLOGY");
    public TaxonomyController(TaxonomyRepository taxonomies, AuditService audit) { this.taxonomies = taxonomies; this.audit = audit; }

    @GetMapping({"/domains", "/branches", "/degrees", "/project-types", "/technologies"})
    public List<Map<String, Object>> publicList(jakarta.servlet.http.HttpServletRequest request) {
        String route = route(request); String kind = PUBLIC.get(route);
        return taxonomies.findByKindAndActiveTrueOrderByDisplayOrderAscNameAsc(kind).stream().map(t -> row(t, null)).toList();
    }

    @GetMapping({"/admin/domains", "/admin/branches", "/admin/technologies"})
    public Map<String, Object> adminList(jakarta.servlet.http.HttpServletRequest request,
        @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize,
        @RequestParam(required = false) String q) {
        String route = route(request).substring("admin/".length()); String kind = ADMIN.get(route);
        PageableBound bound = bounded(page, pageSize);
        Page<Taxonomy> data = q == null || q.isBlank()
            ? taxonomies.findByKind(kind, bound.pageable)
            : taxonomies.findByKindAndNameContainingIgnoreCaseOrKindAndSlugContainingIgnoreCase(kind, q.trim(), kind, q.trim(), bound.pageable);
        return Map.of("items", data.getContent().stream().map(t -> row(t, 0)).toList(), "total", data.getTotalElements(), "page", data.getNumber() + 1, "pageSize", data.getSize());
    }

    @PostMapping({"/admin/domains", "/admin/branches", "/admin/technologies"}) @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> create(jakarta.servlet.http.HttpServletRequest request, @RequestBody Map<String, Object> body) {
        String route = route(request).substring("admin/".length()); String kind = ADMIN.get(route);
        String slug = value(body, "slug"); String name = value(body, "name");
        if (slug == null || !slug.matches("[a-z0-9]+(?:-[a-z0-9]+)*") || name == null || name.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A valid slug and name are required.");
        Taxonomy item = new Taxonomy(kind);
        item.update(slug, name, value(body, "description"), value(body, "imageUrl"), integer(body.get("displayOrder")));
        Taxonomy saved = taxonomies.save(item); audit.record("CREATE", "TAXONOMY_" + kind, saved.getId()); return row(saved, 0);
    }

    private String route(jakarta.servlet.http.HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.startsWith("/") ? path.substring(1) : path;
    }
    private Map<String, Object> row(Taxonomy t, Integer count) {
        var m = new java.util.LinkedHashMap<String, Object>(); m.put("id", t.getId()); m.put("slug", t.getSlug()); m.put("name", t.getName());
        if (t.getDescription() != null) m.put("description", t.getDescription()); if (t.getImageUrl() != null) m.put("imageUrl", t.getImageUrl());
        if (count != null) m.put("projectCount", count); return m;
    }
    private static String value(Map<String, Object> m, String key) { Object v = m.get(key); return v == null ? null : String.valueOf(v).trim(); }
    private static int integer(Object n) { try { return n == null ? 0 : Integer.parseInt(String.valueOf(n)); } catch (NumberFormatException ex) { return 0; } }
    private static PageableBound bounded(int page, int size) { return new PageableBound(PageRequest.of(Math.max(page - 1, 0), Math.min(Math.max(size, 1), 100), Sort.by("displayOrder").ascending().and(Sort.by("name").ascending()))); }
    private record PageableBound(org.springframework.data.domain.Pageable pageable) {}
}
