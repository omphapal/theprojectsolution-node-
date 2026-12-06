package com.projectsolution.analytics;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes and aggregates visitor analytics with prepared statements only.
 * All timestamps are UTC; daily buckets are reported in the business time zone offset.
 */
@Repository
public class AnalyticsStore {
    /** Identical page views from the same session within this window are treated as one (double renders, reloads). */
    static final Duration DEDUPE_WINDOW = Duration.ofSeconds(4);

    private final JdbcTemplate jdbc;
    private final ZoneOffset zone;

    public AnalyticsStore(JdbcTemplate jdbc, @Value("${app.analytics.timezone-offset:+05:30}") String offset) {
        this.jdbc = jdbc;
        this.zone = ZoneOffset.of(offset);
    }

    record Context(String visitorKey, String sessionKey, String path, String source, String referrerHost,
                   String utmSource, String utmMedium, String utmCampaign, Classifier.Agent agent, String country) {}

    private record Ids(long visitorId, long sessionId) {}

    @Transactional
    public void pageView(Context c, Instant now) {
        Ids ids = ensureSession(c, now);
        Timestamp ts = Timestamp.from(now);
        List<Map<String, Object>> last = jdbc.queryForList(
            "SELECT path, viewed_at FROM page_views WHERE session_id = ? ORDER BY id DESC LIMIT 1", ids.sessionId());
        if (!last.isEmpty() && c.path().equals(last.get(0).get("path"))) {
            Instant previous = toInstant(last.get(0).get("viewed_at"));
            if (previous != null && previous.isAfter(now.minus(DEDUPE_WINDOW))) return;
        }
        jdbc.update("INSERT INTO page_views (session_id, visitor_id, path, viewed_at) VALUES (?, ?, ?, ?)", ids.sessionId(), ids.visitorId(), c.path(), ts);
        jdbc.update("UPDATE visitor_sessions SET page_views = page_views + 1, exit_path = ?, last_seen_at = ? WHERE id = ?", c.path(), ts, ids.sessionId());
    }

    @Transactional
    public void engagement(Context c, int seconds, Instant now) {
        Long sessionId = sessionId(c.sessionKey());
        if (sessionId == null) return; // engagement never creates a session on its own
        Timestamp ts = Timestamp.from(now);
        jdbc.update("UPDATE page_views SET engaged_seconds = LEAST(engaged_seconds + ?, 86400) WHERE session_id = ? AND path = ? ORDER BY id DESC LIMIT 1", seconds, sessionId, c.path());
        jdbc.update("UPDATE visitor_sessions SET engaged_seconds = LEAST(engaged_seconds + ?, 86400), last_seen_at = ? WHERE id = ?", seconds, ts, sessionId);
    }

