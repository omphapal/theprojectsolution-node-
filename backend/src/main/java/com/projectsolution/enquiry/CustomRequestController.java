package com.projectsolution.enquiry;

import com.projectsolution.audit.AuditService;
import com.projectsolution.catalogue.CatalogueStore;
import com.projectsolution.github.GitHubInspector;
import com.projectsolution.github.RepoUrl;
import com.projectsolution.lead.LeadNotifier;
import com.projectsolution.lead.LeadValidation;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.InputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Project request form (4 steps in the browser, one multipart POST): project name, description and category; domain and
 * technologies; starting point, optional GitHub repository, services, requirements, deadline, budget, reference images
 * and PDFs; contact details.
 *
 * Validation is all here (the browser's checks are only early feedback). Attachments are checked by extension, declared
 * type and file signature, stored privately under random names outside any web root, recorded in custom_request_files,
 * and only ever served to an admin through {@link #download}. If anything fails, files written by the request are
 * deleted and the transaction rolls back, so no half-saved request or orphan file is left. A repeated submit with the
 * same submission key returns the first request instead of storing a duplicate.
 */
@RestController
public class CustomRequestController {
    private static final Set<String> DELIVERABLES = Set.of("Source code", "Project report", "PPT presentation", "Circuit diagram", "Hardware kit",
        "Research paper", "Setup support", "Viva preparation", "Demo video");
    /** Kinds of project a student can say they need (optional). */
    static final List<String> CATEGORIES = List.of("Final-year project", "Mini project", "Major project", "Research / IEEE paper",
        "Internship project", "Hackathon or competition", "Personal or startup idea", "Other");
    private static final java.util.regex.Pattern SUBMISSION_KEY = java.util.regex.Pattern.compile("[A-Za-z0-9-]{16,64}");
    private static final java.util.regex.Pattern STORAGE_KEY = java.util.regex.Pattern.compile("[0-9a-f-]{36}\\.(pdf|png|jpg|webp|docx|doc|pptx|ppt)");

    private final CustomRequestRepository requests;
    private final JsonMapper json;
    private final AuditService audit;
    private final JdbcTemplate jdbc;
    private final CatalogueStore catalogue;
    private final GitHubInspector github;
    private final LeadNotifier notifier;
    private final com.projectsolution.admin.AdminNotifications dashboard;
    private final String storageLocation;
    private final int maxFiles;
    private final long maxFileBytes;

    public CustomRequestController(CustomRequestRepository requests, JsonMapper json, AuditService audit, JdbcTemplate jdbc, CatalogueStore catalogue,
                                   GitHubInspector github, LeadNotifier notifier, com.projectsolution.admin.AdminNotifications dashboard,
                                   @Value("${app.storage-location:./storage}") String storageLocation,
                                   @Value("${app.uploads.max-files:8}") int maxFiles, @Value("${app.uploads.max-file-mb:10}") int maxFileMb) {
        this.requests = requests; this.json = json; this.audit = audit; this.jdbc = jdbc; this.catalogue = catalogue; this.github = github; this.notifier = notifier; this.dashboard = dashboard;
        this.storageLocation = storageLocation; this.maxFiles = Math.max(0, maxFiles); this.maxFileBytes = Math.max(1, maxFileMb) * 1024L * 1024L;
    }

    /** Thrown with field errors keyed by the form's field names. */
    static final class Invalid extends RuntimeException {
        final Map<String, String> fields;
        Invalid(Map<String, String> fields) { super("validation", null, false, false); this.fields = fields; }
    }

    @PostMapping(value = "/requests/custom", consumes = "multipart/form-data")
    @Transactional
    public ResponseEntity<Map<String, Object>> create(@RequestPart("payload") String rawPayload, @RequestPart(value = "files", required = false) List<MultipartFile> uploaded) {
        Map<String, Object> payload;
        try { payload = json.readValue(rawPayload, Map.class); } catch (RuntimeException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The request payload must be valid JSON."); }
        if (payload == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The request payload must be valid JSON.");

        // Honeypot: a field people never see. ("website" is a real, optional field of the form.)
        Object trap = payload.get("fax");
        if (trap != null && !String.valueOf(trap).isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Submission rejected.");
        if (payload.get("elapsedMs") instanceof Number n && n.longValue() >= 0 && n.longValue() < 1500) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Submission rejected. Please try again.");

        String submissionKey = LeadValidation.text(payload.get("submissionKey"), 64);
        if (submissionKey != null && !SUBMISSION_KEY.matcher(submissionKey).matches()) submissionKey = null;
        if (submissionKey != null) {
            var previous = jdbc.queryForList("SELECT id, reference_id, summary_json FROM custom_requests WHERE submission_key = ?", submissionKey);
            if (!previous.isEmpty()) {
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("referenceId", previous.get(0).get("reference_id")); body.put("duplicate", true);
                body.put("summary", parseMap(previous.get(0).get("summary_json")));
                body.put("files", fileRows(((Number) previous.get(0).get("id")).longValue(), false));
                return ResponseEntity.ok(body);
            }
        }

        // ------------------------------------------------------------ fields
        Map<String, String> errors = new LinkedHashMap<>();
        String projectName = LeadValidation.text(payload.get("projectName"), 200);
        if (projectName != null && projectName.isBlank()) projectName = null;
        if (projectName == null || projectName.length() < 3) errors.put("projectName", "Give your project a name (at least 3 characters).");
        String idea = LeadValidation.text(payload.get("idea"), 4000);
        if (idea == null || idea.length() < 20) errors.put("idea", "Describe your project idea in at least 20 characters.");
        String category = LeadValidation.text(payload.get("category"), 60);
        if (category != null && (category.isBlank() || !CATEGORIES.contains(category))) category = null;
        String startingPoint = LeadValidation.text(payload.get("startingPoint"), 16);
        if (!"scratch".equals(startingPoint) && !"existing".equals(startingPoint)) startingPoint = null;
        String website = LeadValidation.text(payload.get("websiteUrl"), 300);
        if (website != null && website.isBlank()) website = null;
        if (website != null && !validWebsite(website)) errors.put("websiteUrl", "Enter a full web address starting with https:// or leave it empty.");
        String domain = LeadValidation.text(payload.get("domain"), 32);
        if (domain == null || !(catalogue.isDomain(domain) || "other".equals(domain))) errors.put("domain", "Choose a project domain.");
        List<String> technologies = new ArrayList<>();
        if (payload.get("technologies") instanceof List<?> list)
            for (Object t : list) { String s = LeadValidation.text(t, 60); if (s != null && !s.isBlank() && !technologies.contains(s) && technologies.size() < 20) technologies.add(s); }
        String githubUrl = null;
        String rawRepo = LeadValidation.text(payload.get("githubUrl"), 300);
        RepoUrl repo = null;
        if (rawRepo != null && !rawRepo.isBlank()) {
            try { repo = RepoUrl.parse(rawRepo); githubUrl = repo.htmlUrl(); } catch (RepoUrl.Invalid ex) { errors.put("githubUrl", ex.getMessage()); }
        }
        String requirements = LeadValidation.text(payload.get("requirements"), 4000);
        String name = LeadValidation.text(payload.get("name"), 160);
        if (!LeadValidation.validName(name)) errors.put("name", "Enter your full name (letters only, at least 2 characters).");
        String mobile = LeadValidation.normaliseMobile(LeadValidation.text(payload.get("mobile"), 32));
        if (mobile == null) errors.put("mobile", "Enter a valid 10-digit WhatsApp number (or include the country code).");
        String email = LeadValidation.text(payload.get("email"), 254);
        if (email != null && email.isBlank()) email = null;
        if (email != null && !LeadValidation.validEmail(email)) errors.put("email", "Enter a valid email address or leave it empty.");
        if (!Boolean.TRUE.equals(payload.get("consent")) && !Boolean.TRUE.equals(payload.get("consentGiven"))) errors.put("consent", "Please agree so we can contact you about this request.");
        Map<String, Object> advanced = advanced(payload.get("advanced"));
        // Services the student needs (same names as the deliverables); merged into the summary's deliverables.
        if (payload.get("services") instanceof List<?> l) {
            List<String> merged = new ArrayList<>(advanced.get("deliverables") instanceof List<?> d ? d.stream().map(String::valueOf).toList() : List.of());
            for (Object x : l) { String v = LeadValidation.text(x, 40); if (v != null && DELIVERABLES.contains(v) && !merged.contains(v)) merged.add(v); }
            if (!merged.isEmpty()) advanced.put("deliverables", merged);
        }
        String baseSlug = LeadValidation.text(payload.get("baseProject"), 180);
        CatalogueStore.Teaser base = baseSlug == null || baseSlug.isBlank() ? null : catalogue.bySlug(baseSlug);

        List<MultipartFile> files = uploaded == null ? List.of() : uploaded.stream().filter(f -> f != null && !f.isEmpty()).toList();
        if (files.size() > maxFiles) errors.put("files", "Attach at most " + maxFiles + " files.");
        record Checked(MultipartFile file, UploadPolicy.Accepted type, byte[] bytes) {}
        List<Checked> checked = new ArrayList<>();
        if (!errors.containsKey("files")) {
            for (MultipartFile f : files) {
                String label = UploadPolicy.safeName(f.getOriginalFilename());
                if (f.getSize() > maxFileBytes) { errors.put("files", label + " is larger than " + maxFileBytes / 1024 / 1024 + " MB."); break; }
                byte[] bytes;
                try { bytes = f.getBytes(); } catch (IOException e) { errors.put("files", label + " could not be read. Please attach it again."); break; }
                String[] reason = new String[1];
                UploadPolicy.Accepted type = UploadPolicy.check(f.getOriginalFilename(), f.getContentType(), bytes, reason);
                if (type == null) { errors.put("files", label + ": " + reason[0]); break; }
                checked.add(new Checked(f, type, bytes));
            }
        }
        if (!errors.isEmpty()) throw new Invalid(errors);

        // ------------------------------------------------------------ repository (advisory; never blocks the request)
        Map<String, Object> inspection = repo == null ? null : github.inspect(repo);

        // ------------------------------------------------------------ store
        Path root = Path.of(storageLocation).toAbsolutePath().normalize();
        List<Path> saved = new ArrayList<>();
        List<Map<String, Object>> metadata = new ArrayList<>();
        try {
            if (!checked.isEmpty()) Files.createDirectories(root);
            for (Checked c : checked) {
                String key = UUID.randomUUID() + c.type().extension();
                Path target = root.resolve(key).normalize();
                if (!target.startsWith(root)) throw new IllegalStateException("storage path escaped its root");
                Files.write(target, c.bytes(), StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
                saved.add(target);
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("name", UploadPolicy.safeName(c.file().getOriginalFilename())); m.put("sizeBytes", (long) c.bytes().length);
                m.put("mediaType", c.type().mediaType()); m.put("kind", c.type().kind().name()); m.put("storageKey", key); m.put("sha256", sha256(c.bytes()));
                metadata.add(m);
            }
            int images = (int) metadata.stream().filter(m -> "IMAGE".equals(m.get("kind"))).count();
            String domainLabel = "other".equals(domain) ? "Other / not sure" : catalogue.domainName(domain);
            Map<String, Object> summary = RequirementSummary.build(new RequirementSummary.Input(domain, domainLabel, "\"" + projectName + "\": " + idea, technologies, requirements, githubUrl,
                inspection, advanced, base == null ? null : base.title(), images, metadata.size() - images));

            Map<String, Object> stored = new LinkedHashMap<>();
            stored.put("form", "request-v3"); stored.put("projectName", projectName); stored.put("idea", idea);
            if (category != null) stored.put("category", category);
            if (startingPoint != null) stored.put("startingPoint", startingPoint);
            if (website != null) stored.put("websiteUrl", website); stored.put("domain", domain); stored.put("technologies", technologies);
            if (requirements != null && !requirements.isBlank()) stored.put("requirements", requirements);
            if (githubUrl != null) stored.put("githubUrl", githubUrl);
            if (!advanced.isEmpty()) stored.put("advanced", advanced);
            if (base != null) stored.put("baseProject", base.slug());
            stored.put("consent", Map.of("given", true, "at", java.time.Instant.now().toString(), "notice", "contact-about-this-request/v1"));

            String ref = "TPS-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase(Locale.ROOT);
            List<Map<String, Object>> legacyFiles = metadata.stream().map(m -> Map.<String, Object>of("name", m.get("name"), "sizeBytes", m.get("sizeBytes"), "mediaType", m.get("mediaType"), "storageKey", m.get("storageKey"))).toList();
            CustomRequest record = requests.saveAndFlush(new CustomRequest(ref, name, email == null ? null : email.toLowerCase(Locale.ROOT), mobile,
                json.writeValueAsString(stored), json.writeValueAsString(legacyFiles))
                .withCustomize(submissionKey, githubUrl, inspection == null ? null : json.writeValueAsString(inspection), json.writeValueAsString(summary))
                .withProject(projectName, domain));
            for (Map<String, Object> m : metadata)
                jdbc.update("INSERT INTO custom_request_files (custom_request_id, kind, original_name, media_type, size_bytes, sha256, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    record.getId(), m.get("kind"), m.get("name"), m.get("mediaType"), m.get("sizeBytes"), m.get("sha256"), m.get("storageKey"));
            jdbc.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, actor_username) VALUES ('CUSTOM_REQUEST', ?, NULL, 'NEW', 'public')", record.getId());
            audit.record("SUBMIT", "CUSTOM_REQUEST", record.getReferenceId());
            notifier.newInterest(ref, "CUSTOMIZE", projectName, domainLabel);

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("referenceId", ref); body.put("summary", summary);
            body.put("files", metadata.stream().map(m -> Map.of("name", m.get("name"), "kind", m.get("kind"), "sizeBytes", m.get("sizeBytes"))).toList());
            if (inspection != null) body.put("repository", Map.of("status", inspection.get("status"), "message", inspection.get("message")));
            return ResponseEntity.status(HttpStatus.CREATED).body(body);
        } catch (IOException ex) {
            delete(saved);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Your files could not be stored right now. Nothing was saved; please try again.");
        } catch (RuntimeException ex) {
            delete(saved);
            throw ex;
        }
    }

    @ExceptionHandler(Invalid.class)
    ResponseEntity<Map<String, Object>> invalid(Invalid ex) {
        return ResponseEntity.badRequest().body(Map.of("status", 400, "error", "Bad Request", "message", "Please correct the highlighted fields.", "fieldErrors", ex.fields));
    }

    // ------------------------------------------------------------ admin

    private record Filter(String where, List<Object> args) {}

    /** Filters shared by the list and the export: status, domain, text search, date range, follow-ups due. */
    private Filter filter(String status, String domain, String q, String from, String to, boolean followUpDue) {
        StringBuilder w = new StringBuilder(" WHERE 1 = 1"); List<Object> a = new ArrayList<>();
        if (status != null && !status.isBlank()) { w.append(" AND r.status = ?"); a.add(status); }
        if (domain != null && !domain.isBlank()) { w.append(" AND r.domain = ?"); a.add(domain); }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            w.append(" AND (r.reference_id LIKE ? OR r.name LIKE ? OR r.project_name LIKE ? OR r.mobile LIKE ? OR r.email LIKE ?)");
            for (int i = 0; i < 5; i++) a.add(like);
        }
        try {
            if (from != null && !from.isBlank()) { w.append(" AND r.created_at >= ?"); a.add(java.sql.Date.valueOf(java.time.LocalDate.parse(from))); }
            if (to != null && !to.isBlank()) { w.append(" AND r.created_at < ?"); a.add(java.sql.Date.valueOf(java.time.LocalDate.parse(to).plusDays(1))); }
        } catch (java.time.format.DateTimeParseException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dates must look like 2026-12-31."); }
        if (followUpDue) w.append(" AND r.follow_up_on IS NOT NULL AND r.follow_up_on <= CURRENT_DATE AND r.status NOT IN ('COMPLETED','REJECTED','CLOSED')");
        return new Filter(w.toString(), a);
    }

    private static final String LIST_COLUMNS = """
        SELECT r.id, r.reference_id AS referenceId, r.name, r.mobile, r.email, r.status, r.domain, r.created_at AS createdAt, DATE_FORMAT(r.follow_up_on, '%Y-%m-%d') AS followUpOn,
               COALESCE(r.project_name, LEFT(JSON_UNQUOTE(JSON_EXTRACT(r.payload_json, '$.idea')), 90)) AS projectName,
               (SELECT COUNT(*) FROM custom_request_files f WHERE f.custom_request_id = r.id) AS files,
               (SELECT COUNT(*) FROM admin_notes n WHERE n.subject_type = 'CUSTOM_REQUEST' AND n.subject_id = r.id) AS notes
          FROM custom_requests r""";

    @GetMapping("/admin/custom-requests") @Transactional(readOnly = true)
    public Map<String, Object> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize,
                                    @RequestParam(required = false) String q, @RequestParam(required = false) String status, @RequestParam(required = false) String domain,
                                    @RequestParam(required = false) String from, @RequestParam(required = false) String to, @RequestParam(defaultValue = "false") boolean followUpDue) {
        int size = Math.min(Math.max(pageSize, 1), 100);
        long offset = (Math.max(page, 1) - 1L) * size;
        Filter f = filter(status, domain, q, from, to, followUpDue);
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM custom_requests r" + f.where(), Long.class, f.args().toArray());
        List<Object> args = new ArrayList<>(f.args()); args.add(size); args.add(offset);
        List<Map<String, Object>> items = jdbc.queryForList(LIST_COLUMNS + f.where() + " ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?", args.toArray());
        Map<String, Object> byStatus = new LinkedHashMap<>();
        for (String st : CustomRequest.STATUSES) byStatus.put(st, 0L);
        for (Map<String, Object> r : jdbc.queryForList("SELECT status, COUNT(*) AS n FROM custom_requests GROUP BY status")) byStatus.put(String.valueOf(r.get("status")), r.get("n"));
        Long due = jdbc.queryForObject("SELECT COUNT(*) FROM custom_requests WHERE follow_up_on IS NOT NULL AND follow_up_on <= CURRENT_DATE AND status NOT IN ('COMPLETED','REJECTED','CLOSED')", Long.class);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("items", items); out.put("total", total == null ? 0 : total); out.put("page", Math.max(page, 1)); out.put("pageSize", size);
        out.put("byStatus", byStatus); out.put("followUpsDue", due == null ? 0 : due); out.put("statuses", CustomRequest.STATUSES);
        return out;
    }

    /** Everything about one request: form answers, files (admin download links), repository check, summary, history, notes. */
    @GetMapping("/admin/custom-requests/{id}") @Transactional // writes the VIEW audit entry
    public Map<String, Object> one(@PathVariable long id) {
        Map<String, Object> row = row(requests.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom request not found")));
        row.put("followUpOn", jdbc.queryForObject("SELECT DATE_FORMAT(follow_up_on, '%Y-%m-%d') FROM custom_requests WHERE id = ?", String.class, id));
        row.put("history", jdbc.queryForList("SELECT from_status AS fromStatus, to_status AS toStatus, note, actor_username AS actor, created_at AS createdAt FROM enquiry_status_history WHERE subject_type = 'CUSTOM_REQUEST' AND subject_id = ? ORDER BY id", id));
        row.put("notes", jdbc.queryForList("SELECT id, body, author_username AS author, created_at AS createdAt FROM admin_notes WHERE subject_type = 'CUSTOM_REQUEST' AND subject_id = ? ORDER BY created_at DESC, id DESC", id));
        row.put("statuses", CustomRequest.STATUSES);
        audit.record("VIEW", "CUSTOM_REQUEST", id);
        return row;
    }

    @PatchMapping("/admin/custom-requests/{id}/status")
    @Transactional
    public Map<String, Object> status(@PathVariable long id, @RequestBody Map<String, String> body) {
        CustomRequest request = requests.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom request not found"));
        String from = request.getStatus();
        try { request.status(body.get("status")); } catch (IllegalArgumentException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage()); }
        if (from.equals(request.getStatus())) return row(request);
        String note = body.get("note") == null || body.get("note").isBlank() ? null : body.get("note").strip();
        if (note != null && note.length() > 1000) note = note.substring(0, 1000);
        jdbc.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, note, actor_username) VALUES ('CUSTOM_REQUEST', ?, ?, ?, ?, ?)",
            id, from, request.getStatus(), note, currentUser());
        audit.record("STATUS_" + request.getStatus(), "CUSTOM_REQUEST", id);
        dashboard.add("STATUS", "Request " + request.getReferenceId() + " is now " + label(request.getStatus()), "Changed by " + currentUser(), "/admin/requests?ref=" + request.getReferenceId());
        return row(request);
    }

    /** Follow-up date (or null to clear it). */
    @PatchMapping("/admin/custom-requests/{id}")
    @Transactional
    public Map<String, Object> followUp(@PathVariable long id, @RequestBody Map<String, String> body) {
        if (!body.containsKey("followUpOn")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nothing to change.");
        String raw = body.get("followUpOn");
        java.sql.Date date;
        try { date = raw == null || raw.isBlank() ? null : java.sql.Date.valueOf(java.time.LocalDate.parse(raw)); }
        catch (java.time.format.DateTimeParseException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a valid date."); }
        if (jdbc.update("UPDATE custom_requests SET follow_up_on = ? WHERE id = ?", date, id) == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom request not found");
        audit.record(date == null ? "FOLLOW_UP_CLEARED" : "FOLLOW_UP_SET", "CUSTOM_REQUEST", id);
        return Map.of("id", id, "followUpOn", date == null ? "" : date.toString());
    }

    /** CSV of the filtered list for authorised admins (spreadsheet formulas neutralised). */
    @GetMapping(value = "/admin/custom-requests/export.csv", produces = "text/csv")
    @Transactional // writes the EXPORT audit entry
    public ResponseEntity<String> export(@RequestParam(required = false) String q, @RequestParam(required = false) String status, @RequestParam(required = false) String domain,
                                         @RequestParam(required = false) String from, @RequestParam(required = false) String to, @RequestParam(defaultValue = "false") boolean followUpDue) {
        Filter f = filter(status, domain, q, from, to, followUpDue);
        StringBuilder csv = new StringBuilder("reference,submitted_utc,status,project,domain,name,whatsapp,email,github,files,follow_up\n");
        for (Map<String, Object> r : jdbc.queryForList(LIST_COLUMNS.replace("r.created_at AS createdAt", "r.created_at AS createdAt, r.github_url AS github") + f.where() + " ORDER BY r.created_at DESC LIMIT 10000", f.args().toArray())) {
            csv.append(String.join(",", List.of(cell(r.get("referenceId")), cell(r.get("createdAt")), cell(label(String.valueOf(r.get("status")))), cell(r.get("projectName")),
                cell(r.get("domain")), cell(r.get("name")), cell(r.get("mobile")), cell(r.get("email")), cell(r.get("github")), cell(r.get("files")), cell(r.get("followUpOn"))))).append('\n');
        }
        audit.record("EXPORT", "CUSTOM_REQUEST", "csv");
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"project-requests.csv\"").header(HttpHeaders.CACHE_CONTROL, "no-store")
            .contentType(org.springframework.http.MediaType.parseMediaType("text/csv; charset=utf-8")).body("\uFEFF" + csv);
    }

    static String cell(Object v) {
        String s = v == null ? "" : String.valueOf(v);
        if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) s = "'" + s; // CSV/formula injection
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }

    static String label(String status) {
        return switch (status) {
            case "NEW" -> "New"; case "UNDER_REVIEW" -> "Under review"; case "CLARIFICATION" -> "Requirements clarification";
            case "IN_PROGRESS" -> "In progress"; case "COMPLETED" -> "Completed"; case "REJECTED" -> "Rejected"; case "CLOSED" -> "Closed";
            default -> status;
        };
    }

    static boolean validWebsite(String s) {
        try {
            java.net.URI u = new java.net.URI(s);
            return ("https".equalsIgnoreCase(u.getScheme()) || "http".equalsIgnoreCase(u.getScheme())) && u.getHost() != null && u.getHost().contains(".") && u.getUserInfo() == null;
        } catch (java.net.URISyntaxException ex) { return false; }
    }

    /**
     * An attachment, to an admin only (/admin/** requires ROLE_ADMIN). Always a download, never rendered inline, with a
     * sandboxing CSP and nosniff, so a crafted file cannot run in the site's origin.
     */
    @GetMapping("/admin/custom-requests/{id}/files/{fileId}")
    public void download(@PathVariable long id, @PathVariable long fileId, HttpServletResponse response) throws IOException {
        var rows = jdbc.queryForList("SELECT original_name, media_type, storage_key FROM custom_request_files WHERE id = ? AND custom_request_id = ?", fileId, id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
        String key = String.valueOf(rows.get(0).get("storage_key"));
        Path root = Path.of(storageLocation).toAbsolutePath().normalize(), file = root.resolve(key).normalize();
        if (!STORAGE_KEY.matcher(key).matches() || !file.startsWith(root) || !Files.isRegularFile(file))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "The stored file is missing.");
        String name = UploadPolicy.safeName(String.valueOf(rows.get(0).get("original_name")));
        String media = String.valueOf(rows.get(0).get("media_type"));
        response.setContentType(Set.of("image/jpeg", "image/png", "image/webp", "application/pdf").contains(media) ? media : "application/octet-stream");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name.replaceAll("[^A-Za-z0-9._ ()-]", "_") + "\"; filename*=UTF-8''" + URLEncoder.encode(name, StandardCharsets.UTF_8).replace("+", "%20"));
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.setContentLengthLong(Files.size(file));
        audit.record("DOWNLOAD_FILE", "CUSTOM_REQUEST", id);
        try (InputStream in = Files.newInputStream(file)) { in.transferTo(response.getOutputStream()); }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> row(CustomRequest r) {
        var row = new LinkedHashMap<String, Object>();
        Map<String, Object> payload = parseMap(r.getPayloadJson());
        // Older submissions stored the whole form; keep showing their fields.
        payload.forEach((k, v) -> { if (!"consent".equals(k) && !"consentGiven".equals(k)) row.put(k, v); });
        row.put("id", r.getId()); row.put("referenceId", r.getReferenceId()); row.put("name", r.getName());
        if (r.getProjectName() != null) row.put("projectName", r.getProjectName()); row.put("email", r.getEmail()); row.put("mobile", r.getMobile()); row.put("status", r.getStatus());
        if (r.getGithubUrl() != null) row.put("githubUrl", r.getGithubUrl());
        Map<String, Object> repository = parseMap(r.getRepositoryJson());
        if (!repository.isEmpty()) row.put("repository", repository);
        Map<String, Object> summary = parseMap(r.getSummaryJson());
        if (!summary.isEmpty()) row.put("summary", summary);
        row.put("files", r.getId() == null ? List.of() : fileRows(r.getId(), true));
        if (r.getCreatedAt() != null) row.put("createdAt", r.getCreatedAt().toString());
        return row;
    }

    private List<Map<String, Object>> fileRows(long requestId, boolean withDownload) {
        return jdbc.queryForList("SELECT id, kind, original_name, media_type, size_bytes FROM custom_request_files WHERE custom_request_id = ? ORDER BY id", requestId).stream().map(f -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", f.get("original_name")); m.put("kind", f.get("kind")); m.put("mediaType", f.get("media_type")); m.put("sizeBytes", f.get("size_bytes"));
            if (withDownload) m.put("download", "/admin/custom-requests/" + requestId + "/files/" + f.get("id"));
            return m;
        }).toList();
    }

    private Map<String, Object> advanced(Object raw) {
        Map<String, Object> out = new LinkedHashMap<>();
        if (!(raw instanceof Map<?, ?> m)) return out;
        for (String key : List.of("budget", "difficulty", "academicLevel", "hardware", "deadline")) {
            String v = LeadValidation.text(m.get(key), 80);
            if (v != null && !v.isBlank()) out.put(key, v);
        }
        if (m.get("deliverables") instanceof List<?> l) {
            List<String> d = l.stream().map(x -> LeadValidation.text(x, 40)).filter(DELIVERABLES::contains).distinct().toList();
            if (!d.isEmpty()) out.put("deliverables", d);
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> parseMap(Object raw) {
        if (raw == null) return new LinkedHashMap<>();
        try { Map<String, Object> m = json.readValue(String.valueOf(raw), Map.class); return m == null ? new LinkedHashMap<>() : m; } catch (RuntimeException ex) { return new LinkedHashMap<>(); }
    }
    private static String currentUser() {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? "admin" : auth.getName();
    }
    private static String sha256(byte[] bytes) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)); } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
    private static void delete(List<Path> paths) { for (Path path : paths) try { Files.deleteIfExists(path); } catch (IOException ignored) { } }
}
