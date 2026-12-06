package com.projectsolution.analytics;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Consent-based, first-party visitor analytics.
 * The browser only sends events after the visitor accepts analytics cookies. Visitor and session IDs are
 * random UUIDs created in the browser; the server stores keyed HMAC digests of them, never the IDs themselves,
 * and never IP addresses or user-agent strings.
 */
@RestController
public class AnalyticsController {
    private static final Logger log = LoggerFactory.getLogger(AnalyticsController.class);
    private static final String ID = "[A-Za-z0-9-]{16,64}";

    /** Allowed custom events and whether each counts as a conversion. Anything else is rejected. */
    static final Map<String, Boolean> EVENTS = Map.ofEntries(
        Map.entry("whatsapp_click", true), Map.entry("call_click", true), Map.entry("email_click", true),
        Map.entry("enquiry_submit", true), Map.entry("custom_request_submit", true),
        Map.entry("finder_complete", false), Map.entry("project_save", false), Map.entry("project_compare", false),
        Map.entry("search", false), Map.entry("outbound_click", false),
        // Project request funnel (no form contents, ever) and which project category a visitor opened (label = domain key).
        Map.entry("request_form_open", false), Map.entry("request_form_start", false), Map.entry("category_view", false));

    private static final List<String> COUNTRY_HEADERS = List.of("CF-IPCountry", "CloudFront-Viewer-Country", "X-Vercel-IP-Country", "X-Country-Code");

    private final AnalyticsStore store;
    private final byte[] salt;
    private final String ownHost;

    public AnalyticsController(AnalyticsStore store, @Value("${app.analytics.salt:}") String salt, @Value("${app.frontend-url:}") String frontendUrl) {
        this.store = store;
        if (salt == null || salt.length() < 16) {
            byte[] random = new byte[32];
            new SecureRandom().nextBytes(random);
            this.salt = random;
            log.warn("ANALYTICS_SALT is not set (or shorter than 16 characters); using a random per-process salt. Returning-visitor counts reset when the API restarts.");
        } else {
            this.salt = salt.getBytes(StandardCharsets.UTF_8);
        }
        String host = null;
        try { host = frontendUrl == null || frontendUrl.isBlank() ? null : URI.create(frontendUrl).getHost(); } catch (IllegalArgumentException ignored) { }
        this.ownHost = host == null ? null : host.replaceFirst("^www\\.", "");
    }

    @PostMapping("/analytics/events") @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String, String> collect(@Valid @RequestBody Hit body, HttpServletRequest request) {
        String path = Classifier.path(body.path());
        if (path == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid page path.");
        if (path.startsWith("/admin")) return Map.of("status", "ignored");
        String ua = request.getHeader("User-Agent");
        // Bots are acknowledged but not recorded, so they get no signal to adapt to.
        if (Classifier.isBot(ua)) return Map.of("status", "accepted");
        if (body.visitorId() == null || body.sessionId() == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "visitorId and sessionId are required.");

        String utmSource = Classifier.clip(body.utmSource(), 120), utmMedium = Classifier.clip(body.utmMedium(), 120), utmCampaign = Classifier.clip(body.utmCampaign(), 120);
        String refHost = Classifier.referrerHost(body.referrer(), ownHost);
        String country = null;
        for (String h : COUNTRY_HEADERS) { country = Classifier.country(request.getHeader(h)); if (country != null) break; }
        var context = new AnalyticsStore.Context(hmac("v:" + body.visitorId()), hmac("s:" + body.sessionId()), path,
            Classifier.source(refHost, utmSource, utmMedium), refHost, utmSource, utmMedium, utmCampaign, Classifier.agent(ua), country);

        Instant now = Instant.now();
        switch (body.type()) {
            case "page_view" -> store.pageView(context, now);
            case "engagement" -> {
                if (body.seconds() == null || body.seconds() < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "seconds is required for engagement.");
                store.engagement(context, body.seconds(), now);
            }
            case "event" -> {
                Boolean conversion = body.name() == null ? null : EVENTS.get(body.name());
                if (conversion == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported analytics event.");
                store.event(context, body.name(), conversion, Classifier.clip(body.label(), "search".equals(body.name()) ? 60 : 160), now);
            }
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported analytics event.");
        }
        return Map.of("status", "accepted");
    }

    @GetMapping("/admin/analytics/summary")
    public Map<String, Object> summary(@RequestParam(defaultValue = "30") int days) {
        if (!List.of(1, 7, 30, 90, 365).contains(days)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "days must be 1 (today), 7, 30, 90 or 365");
        return store.summary(days, Instant.now());
    }

    @GetMapping("/admin/analytics/live")
    public Map<String, Object> live() { return store.live(Instant.now()); }

    private String hmac(String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(salt, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException(ex);
        }
    }

    public record Hit(
        @NotBlank @Pattern(regexp = "page_view|engagement|event") String type,
        @NotBlank @Size(max = 1024) String path,
        @Pattern(regexp = ID) String visitorId,
        @Pattern(regexp = ID) String sessionId,
        @Size(max = 2048) String referrer,
        @Size(max = 300) String utmSource, @Size(max = 300) String utmMedium, @Size(max = 300) String utmCampaign,
        @Pattern(regexp = "[a-z_]{2,48}") String name,
        @Size(max = 300) String label,
        @Min(1) @Max(1800) Integer seconds) {}
}