    @Transactional
    public void event(Context c, String name, boolean conversion, String label, Instant now) {
        Ids ids = ensureSession(c, now);
        Timestamp ts = Timestamp.from(now);
        jdbc.update("INSERT INTO visitor_events (session_id, visitor_id, event_name, is_conversion, path, label, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ids.sessionId(), ids.visitorId(), name, conversion, c.path(), label, ts);
        jdbc.update("UPDATE visitor_sessions SET event_count = event_count + 1, last_seen_at = ? WHERE id = ?", ts, ids.sessionId());
    }

    private Long sessionId(String key) {
        List<Long> ids = jdbc.queryForList("SELECT id FROM visitor_sessions WHERE session_key = ?", Long.class, key);
        return ids.isEmpty() ? null : ids.get(0);
    }

    private Ids ensureSession(Context c, Instant now) {
        Timestamp ts = Timestamp.from(now);
        List<Map<String, Object>> existing = jdbc.queryForList("SELECT id, visitor_id FROM visitor_sessions WHERE session_key = ?", c.sessionKey());
        if (!existing.isEmpty()) return new Ids(num(existing.get(0).get("visitor_id")), num(existing.get(0).get("id")));

        jdbc.update("INSERT INTO visitors (visitor_key, first_seen_at, last_seen_at, first_source, first_referrer_host, first_utm_campaign) VALUES (?, ?, ?, ?, ?, ?) "
            + "ON DUPLICATE KEY UPDATE last_seen_at = VALUES(last_seen_at)", c.visitorKey(), ts, ts, c.source(), c.referrerHost(), c.utmCampaign());
        Map<String, Object> visitor = jdbc.queryForMap("SELECT id, session_count FROM visitors WHERE visitor_key = ?", c.visitorKey());
        long visitorId = num(visitor.get("id"));
        boolean returning = num(visitor.get("session_count")) > 0;
        try {
            jdbc.update("INSERT INTO visitor_sessions (session_key, visitor_id, started_at, last_seen_at, landing_path, exit_path, source, referrer_host, utm_source, utm_medium, utm_campaign, device_type, browser, os, country, is_returning) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                c.sessionKey(), visitorId, ts, ts, c.path(), c.path(), c.source(), c.referrerHost(), c.utmSource(), c.utmMedium(), c.utmCampaign(),
                c.agent().device(), c.agent().browser(), c.agent().os(), c.country(), returning);
            jdbc.update("UPDATE visitors SET session_count = session_count + 1 WHERE id = ?", visitorId);
        } catch (DuplicateKeyException race) {
            // A parallel request created the same session first; use it.
        }
        Map<String, Object> session = jdbc.queryForMap("SELECT id, visitor_id FROM visitor_sessions WHERE session_key = ?", c.sessionKey());
        return new Ids(num(session.get("visitor_id")), num(session.get("id")));
    }

    // ------------------------------------------------------------------ reporting

    @Transactional(readOnly = true)
    public Map<String, Object> summary(int days, Instant now) {
        // "Today" (days = 1) starts at midnight in the business time zone; other ranges are rolling.
        Instant since = days == 1 ? now.atZone(zone).toLocalDate().atStartOfDay(zone).toInstant() : now.minus(Duration.ofDays(days));
        Timestamp s = Timestamp.from(since);
        String offset = zone.getId().equals("Z") ? "+00:00" : zone.getId();
        var out = new LinkedHashMap<String, Object>();
        out.put("range", Map.of("days", days, "from", since.toString(), "to", now.toString(), "timezoneOffset", offset));

        Map<String, Object> t = jdbc.queryForMap(
            "SELECT COUNT(*) sessions, COUNT(DISTINCT visitor_id) visitors, COALESCE(SUM(page_views), 0) page_views, "
            + "COALESCE(AVG(GREATEST(engaged_seconds, TIMESTAMPDIFF(SECOND, started_at, last_seen_at))), 0) avg_seconds, "
            + "COALESCE(SUM(page_views <= 1 AND event_count = 0), 0) bounces, "
            + "COUNT(DISTINCT CASE WHEN is_returning THEN visitor_id END) returning_visitors "
            + "FROM visitor_sessions WHERE started_at >= ?", s);
        long sessions = num(t.get("sessions"));
        long newVisitors = num(jdbc.queryForObject("SELECT COUNT(*) FROM visitors WHERE first_seen_at >= ?", Long.class, s));
        Map<String, Object> conv = jdbc.queryForMap("SELECT COUNT(*) total, COUNT(DISTINCT session_id) sessions FROM visitor_events WHERE is_conversion = TRUE AND occurred_at >= ?", s);
        var totals = new LinkedHashMap<String, Object>();
        totals.put("visitors", num(t.get("visitors")));
        totals.put("newVisitors", newVisitors);
        totals.put("returningVisitors", num(t.get("returning_visitors")));
        totals.put("sessions", sessions);
        totals.put("pageViews", num(t.get("page_views")));
        totals.put("avgSessionSeconds", Math.round(dbl(t.get("avg_seconds"))));
        totals.put("pagesPerSession", sessions == 0 ? 0.0 : round1((double) num(t.get("page_views")) / sessions));
        totals.put("bounceRate", sessions == 0 ? 0.0 : round1(100.0 * num(t.get("bounces")) / sessions));
        totals.put("conversions", num(conv.get("total")));
        totals.put("conversionRate", sessions == 0 ? 0.0 : round1(100.0 * num(conv.get("sessions")) / sessions));
        out.put("totals", totals);

        // Unique visitors active today (business day), this week and this month, independent of the selected range.
        Instant dayStart = LocalDate.ofInstant(now, zone).atStartOfDay().toInstant(zone);
        Map<String, Object> p = jdbc.queryForMap(
            "SELECT COUNT(DISTINCT CASE WHEN last_seen_at >= ? THEN visitor_id END) today, "
            + "COUNT(DISTINCT CASE WHEN last_seen_at >= ? THEN visitor_id END) week, COUNT(DISTINCT visitor_id) month "
            + "FROM visitor_sessions WHERE last_seen_at >= ?",
            Timestamp.from(dayStart), Timestamp.from(now.minus(Duration.ofDays(7))), Timestamp.from(now.minus(Duration.ofDays(30))));
        out.put("periods", Map.of("today", num(p.get("today")), "last7Days", num(p.get("week")), "last30Days", num(p.get("month"))));

        out.put("series", series(days, since, now, offset));
        out.put("topPages", jdbc.query(
            "SELECT path, COUNT(*) views, COUNT(DISTINCT visitor_id) visitors, ROUND(AVG(engaged_seconds)) avg_seconds FROM page_views WHERE viewed_at >= ? GROUP BY path ORDER BY views DESC, path LIMIT 12",
            (rs, i) -> row("path", rs.getString(1), "views", rs.getLong(2), "visitors", rs.getLong(3), "avgSeconds", rs.getLong(4)), s));
        out.put("topProjects", jdbc.query(
            "SELECT path, COUNT(*) views, COUNT(DISTINCT visitor_id) visitors FROM page_views WHERE viewed_at >= ? AND path LIKE '/projects/%' GROUP BY path ORDER BY views DESC, path LIMIT 8",
            (rs, i) -> row("path", rs.getString(1), "views", rs.getLong(2), "visitors", rs.getLong(3)), s));
        out.put("landingPages", grouped("landing_path", s, 8));
        out.put("sources", grouped("source", s, 8));
        out.put("referrers", jdbc.query(
            "SELECT referrer_host, COUNT(*) c FROM visitor_sessions WHERE started_at >= ? AND referrer_host IS NOT NULL GROUP BY referrer_host ORDER BY c DESC, referrer_host LIMIT 10",
            (rs, i) -> row("label", rs.getString(1), "count", rs.getLong(2)), s));
        out.put("campaigns", jdbc.query(
            "SELECT utm_campaign, MAX(utm_source), COUNT(*) c FROM visitor_sessions WHERE started_at >= ? AND utm_campaign IS NOT NULL GROUP BY utm_campaign ORDER BY c DESC, utm_campaign LIMIT 10",
            (rs, i) -> row("label", rs.getString(1), "source", rs.getString(2), "count", rs.getLong(3)), s));
        out.put("devices", grouped("device_type", s, 4));
        out.put("browsers", grouped("browser", s, 8));
        out.put("operatingSystems", grouped("os", s, 8));
        out.put("countries", jdbc.query(
            "SELECT country, COUNT(*) c FROM visitor_sessions WHERE started_at >= ? AND country IS NOT NULL GROUP BY country ORDER BY c DESC, country LIMIT 12",
            (rs, i) -> row("label", rs.getString(1), "count", rs.getLong(2)), s));
        out.put("conversions", events(true, s));
        out.put("interactions", events(false, s));
        out.put("categories", jdbc.query("SELECT label, COUNT(DISTINCT session_id) c FROM visitor_events WHERE event_name = 'category_view' AND label IS NOT NULL AND occurred_at >= ? GROUP BY label ORDER BY c DESC LIMIT 12",
            (rs, i) -> row("label", rs.getString(1), "count", rs.getLong(2)), s));
        // Request funnel: sessions that opened the form, started filling it, and submitted it (each step counted once per session).
        Map<String, Long> funnel = new LinkedHashMap<>();
        for (String step : List.of("request_form_open", "request_form_start", "custom_request_submit")) funnel.put(step, 0L);
        jdbc.query("SELECT event_name, COUNT(DISTINCT session_id) FROM visitor_events WHERE event_name IN ('request_form_open','request_form_start','custom_request_submit') AND occurred_at >= ? GROUP BY event_name",
            (org.springframework.jdbc.core.RowCallbackHandler) rs -> funnel.put(rs.getString(1), rs.getLong(2)), s);
        out.put("funnel", funnel);
        return out;
    }

    private List<Map<String, Object>> series(int days, Instant since, Instant now, String offset) {
        boolean monthly = days > 120;
        String fmt = monthly ? "%Y-%m" : "%Y-%m-%d";
        var buckets = new LinkedHashMap<String, Map<String, Object>>();
        LocalDate start = LocalDate.ofInstant(since, zone), end = LocalDate.ofInstant(now, zone);
        DateTimeFormatter key = DateTimeFormatter.ofPattern(monthly ? "yyyy-MM" : "yyyy-MM-dd");
        for (LocalDate d = start; !d.isAfter(end); d = monthly ? d.plusMonths(1).withDayOfMonth(1) : d.plusDays(1)) {
            buckets.put(d.format(key), row("bucket", d.format(key), "visitors", 0L, "sessions", 0L, "pageViews", 0L));
        }
        jdbc.query("SELECT DATE_FORMAT(CONVERT_TZ(started_at, '+00:00', ?), ?) b, COUNT(DISTINCT visitor_id), COUNT(*), COALESCE(SUM(page_views), 0) "
                + "FROM visitor_sessions WHERE started_at >= ? GROUP BY b ORDER BY b",
            rs -> {
                var bucket = buckets.get(rs.getString(1));
                if (bucket != null) { bucket.put("visitors", rs.getLong(2)); bucket.put("sessions", rs.getLong(3)); bucket.put("pageViews", rs.getLong(4)); }
            }, offset, fmt, Timestamp.from(since));
        return new ArrayList<>(buckets.values());
    }

    /** column is always one of a fixed set of literals chosen in this class, never user input. */
    private List<Map<String, Object>> grouped(String column, Timestamp since, int limit) {
        return jdbc.query("SELECT " + column + ", COUNT(*) c FROM visitor_sessions WHERE started_at >= ? GROUP BY " + column + " ORDER BY c DESC, " + column + " LIMIT " + limit,
            (rs, i) -> row("label", rs.getString(1), "count", rs.getLong(2)), since);
    }

    private List<Map<String, Object>> events(boolean conversion, Timestamp since) {
        return jdbc.query("SELECT event_name, COUNT(*) c, COUNT(DISTINCT session_id) s FROM visitor_events WHERE is_conversion = ? AND occurred_at >= ? GROUP BY event_name ORDER BY c DESC, event_name",
            (rs, i) -> row("label", rs.getString(1), "count", rs.getLong(2), "sessions", rs.getLong(3)), conversion, since);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> live(Instant now) {
        Timestamp since = Timestamp.from(now.minus(Duration.ofMinutes(5)));
        List<Map<String, Object>> sessions = jdbc.query(
            "SELECT exit_path, landing_path, device_type, browser, country, source, page_views, started_at, last_seen_at FROM visitor_sessions WHERE last_seen_at >= ? ORDER BY last_seen_at DESC LIMIT 50",
            (rs, i) -> row("currentPage", rs.getString(1), "landingPage", rs.getString(2), "device", rs.getString(3), "browser", rs.getString(4),
                "country", rs.getString(5) == null ? "" : rs.getString(5), "source", rs.getString(6), "pageViews", rs.getLong(7),
                "startedAt", rs.getTimestamp(8).toInstant().toString(), "lastSeenAt", rs.getTimestamp(9).toInstant().toString()), since);
        Long active = jdbc.queryForObject("SELECT COUNT(*) FROM visitor_sessions WHERE last_seen_at >= ?", Long.class, since);
        return Map.of("activeSessions", active == null ? 0L : active, "windowMinutes", 5, "sessions", sessions);
    }

    /** Deletes analytics older than the retention period in small batches; returns rows removed. */
    public int purgeOlderThan(Instant cutoff) {
        Timestamp c = Timestamp.from(cutoff);
        int total = 0;
        for (String sql : List.of(
                "DELETE FROM visitor_events WHERE occurred_at < ? LIMIT 5000",
                "DELETE FROM page_views WHERE viewed_at < ? LIMIT 5000",
                "DELETE FROM visitor_sessions WHERE last_seen_at < ? LIMIT 5000",
                "DELETE FROM visitors WHERE last_seen_at < ? LIMIT 5000")) {
            int n;
            do { n = jdbc.update(sql, c); total += n; } while (n == 5000);
        }
        return total;
    }

    private static Map<String, Object> row(Object... kv) {
        var m = new LinkedHashMap<String, Object>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }
    private static long num(Object o) { return o instanceof Number n ? n.longValue() : 0L; }
    private static double dbl(Object o) { return o instanceof Number n ? n.doubleValue() : 0.0; }
    private static double round1(double v) { return Math.round(v * 10.0) / 10.0; }
    private static Instant toInstant(Object o) {
        if (o instanceof Timestamp t) return t.toInstant();
        if (o instanceof java.time.LocalDateTime l) return l.toInstant(ZoneOffset.UTC);
        if (o instanceof Instant i) return i;
        return null;
    }
}
