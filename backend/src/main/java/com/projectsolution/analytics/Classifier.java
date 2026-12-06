package com.projectsolution.analytics;

import java.net.URI;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Reduces request metadata to coarse, non-identifying categories. Raw user-agent strings and
 * full referrer URLs are never stored; only the category (and the referrer host) are kept.
 */
final class Classifier {
    private Classifier() {}

    private static final Pattern BOT = Pattern.compile(
        "bot|crawl|spider|slurp|scrape|headless|lighthouse|pagespeed|preview|monitor|uptime|curl/|wget/|python-|java/|java-http|go-http|okhttp|axios/|node-fetch|undici|httpclient|http-client|postman|insomnia|phantomjs|selenium|playwright|puppeteer|facebookexternalhit|whatsapp/",
        Pattern.CASE_INSENSITIVE);

    static boolean isBot(String ua) {
        return ua == null || ua.isBlank() || ua.length() < 20 || BOT.matcher(ua).find();
    }

    record Agent(String device, String browser, String os) {}

    static Agent agent(String ua) {
        String s = ua == null ? "" : ua.toLowerCase(Locale.ROOT);
        String os = s.contains("android") ? "Android"
            : s.contains("iphone") || s.contains("ipad") || s.contains("ipod") ? "iOS"
            : s.contains("cros") ? "ChromeOS"
            : s.contains("windows") ? "Windows"
            : s.contains("mac os x") || s.contains("macintosh") ? "macOS"
            : s.contains("linux") ? "Linux" : "Other";
        String browser = s.contains("edg/") || s.contains("edga/") || s.contains("edgios/") ? "Edge"
            : s.contains("opr/") || s.contains("opera") ? "Opera"
            : s.contains("samsungbrowser") ? "Samsung Internet"
            : s.contains("ucbrowser") ? "UC Browser"
            : s.contains("firefox/") || s.contains("fxios/") ? "Firefox"
            : s.contains("chrome/") || s.contains("crios/") ? "Chrome"
            : s.contains("safari/") ? "Safari" : "Other";
        String device = s.contains("ipad") || s.contains("tablet") || (s.contains("android") && !s.contains("mobile")) ? "tablet"
            : s.contains("mobi") || s.contains("iphone") || s.contains("ipod") ? "mobile"
            : s.isEmpty() ? "unknown" : "desktop";
        return new Agent(device, browser, os);
    }

    private static final Set<String> SEARCH = Set.of("google", "bing", "duckduckgo", "yahoo", "yandex", "baidu", "ecosia", "brave", "startpage");
    private static final Set<String> SOCIAL = Set.of("facebook", "instagram", "linkedin", "twitter", "x", "t", "youtube", "reddit", "whatsapp", "wa", "telegram", "pinterest", "quora", "threads", "lnkd");
    private static final Set<String> EMAIL = Set.of("mail", "outlook", "gmail");

    /** Referrer host without "www.", or null when absent, malformed or the site itself. */
    static String referrerHost(String referrer, String ownHost) {
        if (referrer == null || referrer.isBlank()) return null;
        try {
            String host = URI.create(referrer.trim()).getHost();
            if (host == null) return null;
            host = host.toLowerCase(Locale.ROOT);
            if (host.startsWith("www.")) host = host.substring(4);
            if (ownHost != null && (host.equals(ownHost) || host.endsWith("." + ownHost))) return null;
            return host.length() > 255 ? host.substring(0, 255) : host;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    static String source(String referrerHost, String utmSource, String utmMedium) {
        String medium = utmMedium == null ? "" : utmMedium.toLowerCase(Locale.ROOT);
        if (medium.contains("email") || medium.contains("newsletter")) return "email";
        if (utmSource != null || !medium.isEmpty()) {
            if (medium.contains("social")) return "social";
            if (medium.contains("organic")) return "search";
            return "campaign";
        }
        if (referrerHost == null) return "direct";
        for (String label : referrerHost.split("\\.")) {
            if (SEARCH.contains(label)) return "search";
            if (SOCIAL.contains(label)) return "social";
            if (EMAIL.contains(label)) return "email";
        }
        return "referral";
    }

    /** Two-letter country from a trusted CDN/edge header; nothing is derived from IP addresses here. */
    static String country(String header) {
        if (header == null) return null;
        String c = header.trim().toUpperCase(Locale.ROOT);
        return c.matches("[A-Z]{2}") && !c.equals("XX") && !c.equals("T1") ? c : null;
    }

    /** Normalises a client-supplied path: strips query/fragment, rejects anything that is not a site path. */
    static String path(String raw) {
        if (raw == null) return null;
        String p = raw.trim();
        int cut = p.indexOf('?'); if (cut >= 0) p = p.substring(0, cut);
        cut = p.indexOf('#'); if (cut >= 0) p = p.substring(0, cut);
        if (!p.startsWith("/") || p.startsWith("//") || p.length() > 512 || p.chars().anyMatch(ch -> ch < 0x20 || ch == 0x7f)) return null;
        if (p.length() > 1 && p.endsWith("/")) p = p.substring(0, p.length() - 1);
        return p;
    }

    static String clip(String value, int max) {
        if (value == null) return null;
        String v = value.trim().replaceAll("\\p{Cntrl}", "");
        if (v.isEmpty()) return null;
        return v.length() > max ? v.substring(0, max) : v;
    }
}
