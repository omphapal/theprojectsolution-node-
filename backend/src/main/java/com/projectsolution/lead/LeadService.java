package com.projectsolution.lead;

import com.projectsolution.audit.AuditService;
import com.projectsolution.catalogue.CatalogueStore;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Leads, project interests and the access session that unlocks the catalogue.
 *
 * The gate is enforced here, server-side. One successful submission (a catalogue unlock, a project enquiry or a
 * customisation request) stores the lead in MySQL and only then issues an HttpOnly session. That session unlocks
 * every project list and every project's full details; nothing is unlocked if saving fails.
 * Each project a lead then opens is counted in project_views, so admins see what they actually looked at.
 */
@Service
public class LeadService {
    public static final String COOKIE = "tps_lead";
    static final Duration SESSION_TTL = Duration.ofDays(180);
    static final Duration REPEAT_WINDOW = Duration.ofHours(24);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final CatalogueStore catalogue;
    private final AuditService audit;
    private final LeadNotifier notifier;
    private final boolean secureCookie;

    public LeadService(JdbcTemplate jdbc, JsonMapper json, CatalogueStore catalogue, AuditService audit, LeadNotifier notifier,
                       @Value("${SESSION_COOKIE_SECURE:false}") boolean secureCookie) {
        this.jdbc = jdbc; this.json = json; this.catalogue = catalogue; this.audit = audit; this.notifier = notifier; this.secureCookie = secureCookie;
    }

    public record Result(Map<String, Object> body, ResponseCookie cookie) {}
    record Session(long id, long leadId, Map<String, Object> prefill) {}

    public static class FieldErrors extends RuntimeException {
        final Map<String, String> errors;
        FieldErrors(Map<String, String> errors) { super("validation"); this.errors = errors; }
    }

    // ---------------------------------------------------------------- project interest (the gate)

