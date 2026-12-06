package com.projectsolution.analytics;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Session explorer for owners and admins: recent visits from people who accepted analytics, filterable, and the
 * page-by-page timeline of one visit. Visitors are shown only as a short pseudonymous code (the first characters of
 * the HMAC key the collector already stores); there are no names, contacts, IP addresses or fingerprints here.
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
public class VisitorSessionsController {
    private static final Set<String> DEVICES = Set.of("desktop", "mobile", "tablet", "unknown");
    private static final Set<String> SOURCES = Set.of("direct", "search", "social", "referral", "campaign", "email", "internal");
    private static final ZoneOffset IST = ZoneOffset.ofHoursMinutes(5, 30);
    private final JdbcTemplate jdbc;

    public VisitorSessionsController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /**
     * Sessions started in [from, to] (India dates, inclusive; default: the last 7 days), newest first, 50 per page.
     * Filters: device, source, country (ISO code), visitor = new|returning, converted = true.
     */
    @GetMapping("/admin/analytics/sessions") @Transactional(readOnly = true)
    public Map<String, Object> sessions(@RequestParam(required = false) String from, @RequestParam(required = false) String to,
                                        @RequestParam(required = false) String device, @RequestParam(required = false) String source,
                                        @RequestParam(required = false) String country, @RequestParam(required = false) String visitor,
                                        @RequestParam(defaultValue = "false") boolean converted, @RequestParam(defaultValue = "1") int page) {
        LocalDate today = LocalDate.now(IST);
        LocalDate end = parse(to, today), start = parse(from, end.minusDays(6));
        if (start.isAfter(end)) throw bad("from must not be after to");
        if (start.isBefore(end.minusDays(366))) throw bad("choose at most one year");
        StringBuilder where = new StringBuilder(" WHERE s.started_at >= ? AND s.started_at < ?");
        List<Object> args = new ArrayList<>(List.of(Timestamp.from(start.atStartOfDay().toInstant(IST)), Timestamp.from(end.plusDays(1).atStartOfDay().toInstant(IST))));
        if (device != null && !device.isBlank()) { if (!DEVICES.contains(device)) throw bad("unknown device"); where.append(" AND s.device_type = ?"); args.add(device); }
        if (source != null && !source.isBlank()) { if (!SOURCES.contains(source)) throw bad("unknown source"); where.append(" AND s.source = ?"); args.add(source); }
        if (country != null && !country.isBlank()) {
            if (!country.matches("[A-Za-z]{2}")) throw bad("country must be a 2-letter code");
            where.append(" AND s.country = ?"); args.add(country.toUpperCase());
        }
        if ("new".equals(visitor)) where.append(" AND s.is_returning = FALSE");
        else if ("returning".equals(visitor)) where.append(" AND s.is_returning = TRUE");
        else if (visitor != null && !visitor.isBlank()) throw bad("visitor must be new or returning");
        if (converted) where.append(" AND EXISTS (SELECT 1 FROM visitor_events e WHERE e.session_id = s.id AND e.is_conversion = TRUE)");

        long total = jdbc.queryForObject("SELECT COUNT(*) FROM visitor_sessions s" + where, Long.class, args.toArray());
        int size = 50, p = Math.max(1, Math.min(page, 10_000));
        List<Object> pageArgs = new ArrayList<>(args); pageArgs.add(size); pageArgs.add((p - 1) * size);
        List<Map<String, Object>> rows = jdbc.queryForList("""
            SELECT s.id, LEFT(v.visitor_key, 8) AS visitor, s.started_at AS startedAt, s.last_seen_at AS lastSeenAt,
                   s.landing_path AS landingPage, s.exit_path AS exitPage, s.source, s.referrer_host AS referrer,
                   s.device_type AS device, s.browser, s.os, s.country, s.page_views AS pageViews,
                   s.engaged_seconds AS engagedSeconds, s.is_returning AS returning,
                   (SELECT COUNT(*) FROM visitor_events e WHERE e.session_id = s.id AND e.is_conversion = TRUE) AS conversions
              FROM visitor_sessions s JOIN visitors v ON v.id = s.visitor_id""" + where + " ORDER BY s.started_at DESC, s.id DESC LIMIT ? OFFSET ?",
            pageArgs.toArray());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from", start.toString()); out.put("to", end.toString());
        out.put("total", total); out.put("page", p); out.put("pageSize", size);
        out.put("items", rows);
        return out;
    }

    /** One visit, step by step: pages viewed (with engaged time) and interactions, in order. */
    @GetMapping("/admin/analytics/sessions/{id}") @Transactional(readOnly = true)
    public Map<String, Object> timeline(@PathVariable long id) {
        List<Map<String, Object>> head = jdbc.queryForList("""
            SELECT s.id, LEFT(v.visitor_key, 8) AS visitor, v.session_count AS visitorSessions, v.first_seen_at AS firstSeenAt,
                   s.started_at AS startedAt, s.last_seen_at AS lastSeenAt, s.source, s.referrer_host AS referrer,
                   s.utm_source AS utmSource, s.utm_medium AS utmMedium, s.utm_campaign AS utmCampaign,
                   s.device_type AS device, s.browser, s.os, s.country, s.page_views AS pageViews,
                   s.engaged_seconds AS engagedSeconds, s.is_returning AS returning
              FROM visitor_sessions s JOIN visitors v ON v.id = s.visitor_id WHERE s.id = ?""", id);
        if (head.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Visit not found (it may be past the retention period).");
        List<Map<String, Object>> steps = jdbc.queryForList("""
            SELECT * FROM (
              SELECT viewed_at AS at, 'page' AS kind, path, NULL AS name, NULL AS label, FALSE AS conversion, engaged_seconds AS seconds
                FROM page_views WHERE session_id = ?
              UNION ALL
              SELECT occurred_at, 'event', path, event_name, label, is_conversion, NULL FROM visitor_events WHERE session_id = ?
            ) t ORDER BY at, kind DESC LIMIT 500""", id, id);
        Map<String, Object> out = new LinkedHashMap<>(head.get(0));
        out.put("steps", steps);
        return out;
    }

    private static LocalDate parse(String s, LocalDate fallback) {
        if (s == null || s.isBlank()) return fallback;
        try { return LocalDate.parse(s); } catch (java.time.format.DateTimeParseException ex) { throw bad("dates must look like 2026-12-31"); }
    }
    private static ResponseStatusException bad(String m) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, m); }
}
