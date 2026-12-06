package com.projectsolution.catalogue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

/**
 * Read side of the public catalogue. Returns teaser fields only: never features, deliverables or any other
 * detail that sits behind the project-interest form (see lead.LeadService#details).
 */
@Repository
public class CatalogueStore {
    /** Domain priority: IoT and embedded first. Used for default ordering and as a tie-break, never above relevance. */
    static final List<String> DOMAIN_ORDER = List.of("iot", "embedded", "robotics", "ai-ml", "data-science", "android", "python", "web", "blockchain");
    private static final Duration TTL = Duration.ofSeconds(60);
    private static final Set<String> STOP = Set.of("with", "using", "based", "system", "project", "projects", "that", "this", "from", "into", "want", "need", "should", "would", "which", "have", "build", "create", "develop", "app", "and", "the", "for");

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private volatile List<Teaser> cache;
    private volatile Instant cachedAt = Instant.EPOCH;

    public CatalogueStore(JdbcTemplate jdbc, JsonMapper json) { this.jdbc = jdbc; this.json = json; }

    public record Teaser(long id, String slug, String title, String abstractText, String kind, String contentStatus, String domain,
                         List<String> secondaryDomains, List<String> themes, List<String> technologies, String category, String branch,
                         boolean featured, int displayOrder, Map<String, Object> visual, Map<String, Object> card, Map<String, Object> hero) {
        public Map<String, Object> toMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("slug", slug); m.put("title", title); if (abstractText != null) m.put("abstract", abstractText);
            m.put("kind", kind); m.put("contentStatus", contentStatus); m.put("domain", domain); m.put("secondaryDomains", secondaryDomains);
            m.put("themes", themes); m.put("technologies", technologies); if (category != null) m.put("category", category);
            if (branch != null) m.put("branch", branch); m.put("featured", featured); m.put("visual", visual);
            if (card != null) m.put("card", card); if (hero != null) m.put("hero", hero);
            return m;
        }
        /**
         * What a visitor sees before the catalogue is unlocked: enough to count and group projects (domain, kind,
         * themes, stack, illustration) but nothing that names one: no slug, title or abstract.
         */
        public Map<String, Object> lockedMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("kind", kind); m.put("domain", domain); m.put("secondaryDomains", secondaryDomains); m.put("themes", themes);
            m.put("technologies", technologies); if (branch != null) m.put("branch", branch); m.put("visual", visual);
            return m;
        }
        /** The public, indexable teaser of one project page: its title and a one-line summary. */
        public Map<String, Object> publicMap() {
            Map<String, Object> m = toMap();
            String summary = summary(abstractText);
            if (summary == null) m.remove("abstract"); else m.put("abstract", summary);
            return m;
        }
        String haystack() { return (title + " " + (abstractText == null ? "" : abstractText) + " " + String.join(" ", technologies) + " " + String.join(" ", themes)).toLowerCase(Locale.ROOT); }
        boolean inDomain(String d) { return d.equals(domain) || secondaryDomains.contains(d); }
    }

    public void invalidate() { cachedAt = Instant.EPOCH; }

    public List<Teaser> all() {
        List<Teaser> c = cache;
        if (c != null && cachedAt.plus(TTL).isAfter(Instant.now())) return c;
        Map<Long, List<String>> secondary = new LinkedHashMap<>(), themes = new LinkedHashMap<>();
        for (Map<String, Object> r : jdbc.queryForList("""
            SELECT pt.project_id, t.kind, t.slug, pt.role FROM project_taxonomies pt JOIN taxonomies t ON t.id = pt.taxonomy_id
            WHERE (t.kind = 'DOMAIN' AND pt.role = 'SECONDARY') OR t.kind = 'THEME' ORDER BY t.display_order, t.slug""")) {
            long id = ((Number) r.get("project_id")).longValue();
            ("THEME".equals(r.get("kind")) ? themes : secondary).computeIfAbsent(id, k -> new ArrayList<>()).add(String.valueOf(r.get("slug")));
        }
        Map<Long, Map<String, Map<String, Object>>> media = new LinkedHashMap<>();
        for (Map<String, Object> r : jdbc.queryForList("SELECT project_id, purpose, media_kind, asset_path, alt_text, source, licence, licence_url FROM project_media WHERE purpose IN ('CARD','HERO') ORDER BY display_order, id")) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("kind", r.get("media_kind")); m.put("path", r.get("asset_path")); m.put("alt", r.get("alt_text")); m.put("source", r.get("source")); m.put("licence", r.get("licence"));
            if (r.get("licence_url") != null) m.put("licenceUrl", r.get("licence_url"));
            media.computeIfAbsent(((Number) r.get("project_id")).longValue(), k -> new LinkedHashMap<>()).putIfAbsent(String.valueOf(r.get("purpose")), m);
        }
        List<Teaser> out = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList("""
            SELECT id, slug, title, abstract, catalogue_kind, content_status, primary_domain, category, branch, featured, display_order, details_json, thumbnail_url
            FROM projects WHERE published = TRUE AND status = 'PUBLISHED'""")) {
            long id = ((Number) r.get("id")).longValue();
            Map<String, Object> details = parse(r.get("details_json"));
            String domain = r.get("primary_domain") == null ? guessDomain(String.valueOf(r.get("category"))) : String.valueOf(r.get("primary_domain"));
            Map<String, Map<String, Object>> m = media.getOrDefault(id, Map.of());
            Object thumb = r.get("thumbnail_url");
            if (thumb != null && !String.valueOf(thumb).isBlank()) {
                // An image chosen in the admin's project editor replaces the illustration on the card and page.
                Map<String, Map<String, Object>> withThumb = new LinkedHashMap<>(m);
                Map<String, Object> photo = new LinkedHashMap<>();
                photo.put("kind", "UPLOAD"); photo.put("path", String.valueOf(thumb));
                Object alt = details.get("thumbnailAlt");
                photo.put("alt", alt == null || String.valueOf(alt).isBlank() ? String.valueOf(r.get("title")) : String.valueOf(alt));
                withThumb.put("CARD", photo); withThumb.put("HERO", photo);
                m = withThumb;
            }
            out.add(new Teaser(id, String.valueOf(r.get("slug")), String.valueOf(r.get("title")), (String) r.get("abstract"),
                "TOPIC".equals(r.get("catalogue_kind")) ? "topic" : "detailed", String.valueOf(r.get("content_status")), domain,
                secondary.getOrDefault(id, List.of()), themes.getOrDefault(id, List.of()), strings(details.get("technologies")),
                (String) r.get("category"), (String) r.get("branch"), Boolean.TRUE.equals(r.get("featured")) || Integer.valueOf(1).equals(r.get("featured")),
                ((Number) r.get("display_order")).intValue(), mapOf(details.get("visual")), m.get("CARD"), m.get("HERO")));
        }
        out.sort(defaultOrder());
        cache = List.copyOf(out); cachedAt = Instant.now();
        return cache;
    }

    static Comparator<Teaser> defaultOrder() {
        return Comparator.<Teaser>comparingInt(t -> rank(t.domain()))
            .thenComparing(t -> !"detailed".equals(t.kind()))
            .thenComparing(t -> !t.featured())
            .thenComparingInt(Teaser::displayOrder)
            .thenComparing(Teaser::slug);
    }
    static int rank(String domain) { int i = DOMAIN_ORDER.indexOf(domain); return i < 0 ? DOMAIN_ORDER.size() : i; }

    public Teaser bySlug(String slug) { return all().stream().filter(t -> t.slug().equals(slug)).findFirst().orElse(null); }

    /** Filter and search. With a query, relevance decides; IoT priority only breaks ties. */
    public List<Teaser> search(String domain, String theme, String technology, String kind, String q) {
        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        String qKey = CatalogueText.titleKey(query);
        List<String> tokens = Arrays.stream(qKey.split(" ")).filter(w -> w.length() > 1).toList();
        record Hit(Teaser t, int score) {}
        List<Hit> hits = new ArrayList<>();
        for (Teaser t : all()) {
            if (domain != null && !domain.isBlank() && !t.inDomain(domain)) continue;
            if (theme != null && !theme.isBlank() && !t.themes().contains(theme)) continue;
            if (kind != null && !kind.isBlank() && !kind.equals(t.kind())) continue;
            if (technology != null && !technology.isBlank()) {
                String tech = technology.toLowerCase(Locale.ROOT);
                if (t.technologies().stream().noneMatch(x -> x.toLowerCase(Locale.ROOT).contains(tech) || CatalogueText.slugify(x).equals(tech))
                    && !t.title().toLowerCase(Locale.ROOT).contains(tech)) continue;
            }
            int score = 0;
            if (!tokens.isEmpty()) {
                String titleKey = CatalogueText.titleKey(t.title()), hay = t.haystack();
                if (titleKey.equals(qKey)) score += 100;
                else if (titleKey.startsWith(qKey)) score += 60;
                long inTitle = tokens.stream().filter(titleKey::contains).count();
                long inHay = tokens.stream().filter(hay::contains).count();
                if (inHay < tokens.size()) continue;
                score += (int) (inTitle * 10 + inHay * 4);
            }
            hits.add(new Hit(t, score));
        }
        Comparator<Hit> order = Comparator.<Hit>comparingInt(h -> -h.score());
        order = order.thenComparing(Hit::t, defaultOrder());
        return hits.stream().sorted(order).map(Hit::t).toList();
    }

    public List<Map<String, Object>> domainCounts() {
        Map<String, Long> primary = all().stream().collect(Collectors.groupingBy(Teaser::domain, Collectors.counting()));
        return jdbc.queryForList("SELECT slug, name FROM taxonomies WHERE kind = 'DOMAIN' AND active = TRUE ORDER BY display_order, name").stream().map(r -> {
            String slug = String.valueOf(r.get("slug"));
            Map<String, Object> m = new LinkedHashMap<>(); m.put("slug", slug); m.put("name", r.get("name"));
            m.put("count", primary.getOrDefault(slug, 0L));
            m.put("related", all().stream().filter(t -> t.secondaryDomains().contains(slug)).count());
            return m;
        }).toList();
    }

    public List<Map<String, Object>> themeCounts(String domain) {
        List<Teaser> scope = all().stream().filter(t -> domain == null || domain.isBlank() || t.inDomain(domain)).toList();
        return jdbc.queryForList("SELECT slug, name FROM taxonomies WHERE kind = 'THEME' AND active = TRUE ORDER BY display_order, name").stream().map(r -> {
            String slug = String.valueOf(r.get("slug"));
            Map<String, Object> m = new LinkedHashMap<>(); m.put("slug", slug); m.put("name", r.get("name"));
            m.put("count", scope.stream().filter(t -> t.themes().contains(slug)).count());
            return m;
        }).toList();
    }

    /** THEME taxonomy slug -> display name. */
    public Map<String, String> themeNames() {
        Map<String, String> m = new LinkedHashMap<>();
        for (Map<String, Object> r : jdbc.queryForList("SELECT slug, name FROM taxonomies WHERE kind = 'THEME' AND active = TRUE ORDER BY display_order, name"))
            m.put(String.valueOf(r.get("slug")), String.valueOf(r.get("name")));
        return m;
    }

    /** Step 2 of Unlock Projects: project types that really exist in the domain, with counts (see ProjectTypes). */
    public List<ProjectTypes.Type> projectTypes(String domain) { return ProjectTypes.forDomain(domain, all(), themeNames()); }

    public List<Map<String, Object>> recommend(String domain, List<String> technologies, String requirements, String branch, int limit, boolean locked) {
        return recommend(domain, null, technologies, requirements, branch, limit, locked);
    }

    /** Rule-based recommendations over the real catalogue. Every point carries a human-readable reason. Locked callers get no names. */
    public List<Map<String, Object>> recommend(String domain, String projectType, List<String> technologies, String requirements, String branch, int limit, boolean locked) {
        String typeLabel = ProjectTypes.label(domain, projectType, projectType != null && projectType.startsWith("theme:") ? themeNames() : Map.of());
        // Technologies may be free text (custom entries), so each pattern is compiled once, not once per project.
        Map<String, java.util.regex.Pattern> techPatterns = new LinkedHashMap<>();
        for (String tech : technologies == null ? List.<String>of() : technologies) {
            String k = tech.toLowerCase(Locale.ROOT).trim();
            if (!k.isEmpty()) techPatterns.computeIfAbsent(k, x -> java.util.regex.Pattern.compile("\\b" + java.util.regex.Pattern.quote(x) + "\\b"));
        }
        Set<String> words = new LinkedHashSet<>();
        if (requirements != null) for (String w : CatalogueText.titleKey(requirements).split(" ")) if (w.length() >= 4 && !STOP.contains(w)) words.add(w);
        boolean hardwareDomain = Set.of("iot", "embedded", "robotics").contains(domain);
        boolean electronicsBranch = branch != null && branch.toLowerCase(Locale.ROOT).matches(".*(electronic|electrical|instrument|e&tc|entc|mechatronic).*");
        record Scored(Teaser t, int score, List<String> reasons) {}
        List<Scored> scored = new ArrayList<>();
        for (Teaser t : all()) {
            int score = 0; List<String> reasons = new ArrayList<>();
            if (domain != null && !domain.isBlank()) {
                if (domain.equals(t.domain()) || ("iot".equals(domain) && "embedded".equals(t.domain()))) { score += 40; reasons.add("In your chosen domain"); }
                else if (t.secondaryDomains().contains(domain)) { score += 22; reasons.add("Also relevant to your chosen domain"); }
                else if (hardwareDomain && Set.of("iot", "embedded", "robotics").contains(t.domain())) { score += 12; reasons.add("Related hardware project"); }
                else continue;
            }
            if (typeLabel != null && ProjectTypes.matches(domain, projectType, t)) { score += 25; reasons.add("Fits the project type you chose: " + typeLabel); }
            String hay = t.haystack();
            for (String tech : technologies == null ? List.<String>of() : technologies) {
                String k = tech.toLowerCase(Locale.ROOT).trim();
                if (k.isEmpty()) continue;
                boolean hit = t.technologies().stream().anyMatch(x -> x.toLowerCase(Locale.ROOT).contains(k)) || techPatterns.get(k).matcher(hay).find();
                if (hit) { score += 15; reasons.add("Uses " + tech + ", which you selected"); }
            }
            int wordPoints = 0; List<String> matched = new ArrayList<>();
            for (String w : words) if (hay.contains(w) && wordPoints < 30) { wordPoints += 10; matched.add(w); }
            if (!matched.isEmpty()) { score += wordPoints; reasons.add("Matches your requirements: " + String.join(", ", matched)); }
            if ("detailed".equals(t.kind())) { score += 8; reasons.add("Full project details and deliverables available"); }
            if (electronicsBranch && hardwareDomain && Set.of("iot", "embedded", "robotics").contains(t.domain())) { score += 5; reasons.add("Suits an electronics/electrical branch"); }
            if (score > 0) scored.add(new Scored(t, score, reasons));
        }
        return scored.stream()
            .sorted(Comparator.<Scored>comparingInt(s -> -s.score()).thenComparing(Scored::t, defaultOrder()))
            .limit(Math.max(1, Math.min(limit, 12)))
            .map(s -> { Map<String, Object> m = locked ? s.t().lockedMap() : s.t().toMap(); m.put("score", s.score()); m.put("reasons", s.reasons()); return m; })
            .toList();
    }

    /** First sentence of an abstract, at most 180 characters, cut on a word boundary. */
    static String summary(String text) {
        if (text == null || text.isBlank()) return null;
        String t = text.strip().replaceAll("\\s+", " ");
        int end = t.indexOf(". ");
        if (end > 0) t = t.substring(0, end + 1);
        if (t.length() <= 180) return t;
        int cut = t.lastIndexOf(' ', 177);
        return t.substring(0, cut > 80 ? cut : 177).replaceAll("[,;:\\s]+$", "") + "…";
    }

    /** Display name of a domain taxonomy (falls back to the slug). */
    public String domainName(String slug) {
        if (slug == null) return null;
        List<String> names = jdbc.queryForList("SELECT name FROM taxonomies WHERE kind = 'DOMAIN' AND slug = ?", String.class, slug);
        return names.isEmpty() ? slug : names.get(0);
    }

    public boolean isDomain(String slug) { return slug != null && DOMAIN_ORDER.contains(slug); }

    private static String guessDomain(String category) {
        String c = category == null ? "" : category.toLowerCase(Locale.ROOT);
        if (c.contains("android")) return "android";
        if (c.contains("block")) return "blockchain";
        if (c.contains("iot") || c.contains("embedded")) return "iot";
        if (c.contains("ai") || c.contains("ml") || c.contains("machine")) return "ai-ml";
        if (c.contains("python")) return "python";
        return "web";
    }
    @SuppressWarnings("unchecked")
    private Map<String, Object> parse(Object raw) {
        try { return raw == null ? Map.of() : json.readValue(String.valueOf(raw), Map.class); } catch (RuntimeException ex) { return Map.of(); }
    }
    @SuppressWarnings("unchecked")
    private static Map<String, Object> mapOf(Object o) { return o instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of(); }
    private static List<String> strings(Object o) {
        if (!(o instanceof List<?> l)) return List.of();
        return l.stream().filter(x -> x != null).map(String::valueOf).toList();
    }
}
