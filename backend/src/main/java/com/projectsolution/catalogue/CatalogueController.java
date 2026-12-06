package com.projectsolution.catalogue;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.projectsolution.lead.LeadService;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Catalogue read API.
 *
 * The catalogue is locked until a visitor submits one short form (any of /leads/catalogue, /leads/interest or /leads/custom).
 *  - GET /catalogue/projects: with a lead session, teaser records (titles, abstracts); without one, the same records in their
 *    locked shape (domain, kind, themes, stack; no slug, title or abstract), so lists can show real counts but no names.
 *  - GET /catalogue/projects/{slug}: always public. One project's title and a one-line summary, for search engines and
 *    visitors arriving from a search result. Full details: GET /catalogue/projects/{slug}/details (lead.LeadController).
 *  - GET /catalogue/sitemap: slugs only, so project pages can be listed in the sitemap.
 */
@RestController
@RequestMapping("/catalogue")
public class CatalogueController {
    private final CatalogueStore store;
    private final LeadService leads;
    public CatalogueController(CatalogueStore store, LeadService leads) { this.store = store; this.leads = leads; }

    @GetMapping("/projects")
    public ResponseEntity<Map<String, Object>> list(@RequestParam(required = false) String domain, @RequestParam(required = false) String theme,
                                                    @RequestParam(required = false) String technology, @RequestParam(required = false) String kind,
                                                    @RequestParam(required = false) String q, @RequestParam(defaultValue = "1") int page,
                                                    @RequestParam(defaultValue = "24") int pageSize, HttpServletRequest request) {
        String query = q == null ? null : q.substring(0, Math.min(q.length(), 120));
        List<CatalogueStore.Teaser> all = store.search(domain, theme, technology, kind, query);
        int size = Math.max(1, Math.min(pageSize, 1000));
        // long arithmetic: a large ?page= must give an empty page, not an int overflow and a 500.
        int from = (int) Math.min((Math.max(page, 1) - 1L) * size, all.size()), to = (int) Math.min((long) from + size, all.size());
        boolean unlocked = leads.hasAccess(request);
        List<Map<String, Object>> items = all.subList(from, to).stream()
            .map(t -> unlocked ? t.toMap() : t.lockedMap()).toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("locked", !unlocked);
        body.put("items", items); body.put("total", all.size()); body.put("page", Math.max(page, 1)); body.put("pageSize", size);
        // The response differs per visitor, so it must never be stored by a shared cache.
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).header("Vary", "Cookie").body(body);
    }

    @GetMapping("/projects/{slug}")
    public Map<String, Object> teaser(@PathVariable String slug) {
        CatalogueStore.Teaser t = store.bySlug(slug);
        if (t == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found");
        return t.publicMap();
    }

    @GetMapping("/sitemap")
    public List<Map<String, Object>> sitemap() {
        return store.all().stream().map(t -> Map.<String, Object>of("slug", t.slug(), "kind", t.kind())).toList();
    }

    @GetMapping("/domains")
    public List<Map<String, Object>> domains() { return store.domainCounts(); }

    @GetMapping("/themes")
    public List<Map<String, Object>> themes(@RequestParam(required = false) String domain) { return store.themeCounts(domain); }

    /** Customisation wizard step 6. Answers stay in the request; nothing is stored until the enquiry is submitted. */
    @PostMapping("/recommend")
    public Map<String, Object> recommend(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        String domain = text(body.get("domain"), 64);
        List<String> tech = body.get("technologies") instanceof List<?> l ? l.stream().limit(20).map(x -> text(x, 60)).filter(x -> x != null && !x.isBlank()).toList() : List.of();
        String requirements = text(body.get("requirements"), 2000);
        String branch = text(body.get("branch"), 140);
        String projectType = text(body.get("projectType"), 64);
        boolean unlocked = leads.hasAccess(request);
        return Map.of("locked", !unlocked, "items", store.recommend(domain, projectType, tech, requirements, branch, 6, !unlocked));
    }

    /**
     * Unlock Projects step 2: the project types that exist in a domain, with real counts. Labels and counts only, so it is
     * public. An unknown domain gets an empty list (the client then offers only "custom" and "not sure").
     */
    @GetMapping("/project-types")
    public ResponseEntity<Map<String, Object>> projectTypes(@RequestParam(required = false) String domain) {
        String d = domain == null ? null : domain.trim().toLowerCase(java.util.Locale.ROOT);
        List<Map<String, Object>> items = d == null || !store.isDomain(d) ? List.of() : store.projectTypes(d).stream().map(ProjectTypes.Type::toMap).toList();
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(java.time.Duration.ofMinutes(5)).cachePublic()).body(Map.of("domain", d == null ? "" : d, "items", items));
    }

    private static String text(Object o, int max) {
        if (o == null) return null;
        String s = String.valueOf(o).trim();
        return s.length() > max ? s.substring(0, max) : s;
    }
}
