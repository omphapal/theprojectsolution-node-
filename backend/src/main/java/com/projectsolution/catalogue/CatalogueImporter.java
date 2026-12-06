package com.projectsolution.catalogue;

import java.io.IOException;
import java.io.InputStream;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * Imports catalogue-dataset.json (built by scripts/build-catalogue-dataset.mjs) into MySQL.
 *
 * <ul>
 *   <li>Transactional: the whole import commits or nothing does. A dry run executes the same statements and rolls back.</li>
 *   <li>Idempotent: every source reference is unique, so re-running links nothing twice and creates no duplicate project.</li>
 *   <li>Non-destructive: existing projects are matched by source reference, slug or exact title key and are never
 *       overwritten; only missing catalogue fields, source references, taxonomy links and media are added.</li>
 *   <li>Strict: an invalid record aborts the import and is reported; nothing is skipped silently.</li>
 * </ul>
 */
@Service
public class CatalogueImporter {
    public static final String DATASET = "catalogue/catalogue-dataset.json";
    private static final Set<String> CONTENT_STATUSES = Set.of("TOPIC_ONLY", "NEEDS_DESCRIPTION", "NEEDS_TECHNICAL_REVIEW", "READY_FOR_PUBLICATION", "PUBLISHED");
    private static final Map<String, String[]> PHOTOS = Map.of(
        "raspberry-pi-lights", new String[]{"Raspberry Pi 4 single-board computer lit in pink and purple light", "ReadyPlayerEmma / Wikimedia Commons", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0/", "1600", "1199"},
        "arduino-uno", new String[]{"Close-up of a blue Arduino Uno microcontroller board", "JrawX / Wikimedia Commons", "CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/", "1600", "1203"},
        "esp32-devboard", new String[]{"ESP32 Wi-Fi development board on a white background", "Ubahnverleih / Wikimedia Commons", "CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/", "1600", "1251"},
        "nodemcu", new String[]{"NodeMCU ESP8266 development board resting on a datasheet", "Vowstar / Wikimedia Commons", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", "1600", "1067"},
        "line-follower", new String[]{"Small line-following robot on a black-line competition track", "Celesta IITPatna / Wikimedia Commons", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", "1600", "1067"},
        "robot-arm", new String[]{"Student-built robotic hand with servo motors wired to a breadboard", "Луната1999 / Wikimedia Commons", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", "1600", "1200"},
        "drone-flight", new String[]{"White camera drone hovering against a pale sky", "Josh Sorenson / Wikimedia Commons", "CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/", "1600", "1067"});

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final TransactionTemplate tx;

    public CatalogueImporter(JdbcTemplate jdbc, JsonMapper json, PlatformTransactionManager txm) {
        this.jdbc = jdbc; this.json = json; this.tx = new TransactionTemplate(txm);
    }

    public ImportReport run(boolean dryRun) {
        Map<String, Object> dataset = load();
        ImportReport report = new ImportReport(dryRun, String.valueOf(dataset.get("checksum")));
        List<Map<String, Object>> projects = list(dataset.get("projects"));
        report.sourceRecords = projects.size();
        for (Map<String, Object> p : projects) report.sourceReferences += list(p.get("sources")).size();
        Map<String, Object> counts = map(dataset.get("counts"));
        report.expectedRecords = num(counts.get("records"));
        report.expectedSourceReferences = num(counts.get("sourceReferences"));

        validate(dataset, projects, report);
        if (!report.invalid.isEmpty()) { report.outcome = "ABORTED: invalid records"; return report; }

        try {
            tx.executeWithoutResult(status -> {
                apply(dataset, projects, report);
                verify(projects, report);
                if (dryRun) status.setRollbackOnly();
            });
            report.outcome = dryRun ? "DRY RUN: rolled back, nothing written" : "COMMITTED";
        } catch (RuntimeException ex) {
            report.outcome = "FAILED and rolled back: " + ex.getMessage();
            report.failed = true;
        }
        return report;
    }

    private void validate(Map<String, Object> dataset, List<Map<String, Object>> projects, ImportReport report) {
        Set<String> domains = new java.util.HashSet<>();
        for (Map<String, Object> d : list(dataset.get("domains"))) domains.add(String.valueOf(d.get("slug")));
        Set<String> slugs = new java.util.HashSet<>(), refs = new java.util.HashSet<>();
        for (Map<String, Object> p : projects) {
            String slug = str(p.get("slug")), title = str(p.get("title")), domain = str(p.get("domain"));
            List<String> problems = new ArrayList<>();
            if (slug == null || !slug.matches("[a-z0-9]+(?:-[a-z0-9]+)*") || slug.length() > 180) problems.add("invalid slug");
            else if (!slugs.add(slug)) problems.add("slug repeated in dataset");
            if (title == null || title.isBlank() || title.length() > 220) problems.add("missing or over-long title");
            if (domain == null || !domains.contains(domain)) problems.add("unknown domain '" + domain + "'");
            if (!CONTENT_STATUSES.contains(str(p.get("contentStatus")))) problems.add("invalid content status");
            List<Map<String, Object>> sources = list(p.get("sources"));
            if (sources.isEmpty()) problems.add("no source reference");
            for (Map<String, Object> s : sources) if (!refs.add(str(s.get("ref")))) problems.add("source reference " + s.get("ref") + " repeated");
            if (domain != null && !domains.contains(domain)) report.uncategorized.add(title);
            if (!problems.isEmpty()) report.invalid.add(title + " (" + slug + "): " + String.join(", ", problems));
        }
        if (report.expectedRecords != projects.size()) report.invalid.add("dataset says " + report.expectedRecords + " records but contains " + projects.size());
        if (report.expectedSourceReferences != report.sourceReferences) report.invalid.add("dataset says " + report.expectedSourceReferences + " source references but contains " + report.sourceReferences);
    }

    private void apply(Map<String, Object> dataset, List<Map<String, Object>> projects, ImportReport report) {
        Long batchId = null;
        if (!report.dryRun) {
            GeneratedKeyHolder key = new GeneratedKeyHolder();
            jdbc.update(c -> {
                var ps = c.prepareStatement("INSERT INTO import_batches (batch_key, dataset_checksum, mode, status) VALUES (?, ?, 'APPLY', 'RUNNING')", new String[]{"id"});
                ps.setString(1, "catalogue-" + report.checksum + "-" + Instant.now().toEpochMilli()); ps.setString(2, report.checksum); return ps;
            }, key);
            batchId = Objects.requireNonNull(key.getKey()).longValue();
            report.batchId = batchId;
        }

        // Taxonomies: never rename an existing (possibly admin-edited) term.
        for (Map<String, Object> d : list(dataset.get("domains"))) report.taxonomiesCreated += jdbc.update(
            "INSERT IGNORE INTO taxonomies (kind, slug, name, display_order) VALUES ('DOMAIN', ?, ?, ?)", d.get("slug"), d.get("name"), num(d.get("order")));
        for (Map<String, Object> t : list(dataset.get("themes"))) report.taxonomiesCreated += jdbc.update(
            "INSERT IGNORE INTO taxonomies (kind, slug, name, display_order) VALUES ('THEME', ?, ?, ?)", t.get("slug"), t.get("name"), num(t.get("order")));
        Map<String, String> techNames = new LinkedHashMap<>();
        for (Map<String, Object> p : projects) for (Object t : list(p.get("technologies"))) {
            String name = String.valueOf(t).trim(); String slug = CatalogueText.slugify(name);
            if (!slug.isEmpty() && name.length() <= 180) techNames.putIfAbsent(slug, name);
        }
        for (var e : techNames.entrySet()) report.taxonomiesCreated += jdbc.update(
            "INSERT IGNORE INTO taxonomies (kind, slug, name) VALUES ('TECHNOLOGY', ?, ?)", e.getKey(), e.getValue());
        Map<String, Long> taxonomyIds = new HashMap<>();
        for (Map<String, Object> row : jdbc.queryForList("SELECT id, kind, slug FROM taxonomies WHERE kind IN ('DOMAIN','THEME','TECHNOLOGY')"))
            taxonomyIds.put(row.get("kind") + ":" + row.get("slug"), ((Number) row.get("id")).longValue());

        // Existing rows without a title key (admin-created before V3) get one, so exact duplicates are found.
        for (Map<String, Object> row : jdbc.queryForList("SELECT id, title FROM projects WHERE title_key IS NULL"))
            report.existingTitleKeysFilled += jdbc.update("UPDATE projects SET title_key = ? WHERE id = ?", CatalogueText.titleKey(str(row.get("title"))), row.get("id"));

        Map<String, Long> idBySlug = new HashMap<>();
        Timestamp now = Timestamp.from(Instant.now());
        for (Map<String, Object> p : projects) {
            List<Map<String, Object>> sources = list(p.get("sources"));
            String titleKey = CatalogueText.titleKey(str(p.get("title")));
            Long projectId = null; String matchedBy = null;
            for (Map<String, Object> s : sources) {
                List<Long> found = jdbc.queryForList("SELECT project_id FROM project_sources WHERE source_ref = ?", Long.class, s.get("ref"));
                if (!found.isEmpty()) { projectId = found.get(0); matchedBy = "source reference"; break; }
            }
            String slug = str(p.get("slug"));
            if (projectId == null) {
                List<Map<String, Object>> bySlug = jdbc.queryForList("SELECT id, title_key FROM projects WHERE slug = ?", slug);
                if (!bySlug.isEmpty() && titleKey.equals(bySlug.get(0).get("title_key"))) { projectId = ((Number) bySlug.get(0).get("id")).longValue(); matchedBy = "slug"; }
                else if (!bySlug.isEmpty()) { slug = freeSlug(slug); report.slugCollisions.add(p.get("slug") + " -> " + slug); }
            }
            if (projectId == null) {
                List<Long> byKey = jdbc.queryForList("SELECT id FROM projects WHERE title_key = ? ORDER BY id LIMIT 1", Long.class, titleKey);
                if (!byKey.isEmpty()) { projectId = byKey.get(0); matchedBy = "exact title"; report.exactDuplicatesOfExisting.add(str(p.get("title"))); }
            }

            if (projectId == null) {
                projectId = insertProject(p, slug, titleKey, batchId, now);
                linkSources(projectId, sources, batchId);
                report.inserted++;
                if ("TOPIC_ONLY".equals(str(p.get("contentStatus")))) report.needsMoreInformation++;
            } else {
                int changed = jdbc.update("UPDATE projects SET title_key = COALESCE(title_key, ?), primary_domain = COALESCE(primary_domain, ?) WHERE id = ? AND (title_key IS NULL OR primary_domain IS NULL)",
                    titleKey, p.get("domain"), projectId);
                int linked = linkSources(projectId, sources, batchId);
                if (changed + linked > 0) { report.updated++; report.updatedTitles.add(p.get("title") + " (matched by " + matchedBy + ")"); }
                else report.unchanged++;
            }
            idBySlug.put(str(p.get("slug")), projectId);
            if (sources.size() > 1) report.mergedExactDuplicates.add(p.get("title") + " — " + sources.size() + " source occurrences");

            link(projectId, taxonomyIds.get("DOMAIN:" + p.get("domain")), "PRIMARY");
            for (Object d : list(p.get("secondaryDomains"))) link(projectId, taxonomyIds.get("DOMAIN:" + d), "SECONDARY");
            for (Object t : list(p.get("themes"))) link(projectId, taxonomyIds.get("THEME:" + t), "TAG");
            for (Object t : list(p.get("technologies"))) link(projectId, taxonomyIds.get("TECHNOLOGY:" + CatalogueText.slugify(String.valueOf(t))), "TAG");
            media(projectId, p);
        }

        for (Map<String, Object> n : list(dataset.get("nearDuplicateCandidates"))) {
            Long a = idBySlug.get(str(n.get("a"))), b = idBySlug.get(str(n.get("b")));
            report.nearDuplicates.add(n.get("aTitle") + "  ↔  " + n.get("bTitle") + "  (" + n.get("similarity") + ")");
            if (a != null && b != null && !a.equals(b)) jdbc.update("INSERT IGNORE INTO project_duplicate_candidates (project_a_id, project_b_id, similarity) VALUES (?, ?, ?)",
                Math.min(a, b), Math.max(a, b), n.get("similarity"));
        }

        if (batchId != null) jdbc.update("UPDATE import_batches SET status = 'COMPLETED', finished_at = CURRENT_TIMESTAMP(6), summary_json = ? WHERE id = ?",
            json.writeValueAsString(report.summary()), batchId);
    }

    private long insertProject(Map<String, Object> p, String slug, String titleKey, Long batchId, Timestamp now) {
        boolean detailed = "detailed".equals(p.get("kind"));
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("technologies", list(p.get("technologies")));
        details.put("themes", list(p.get("themes")));
        details.put("secondaryDomains", list(p.get("secondaryDomains")));
        if (detailed) {
            details.put("features", list(p.get("features")));
            details.put("deliverables", list(p.get("deliverables")));
            Object url = list(p.get("sources")).get(0).get("url");
            if (url != null) details.put("sourceUrl", url);
        }
        details.put("visual", p.get("visual"));
        String title = str(p.get("title"));
        String abs = str(p.get("abstract"));
        String category = detailed ? domainCategory(str(p.get("domain")), true) : domainCategory(str(p.get("domain")), false);
        String meta = abs != null ? abs : ("Final-year project idea: " + title + ". Detailed information is available on enquiry.");
        GeneratedKeyHolder key = new GeneratedKeyHolder();
        jdbc.update(c -> {
            var ps = c.prepareStatement("""
                INSERT INTO projects (slug, title, title_key, abstract, category, branch, project_type, catalogue_kind, primary_domain,
                  content_status, import_batch_id, featured, status, published, display_order, seo_title, meta_description, details_json, published_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', TRUE, ?, ?, ?, ?, ?)""", new String[]{"id"});
            int i = 1;
            ps.setString(i++, slug); ps.setString(i++, title); ps.setString(i++, titleKey); ps.setString(i++, abs);
            ps.setString(i++, category); ps.setString(i++, str(p.get("branch"))); ps.setString(i++, str(p.get("projectType")));
            ps.setString(i++, detailed ? "DETAILED" : "TOPIC"); ps.setString(i++, str(p.get("domain"))); ps.setString(i++, str(p.get("contentStatus")));
            if (batchId == null) ps.setNull(i++, java.sql.Types.BIGINT); else ps.setLong(i++, batchId);
            ps.setBoolean(i++, detailed && "iot".equals(p.get("domain")));
            ps.setInt(i++, num(p.get("order")));
            ps.setString(i++, title.length() > 180 ? title.substring(0, 180) : title);
            ps.setString(i++, meta.length() > 320 ? meta.substring(0, 317) + "…" : meta);
            ps.setString(i++, json.writeValueAsString(details));
            ps.setTimestamp(i, now);
            return ps;
        }, key);
        return Objects.requireNonNull(key.getKey()).longValue();
    }

    private static String domainCategory(String domain, boolean detailed) {
        return switch (domain) {
            case "iot" -> detailed ? "IoT" : "IoT & Embedded Systems";
            case "embedded" -> "Embedded & Electronics";
            case "robotics" -> "Robotics";
            case "ai-ml" -> detailed ? "AI / ML" : "AI & Machine Learning";
            case "data-science" -> "Data Science";
            case "android" -> "Android";
            case "python" -> "Python";
            case "web" -> "Web Development";
            case "blockchain" -> "Blockchain";
            default -> "Engineering";
        };
    }

    private int linkSources(long projectId, List<Map<String, Object>> sources, Long batchId) {
        int n = 0;
        for (Map<String, Object> s : sources) n += jdbc.update("""
            INSERT IGNORE INTO project_sources (project_id, source_ref, source_file, source_page, source_section, original_number, original_title, source_url, import_batch_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""", projectId, s.get("ref"), s.get("file"), s.get("page"), s.get("section"), s.get("number"), s.get("originalTitle"), s.get("url"), batchId);
        return n;
    }

    private void link(long projectId, Long taxonomyId, String role) {
        if (taxonomyId != null) jdbc.update("INSERT IGNORE INTO project_taxonomies (project_id, taxonomy_id, role) VALUES (?, ?, ?)", projectId, taxonomyId, role);
    }

    /** Media rows reference either a site-original SVG illustration or a licensed photo; never a fabricated screenshot. */
    private void media(long projectId, Map<String, Object> p) {
        Integer existing = jdbc.queryForObject("SELECT COUNT(*) FROM project_media WHERE project_id = ?", Integer.class, projectId);
        if (existing != null && existing > 0) return;
        Map<String, Object> v = map(p.get("visual"));
        String illustration = "illustration:" + v.get("motif") + "/" + v.get("variant");
        String alt = "Illustration for " + p.get("title");
        jdbc.update("INSERT INTO project_media (project_id, purpose, media_kind, asset_path, alt_text, source, licence, width, height) VALUES (?, 'CARD', 'ILLUSTRATION', ?, ?, ?, ?, 1200, 750)",
            projectId, illustration, trim(alt, 400), "Original illustration, The Project Solution", "Site original");
        String photo = str(v.get("photo"));
        String[] meta = photo == null ? null : PHOTOS.get(photo);
        if (meta != null) jdbc.update("INSERT INTO project_media (project_id, purpose, media_kind, asset_path, alt_text, source, licence, licence_url, width, height) VALUES (?, 'HERO', 'PHOTO', ?, ?, ?, ?, ?, ?, ?)",
            projectId, "/images/graded/" + photo + ".webp", "Representative photo: " + meta[0], meta[1], meta[2], meta[3], Integer.parseInt(meta[4]), Integer.parseInt(meta[5]));
        else jdbc.update("INSERT INTO project_media (project_id, purpose, media_kind, asset_path, alt_text, source, licence, width, height) VALUES (?, 'HERO', 'ILLUSTRATION', ?, ?, ?, ?, 1600, 900)",
            projectId, illustration, trim(alt, 400), "Original illustration, The Project Solution", "Site original");
    }

    private String freeSlug(String base) {
        for (int n = 2; ; n++) {
            String candidate = base + "-" + n;
            Integer c = jdbc.queryForObject("SELECT COUNT(*) FROM projects WHERE slug = ?", Integer.class, candidate);
            if (c != null && c == 0) return candidate;
        }
    }

    /** Counts read back from the database after the import, compared with the dataset. */
    private void verify(List<Map<String, Object>> projects, ImportReport report) {
        List<String> refs = new ArrayList<>();
        for (Map<String, Object> p : projects) for (Map<String, Object> s : list(p.get("sources"))) refs.add(str(s.get("ref")));
        int present = 0, linkedProjects;
        for (int i = 0; i < refs.size(); i += 500) {
            List<String> chunk = refs.subList(i, Math.min(refs.size(), i + 500));
            String in = String.join(",", java.util.Collections.nCopies(chunk.size(), "?"));
            Integer c = jdbc.queryForObject("SELECT COUNT(*) FROM project_sources WHERE source_ref IN (" + in + ")", Integer.class, chunk.toArray());
            present += c == null ? 0 : c;
        }
        Integer distinct = jdbc.queryForObject("SELECT COUNT(DISTINCT project_id) FROM project_sources WHERE source_ref LIKE 'live:%' OR source_ref LIKE 'ai-ml-%' OR source_ref LIKE 'final-year-%'", Integer.class);
        linkedProjects = distinct == null ? 0 : distinct;
        report.dbSourceReferences = present;
        report.dbProjectsLinked = linkedProjects;
        report.dbTotals = jdbc.queryForList("""
            SELECT COALESCE(primary_domain,'(none)') AS domain, catalogue_kind AS kind, content_status AS contentStatus, COUNT(*) AS n
            FROM projects GROUP BY primary_domain, catalogue_kind, content_status ORDER BY primary_domain, catalogue_kind""");
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> load() {
        try (InputStream in = new ClassPathResource(DATASET).getInputStream()) { return json.readValue(in, Map.class); }
        catch (IOException ex) { throw new IllegalStateException("Catalogue dataset " + DATASET + " is missing from the classpath", ex); }
    }
    @SuppressWarnings("unchecked") static List<Map<String, Object>> list(Object o) { return o instanceof List<?> l ? (List<Map<String, Object>>) l : List.of(); }
    @SuppressWarnings("unchecked") static Map<String, Object> map(Object o) { return o instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of(); }
    static String str(Object o) { return o == null ? null : String.valueOf(o); }
    static int num(Object o) { return o instanceof Number n ? n.intValue() : 0; }
    private static String trim(String s, int max) { return s.length() > max ? s.substring(0, max) : s; }
}