    @Transactional
    public Result submitInterest(Map<String, Object> body, HttpServletRequest request) {
        rejectBots(body);
        Map<String, String> errors = new LinkedHashMap<>();
        LeadValidation.Contact c = LeadValidation.contact(body, errors);
        String slug = LeadValidation.text(body.get("projectSlug"), 180);
        CatalogueStore.Teaser project = slug == null ? null : catalogue.bySlug(slug);
        if (project == null) errors.put("projectSlug", "This project is not available. Please choose it again from the catalogue.");
        if (!errors.isEmpty()) throw new FieldErrors(errors);
        String requirements = LeadValidation.text(body.get("requirements"), 2000);

        Session session = session(request);
        long leadId = resolveLead(c, session);
        recordActivityChoice(leadId, body);
        // Bound before the interest is written (same transaction, so a failed save still unlocks nothing): /leads/me lists
        // only interests created at or after this session row.
        ResponseCookie cookie = bindSession(session, leadId, LeadValidation.prefill(c));
        Map<String, Object> submission = LeadValidation.prefill(c);
        if (requirements != null && !requirements.isBlank()) submission.put("requirements", requirements);
        submission.put("project", project.title());
        submission.put("consent", consentRecord());

        String reference;
        List<Map<String, Object>> recent = jdbc.queryForList("SELECT id, reference_id FROM project_interests WHERE lead_id = ? AND project_id = ? AND created_at > ? ORDER BY id DESC LIMIT 1",
            leadId, project.id(), Timestamp.from(Instant.now().minus(REPEAT_WINDOW)));
        if (!recent.isEmpty()) {
            reference = String.valueOf(recent.get(0).get("reference_id"));
            jdbc.update("UPDATE project_interests SET submission_json = ?, requirements = COALESCE(?, requirements) WHERE id = ?",
                json.writeValueAsString(submission), blankToNull(requirements), recent.get(0).get("id"));
        } else {
            reference = newReference();
            jdbc.update("""
                INSERT INTO project_interests (reference_id, lead_id, project_id, kind, project_title, domain, requirements, submission_json, source_path)
                VALUES (?, ?, ?, 'PROJECT', ?, ?, ?, ?, ?)""",
                reference, leadId, project.id(), project.title(), project.domain(), blankToNull(requirements), json.writeValueAsString(submission),
                LeadValidation.text(body.get("sourcePath"), 255));
            jdbc.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, actor_username) VALUES ('PROJECT_INTEREST', LAST_INSERT_ID(), NULL, 'NEW', 'public')");
            notifier.newInterest(reference, "PROJECT", project.title(), project.domain());
        }
        audit.record("INTEREST", "PROJECT_INTEREST", reference);
        return new Result(Map.of("referenceId", reference, "unlocked", true, "slug", project.slug()), cookie);
    }

    /**
     * The short form on project lists (a domain page, search, the home page...). Records a CATALOGUE interest with the
     * domain the visitor was exploring, then unlocks the whole catalogue for this browser.
     */
    @Transactional
    public Result submitCatalogue(Map<String, Object> body, HttpServletRequest request) {
        rejectBots(body);
        Map<String, String> errors = new LinkedHashMap<>();
        LeadValidation.Contact c = LeadValidation.contact(body, errors);
        String domain = LeadValidation.text(body.get("domain"), 64);
        if (domain == null || domain.isBlank()) errors.put("domain", "Choose the domain you are interested in.");
        else if (!"any".equals(domain) && !catalogue.isDomain(domain)) errors.put("domain", "Choose one of the listed domains.");
        if (!errors.isEmpty()) throw new FieldErrors(errors);
        String requirements = LeadValidation.text(body.get("requirements"), 2000);
        String sourcePath = LeadValidation.text(body.get("sourcePath"), 255);
        String domainName = "any".equals(domain) ? "All domains" : catalogue.domainName(domain);
        String title = "Catalogue access: " + domainName;

        Session session = session(request);
        long leadId = resolveLead(c, session);
        recordActivityChoice(leadId, body);
        // Bound before the interest is written (same transaction, so a failed save still unlocks nothing): /leads/me lists
        // only interests created at or after this session row.
        ResponseCookie cookie = bindSession(session, leadId, LeadValidation.prefill(c));
        Map<String, Object> submission = LeadValidation.prefill(c);
        submission.put("domain", domain);
        if (requirements != null && !requirements.isBlank()) submission.put("requirements", requirements);
        if (sourcePath != null) submission.put("unlockedFrom", sourcePath);
        submission.put("consent", consentRecord());

        String reference;
        String storedDomain = "any".equals(domain) ? null : domain;
        List<Map<String, Object>> recent = jdbc.queryForList(
            "SELECT id, reference_id FROM project_interests WHERE lead_id = ? AND kind = 'CATALOGUE' AND (domain <=> ?) AND created_at > ? ORDER BY id DESC LIMIT 1",
            leadId, storedDomain, Timestamp.from(Instant.now().minus(REPEAT_WINDOW)));
        if (!recent.isEmpty()) {
            reference = String.valueOf(recent.get(0).get("reference_id"));
            jdbc.update("UPDATE project_interests SET submission_json = ?, requirements = COALESCE(?, requirements) WHERE id = ?",
                json.writeValueAsString(submission), blankToNull(requirements), recent.get(0).get("id"));
        } else {
            reference = newReference();
            jdbc.update("""
                INSERT INTO project_interests (reference_id, lead_id, project_id, kind, project_title, domain, requirements, submission_json, source_path)
                VALUES (?, ?, NULL, 'CATALOGUE', ?, ?, ?, ?, ?)""",
                reference, leadId, title, storedDomain, blankToNull(requirements), json.writeValueAsString(submission), sourcePath);
            jdbc.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, actor_username) VALUES ('PROJECT_INTEREST', LAST_INSERT_ID(), NULL, 'NEW', 'public')");
            notifier.newInterest(reference, "CATALOGUE", title, storedDomain);
        }
        audit.record("CATALOGUE_UNLOCK", "PROJECT_INTEREST", reference);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("referenceId", reference); result.put("unlocked", true); result.put("total", catalogue.all().size());
        return new Result(result, cookie);
    }

    /** Customisation wizard: stores the full requirements as a CUSTOM interest (optionally tied to a chosen project). */
    @Transactional
    public Result submitCustom(Map<String, Object> body, HttpServletRequest request) {
        rejectBots(body);
        Map<String, String> errors = new LinkedHashMap<>();
        LeadValidation.Contact c = LeadValidation.contact(body, errors);
        Map<String, Object> answers = body.get("answers") instanceof Map<?, ?> m ? sanitise(m) : Map.of();
        String domain = LeadValidation.text(answers.get("domain"), 64);
        if (domain == null || domain.isBlank()) errors.put("domain", "Choose a project domain.");
        String slug = LeadValidation.text(body.get("projectSlug"), 180);
        CatalogueStore.Teaser chosen = slug == null || slug.isBlank() ? null : catalogue.bySlug(slug);
        if (slug != null && !slug.isBlank() && chosen == null) errors.put("projectSlug", "The selected project is no longer available.");
        if (!errors.isEmpty()) throw new FieldErrors(errors);

        Session session = session(request);
        long leadId = resolveLead(c, session);
        recordActivityChoice(leadId, body);
        // Bound before the interest is written (same transaction, so a failed save still unlocks nothing): /leads/me lists
        // only interests created at or after this session row.
        ResponseCookie cookie = bindSession(session, leadId, LeadValidation.prefill(c));
        Map<String, Object> submission = LeadValidation.prefill(c);
        submission.put("answers", answers);
        submission.put("consent", consentRecord());
        String requirements = LeadValidation.text(answers.get("requirements"), 2000);
        String title = chosen != null ? chosen.title() : "Custom project request (" + domain + ")";
        String reference = newReference();
        jdbc.update("""
            INSERT INTO project_interests (reference_id, lead_id, project_id, kind, project_title, domain, requirements, submission_json, source_path)
            VALUES (?, ?, ?, 'CUSTOM', ?, ?, ?, ?, '/finder')""",
            reference, leadId, chosen == null ? null : chosen.id(), title, domain, blankToNull(requirements), json.writeValueAsString(submission));
        jdbc.update("INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, actor_username) VALUES ('PROJECT_INTEREST', LAST_INSERT_ID(), NULL, 'NEW', 'public')");
        audit.record("CUSTOM_REQUEST", "PROJECT_INTEREST", reference);
        notifier.newInterest(reference, "CUSTOM", title, domain);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("referenceId", reference);
        if (chosen != null) result.put("slug", chosen.slug());
        return new Result(result, cookie);
    }

    /** True once this browser has a live lead session, i.e. the visitor has submitted the form and it was stored. */
    public boolean hasAccess(HttpServletRequest request) { return session(request) != null; }

    /**
     * Full details. 403 INTEREST_REQUIRED unless this browser has a live lead session (any stored submission).
     * Each view is counted per lead and project for the admin.
     */
    @Transactional
    public Map<String, Object> details(String slug, HttpServletRequest request) {
        CatalogueStore.Teaser t = catalogue.bySlug(slug);
        if (t == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found");
        Session s = session(request);
        if (s == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "INTEREST_REQUIRED");
        // Which projects a person opened is linked to them only with their separate permission (leads.share_activity).
        jdbc.update("""
            INSERT INTO project_views (lead_id, project_id)
            SELECT id, ? FROM leads WHERE id = ? AND share_activity = TRUE
            ON DUPLICATE KEY UPDATE view_count = view_count + 1, last_viewed_at = CURRENT_TIMESTAMP(6)""", t.id(), s.leadId());
        jdbc.update("UPDATE leads SET last_activity_at = CURRENT_TIMESTAMP(6) WHERE id = ?", s.leadId());
        Map<String, Object> row = jdbc.queryForMap("SELECT details_json, content_status FROM projects WHERE id = ?", t.id());
        @SuppressWarnings("unchecked") Map<String, Object> details = json.readValue(String.valueOf(row.get("details_json")), Map.class);
        Map<String, Object> out = t.toMap();
        details.forEach((k, v) -> { if (!"visual".equals(k)) out.putIfAbsent(k, v); });
        out.put("contentStatus", row.get("content_status"));
        out.put("sources", jdbc.queryForList("SELECT source_file AS file, source_page AS page, source_section AS section, original_number AS number, original_title AS originalTitle FROM project_sources WHERE project_id = ? ORDER BY id", t.id()));
        if ("topic".equals(t.kind())) out.put("notice", "This is a project idea from our topic list. Detailed scope, features and deliverables are prepared for you on enquiry.");
        return out;
    }

    @Transactional
    public Map<String, Object> me(HttpServletRequest request) {
        Session s = session(request);
        if (s == null) return Map.of("known", false);
        // "unlocked" is kept for older clients; it lists the projects enquired about from this browser. Access itself covers everything.
        // Scoped to this session: anyone who types a known mobile number is bound to that lead, so listing the lead's whole
        // history would reveal another person's enquiries. Each submit binds the session before writing its interest.
        List<String> enquired = jdbc.queryForList("""
            SELECT DISTINCT p.slug FROM project_interests i JOIN projects p ON p.id = i.project_id
            WHERE i.lead_id = ? AND i.created_at >= (SELECT created_at FROM lead_sessions WHERE id = ?)""",
            String.class, s.leadId(), s.id());
        Boolean share = jdbc.queryForObject("SELECT share_activity FROM leads WHERE id = ?", Boolean.class, s.leadId());
        return Map.of("known", true, "access", "catalogue", "prefill", s.prefill(), "enquired", enquired, "unlocked", enquired, "shareActivity", Boolean.TRUE.equals(share));
    }

    @Transactional
    public ResponseCookie forget(HttpServletRequest request) {
        Session s = session(request);
        if (s != null) jdbc.update("UPDATE lead_sessions SET revoked_at = CURRENT_TIMESTAMP(6) WHERE id = ?", s.id());
        return ResponseCookie.from(COOKIE, "").path("/").httpOnly(true).sameSite("Lax").secure(secureCookie).maxAge(0).build();
    }

    // ---------------------------------------------------------------- internals

    /** Version of the consent wording shown next to the checkbox; bump it when that text changes. */
    static final String CONSENT_NOTICE = "contact-about-this-enquiry/v1";

    /** Stored on every interest, so each submission records that consent was given, when, and to which wording. */
    private static Map<String, Object> consentRecord() {
        return Map.of("given", true, "at", Instant.now().toString(), "notice", CONSENT_NOTICE);
    }

    /** Same person (session owner) may correct their details; anyone else matching a mobile never overwrites them. */
    /**
     * The separate, optional permission to link the projects this person opens to their enquiry. Only an explicit true
     * turns it on; a later form without the box leaves it as it was. It is turned off with {@link #setActivitySharing}.
     */
    private void recordActivityChoice(long leadId, Map<String, Object> body) {
        if (Boolean.TRUE.equals(body.get("shareActivity")))
            jdbc.update("UPDATE leads SET share_activity = TRUE, share_activity_at = CURRENT_TIMESTAMP(6) WHERE id = ? AND share_activity = FALSE", leadId);
    }

    /** The visitor turns the permission on or off; turning it off also deletes the browsing already linked to them. */
    @Transactional
    public Map<String, Object> setActivitySharing(boolean share, HttpServletRequest request) {
        Session s = session(request);
        if (s == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "INTEREST_REQUIRED");
        jdbc.update("UPDATE leads SET share_activity = ?, share_activity_at = CURRENT_TIMESTAMP(6) WHERE id = ?", share, s.leadId());
        int removed = share ? 0 : jdbc.update("DELETE FROM project_views WHERE lead_id = ?", s.leadId());
        return Map.of("shareActivity", share, "removedViews", removed);
    }

    private long resolveLead(LeadValidation.Contact c, Session session) {
        Timestamp now = Timestamp.from(Instant.now());
        if (session != null) {
            String sessionMobile = jdbc.queryForObject("SELECT mobile FROM leads WHERE id = ?", String.class, session.leadId());
            if (c.mobile().equals(sessionMobile)) {
                jdbc.update("UPDATE leads SET full_name = ?, email = COALESCE(?, email), course = ?, college = COALESCE(?, college), academic_year = COALESCE(?, academic_year), last_activity_at = ? WHERE id = ?",
                    c.name(), c.email(), c.course(), c.college(), c.academicYear(), now, session.leadId());
                return session.leadId();
            }
        }
        List<Long> existing = jdbc.queryForList("SELECT id FROM leads WHERE mobile = ?", Long.class, c.mobile());
        if (!existing.isEmpty()) {
            jdbc.update("UPDATE leads SET email = COALESCE(email, ?), college = COALESCE(college, ?), academic_year = COALESCE(academic_year, ?), last_activity_at = ? WHERE id = ?",
                c.email(), c.college(), c.academicYear(), now, existing.get(0));
            return existing.get(0);
        }
        jdbc.update("INSERT INTO leads (full_name, mobile, email, course, college, academic_year, consent_at, last_activity_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            c.name(), c.mobile(), c.email(), c.course(), c.college(), c.academicYear(), now, now);
        return jdbc.queryForObject("SELECT id FROM leads WHERE mobile = ?", Long.class, c.mobile());
    }

    private ResponseCookie bindSession(Session current, long leadId, Map<String, Object> prefill) {
        Timestamp expires = Timestamp.from(Instant.now().plus(SESSION_TTL));
        if (current != null && current.leadId() == leadId) {
            jdbc.update("UPDATE lead_sessions SET prefill_json = ?, last_used_at = CURRENT_TIMESTAMP(6), expires_at = ? WHERE id = ?", json.writeValueAsString(prefill), expires, current.id());
            return null;
        }
        if (current != null) jdbc.update("UPDATE lead_sessions SET revoked_at = CURRENT_TIMESTAMP(6) WHERE id = ?", current.id());
        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        jdbc.update("INSERT INTO lead_sessions (lead_id, token_hash, prefill_json, expires_at) VALUES (?, ?, ?, ?)", leadId, sha256(token), json.writeValueAsString(prefill), expires);
        return ResponseCookie.from(COOKIE, token).path("/").httpOnly(true).sameSite("Lax").secure(secureCookie).maxAge(SESSION_TTL).build();
    }

    Session session(HttpServletRequest request) {
        if (request.getCookies() == null) return null;
        for (Cookie cookie : request.getCookies()) {
            if (!COOKIE.equals(cookie.getName()) || cookie.getValue() == null || cookie.getValue().length() < 20 || cookie.getValue().length() > 100) continue;
            List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, lead_id, prefill_json FROM lead_sessions WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP(6)", sha256(cookie.getValue()));
            if (rows.isEmpty()) return null;
            Map<String, Object> r = rows.get(0);
            @SuppressWarnings("unchecked") Map<String, Object> prefill = json.readValue(String.valueOf(r.get("prefill_json")), Map.class);
            return new Session(((Number) r.get("id")).longValue(), ((Number) r.get("lead_id")).longValue(), prefill);
        }
        return null;
    }

    /** Honeypot field ("website") and an implausibly fast submission time are treated as automated spam. */
    private static void rejectBots(Map<String, Object> body) {
        Object trap = body.get("website");
        if (trap != null && !String.valueOf(trap).isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Submission rejected.");
        if (body.get("elapsedMs") instanceof Number n && n.longValue() >= 0 && n.longValue() < 1200)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Submission rejected. Please try again.");
    }

    private static Map<String, Object> sanitise(Map<?, ?> in) {
        Map<String, Object> out = new LinkedHashMap<>();
        int n = 0;
        for (var e : in.entrySet()) {
            if (n++ >= 30) break;
            String key = LeadValidation.text(e.getKey(), 40);
            Object v = e.getValue();
            if (v instanceof List<?> l) { List<String> items = new ArrayList<>(); for (Object x : l) { if (items.size() >= 25) break; String s = LeadValidation.text(x, 80); if (s != null && !s.isBlank()) items.add(s); } out.put(key, items); }
            else if (v instanceof Boolean || v instanceof Number) out.put(key, v);
            else if (v != null) out.put(key, LeadValidation.text(v, "requirements".equals(key) ? 2000 : 200));
        }
        return out;
    }

    private static String newReference() { return "TPS-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase(); }
    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s; }
    static String sha256(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
