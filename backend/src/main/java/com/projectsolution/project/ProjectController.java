package com.projectsolution.project;

import com.projectsolution.lead.LeadService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class ProjectController {
    private final ProjectService projects;
    private final LeadService leads;
    public ProjectController(ProjectService projects, LeadService leads) { this.projects = projects; this.leads = leads; }

    /** Legacy lists name projects, so like /catalogue/projects they need an unlocked catalogue (a lead session). */
    private void requireAccess(HttpServletRequest request) {
        if (!leads.hasAccess(request)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "CATALOGUE_LOCKED");
    }

    @GetMapping("/projects")
    public Map<String, Object> publicList(@RequestParam(required = false) String q,
        @RequestParam(required = false) String category, @RequestParam(required = false) String branch,
        @RequestParam(required = false) String degree, @RequestParam(required = false) String type,
        @RequestParam(required = false) String technology, @RequestParam(required = false) Boolean featured,
        @RequestParam(required = false) String sort, @RequestParam(defaultValue = "1") int page,
        @RequestParam(defaultValue = "20") int pageSize, HttpServletRequest request) { requireAccess(request); return page(projects.find(true, q, category, branch, degree, type, technology, Boolean.TRUE.equals(featured), null, sort, page, pageSize)); }

    @GetMapping("/projects/{slug}") public Map<String, Object> publicDetail(@PathVariable String slug) { return projects.bySlug(slug); }

    @GetMapping("/projects/{slug}/related")
    public Map<String, Object> related(@PathVariable String slug, @RequestParam(defaultValue = "1") int page,
                                        @RequestParam(defaultValue = "6") int pageSize, HttpServletRequest request) {
        requireAccess(request);
        Map<String, Object> current = projects.bySlug(slug);
        String category = String.valueOf(current.getOrDefault("category", ""));
        return page(projects.find(true, null, category.isBlank() ? null : category, null, null, null, null, false, null, "featured", page, Math.min(pageSize, 12)));
    }

    @GetMapping("/admin/projects")
    public Map<String, Object> adminList(@RequestParam(required = false) String q,
        @RequestParam(required = false) String category, @RequestParam(required = false) String status,
        @RequestParam(required = false) String sort, @RequestParam(defaultValue = "1") int page,
        @RequestParam(defaultValue = "20") int pageSize) { return page(projects.find(false, q, category, null, null, null, null, false, status, sort, page, pageSize)); }

    @PostMapping("/admin/projects") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> create(@RequestBody Map<String, Object> body) { return projects.create(body); }
    @GetMapping("/admin/projects/{id}") public Map<String, Object> get(@PathVariable long id) { return projects.byId(id); }
    @PutMapping("/admin/projects/{id}") public Map<String, Object> update(@PathVariable long id, @RequestBody Map<String, Object> body) { return projects.update(id, body); }
    @PatchMapping("/admin/projects/{id}/publish") public Map<String, Object> publish(@PathVariable long id, @RequestBody Map<String, Boolean> body) {
        if (body.get("published") == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "published is required");
        return projects.publish(id, body.get("published"));
    }
    @PatchMapping("/admin/projects/{id}/status") public Map<String, Object> status(@PathVariable long id, @RequestBody Map<String, String> body) {
        return projects.status(id, body.get("status"));
    }

    private Map<String, Object> page(Page<Map<String, Object>> data) {
        return Map.of("items", data.getContent(), "total", data.getTotalElements(), "page", data.getNumber() + 1, "pageSize", data.getSize());
    }
}
