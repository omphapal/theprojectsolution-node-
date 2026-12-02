package com.projectsolution.analytics;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class AnalyticsController {
    private final AnalyticsRepository events;
    public AnalyticsController(AnalyticsRepository events) { this.events = events; }

    @PostMapping("/analytics/events") @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String, String> collect(@Valid @RequestBody PageView body) {
        if (!"page_view".equals(body.type())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported analytics event.");
        if (!body.path().startsWith("/") || body.path().startsWith("//") || body.path().length() > 512 || body.path().contains("\n")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid page path.");
        String host = null;
        try { if (body.referrer() != null && !body.referrer().isBlank()) host = URI.create(body.referrer()).getHost(); } catch (IllegalArgumentException ignored) { }
        String viewport = body.viewport() == null ? null : body.viewport() < 640 ? "narrow" : body.viewport() < 1024 ? "medium" : "wide";
        events.save(new AnalyticsEvent(body.type(), body.path(), host, hash(body.sessionId()), viewport));
        return Map.of("status", "accepted");
    }

    @GetMapping("/admin/analytics/summary") @Transactional(readOnly = true)
    public Map<String, Object> summary(@RequestParam(defaultValue = "30") int days) {
        if (!List.of(7, 30, 90).contains(days)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "days must be 7, 30, or 90");
        Instant since = Instant.now().minusSeconds(days * 86400L);
        return Map.of("visitsByDay", rows(events.visitsByDay(since), "date"), "topPages", rows(events.topPages(since), "path"), "sources", rows(events.sources(since), "source"));
    }

    @GetMapping("/admin/analytics/live") @Transactional(readOnly = true)
    public Map<String, Object> live() {
        List<Map<String, Object>> active = events.activeVisitors(Instant.now().minusSeconds(15 * 60L)).stream().map(row -> Map.<String, Object>of("path", row[0] == null ? "" : row[0], "lastSeenAt", String.valueOf(row[1]))).toList();
        return Map.of("activeSessions", active.size(), "sessions", active);
    }

    private List<Map<String, Object>> rows(List<Object[]> source, String label) {
        return source.stream().map(row -> Map.<String, Object>of(label, String.valueOf(row[0]), "count", ((Number) row[1]).longValue())).toList();
    }
    private String hash(String sessionId) {
        if (sessionId == null || !sessionId.matches("[A-Za-z0-9-]{1,100}") || "unknown".equals(sessionId)) return null;
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(sessionId.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
    }
    public record PageView(@NotBlank String type, @NotBlank @Size(max = 512) String path,
        @Size(max = 2048) String referrer, @Size(max = 100) String sessionId, Integer viewport) {}
}
