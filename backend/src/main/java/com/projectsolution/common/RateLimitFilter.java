package com.projectsolution.common;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Fixed-window rate limits for public write endpoints (login brute force, form spam, analytics floods).
 * Counters are in memory and keyed by rule + client address. Refused requests are kept for 24 hours as security
 * events with the address reduced to its network (IPv4 /24, IPv6 /48), never the full address; nothing is persisted.
 * For several API instances, move this to the edge (CDN/WAF) or a shared store.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RateLimitFilter extends OncePerRequestFilter {
    public record Rule(String name, String method, String path, int limit, long windowSeconds) {}
    /** A refused request: when, which rule, which path, and the client's network (not its full address). */
    public record SecurityEvent(Instant at, String rule, String path, String network) {}

    static final List<Rule> RULES = List.of(
        new Rule("login", "POST", "/auth/login", 10, 300),
        // Each Google callback makes one server-to-server call to Google's token endpoint.
        new Rule("google-login", "GET", "/auth/google/callback", 20, 300),
        new Rule("enquiry", "POST", "/enquiries", 8, 3600),
        new Rule("custom", "POST", "/requests/custom", 5, 3600),
        new Rule("analytics", "POST", "/analytics/events", 300, 300),
        new Rule("interest", "POST", "/leads/interest", 30, 3600),
        new Rule("catalogue-unlock", "POST", "/leads/catalogue", 20, 3600),
        new Rule("custom-wizard", "POST", "/leads/custom", 6, 3600),
        new Rule("activity-choice", "POST", "/leads/activity", 20, 3600),
        new Rule("recommend", "POST", "/catalogue/recommend", 60, 300),
        // The site loads the whole (locked or teaser) catalogue in one call for client-side filtering, so the page size
        // stays high (up to 1000); this rule bounds how often one network can pull that full list.
        new Rule("catalogue-list", "GET", "/catalogue/projects", 240, 300),
        // Each inspection costs up to 7 GitHub API calls from this server (60/hour without GITHUB_TOKEN); results are cached.
        new Rule("github", "POST", "/github/inspect", 20, 3600));

    private static final int MAX_EVENTS = 1000;
    private static final long EVENT_RETENTION_SECONDS = 24 * 3600;
    /** Literal IPv4/IPv6 only, so a header value can never trigger a DNS lookup. */
    private static final Pattern IP_LITERAL = Pattern.compile("^[0-9A-Fa-f:.]{2,45}$");

    private record Window(long start, AtomicInteger count) {}
    private record Cidr(byte[] network, int bits) {}
    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);
    private final AtomicBoolean warnedNoForwardedFor = new AtomicBoolean();

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final List<Rule> rules;
    private final List<Cidr> trustedProxies;
    private final boolean enabled;
    private final ConcurrentLinkedDeque<SecurityEvent> events = new ConcurrentLinkedDeque<>();
    private final Map<String, AtomicLong> refusedTotals = new ConcurrentHashMap<>();
    private final Instant startedAt = Instant.now();
    private volatile long lastSweep = 0;

    public RateLimitFilter(boolean enabled, String trusted) { this(enabled, trusted, ""); }

    /**
     * @param trusted proxies whose X-Forwarded-For is honoured: addresses or CIDR ranges (e.g. the Docker network
     *                172.16.0.0/12 between nginx, Next.js and the API)
     * @param overrides optional per-rule limits, e.g. "login=5/300,enquiry=4/3600" (requests/seconds)
     */
    @Autowired
    public RateLimitFilter(@Value("${app.rate-limit.enabled:true}") boolean enabled,
                           @Value("${app.rate-limit.trusted-proxies:127.0.0.1,::1,0:0:0:0:0:0:0:1}") String trusted,
                           @Value("${app.rate-limit.overrides:}") String overrides) {
        this.enabled = enabled;
        this.trustedProxies = Arrays.stream(trusted.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(RateLimitFilter::cidr).toList();
        this.rules = applyOverrides(overrides);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        Rule rule = enabled ? match(request) : null;
        if (rule == null) { chain.doFilter(request, response); return; }
        long now = Instant.now().getEpochSecond();
        sweep(now);
        String client = clientAddress(request);
        String key = rule.name() + "|" + client;
        Window w = windows.compute(key, (k, old) -> old == null || now - old.start() >= rule.windowSeconds() ? new Window(now, new AtomicInteger()) : old);
        if (w.count().incrementAndGet() > rule.limit()) {
            record(rule, client);
            long retry = Math.max(1, rule.windowSeconds() - (now - w.start()));
            response.setStatus(429);
            response.setHeader("Retry-After", String.valueOf(retry));
            response.setContentType("application/json");
            response.getOutputStream().write(("{\"status\":429,\"error\":\"Too Many Requests\",\"message\":\"Too many requests. Please wait "
                + (retry >= 120 ? (retry / 60) + " minutes" : retry + " seconds") + " and try again.\"}").getBytes(StandardCharsets.UTF_8));
            return;
        }
        chain.doFilter(request, response);
    }

    private Rule match(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        for (Rule r : rules) if (r.method().equalsIgnoreCase(request.getMethod()) && r.path().equals(path)) return r;
        return null;
    }

    /**
     * The direct peer, unless it is a trusted proxy (nginx, the Next.js server); then the right-most untrusted
     * X-Forwarded-For entry. Left-most entries are client-controlled and ignored.
     */
    public String clientAddress(HttpServletRequest request) {
        String peer = request.getRemoteAddr();
        if (!trusted(peer)) return peer;
        String xff = request.getHeader("X-Forwarded-For");
        if (xff == null || xff.isBlank()) {
            // A trusted proxy that does not say who the client is: every visitor would share one bucket.
            if (warnedNoForwardedFor.compareAndSet(false, true))
                log.warn("Request from a trusted proxy has no X-Forwarded-For; rate limits are shared by all clients behind it. "
                    + "Configure the reverse proxy to set X-Forwarded-For (see deploy/nginx).");
            return peer;
        }
        String[] hops = xff.split(",");
        for (int i = hops.length - 1; i >= 0; i--) {
            String hop = hops[i].trim();
            if (hop.isEmpty() || trusted(hop)) continue;
            // Anything but a literal IP (a hostname, "unknown", junk) is not a client address: fall back to the peer
            // rather than letting a header value choose the rate-limit bucket.
            return literal(hop) == null ? peer : hop;
        }
        return peer;
    }

    private boolean trusted(String address) {
        byte[] ip = literal(address);
        if (ip == null) return false;
        for (Cidr c : trustedProxies) if (c != null && contains(c, ip)) return true;
        return false;
    }

    // ---------------------------------------------------------------------------------------------- security events

    private void record(Rule rule, String client) {
        refusedTotals.computeIfAbsent(rule.name(), k -> new AtomicLong()).incrementAndGet();
        events.addFirst(new SecurityEvent(Instant.now(), rule.name(), rule.path(), network(client)));
        while (events.size() > MAX_EVENTS) events.pollLast();
    }

    /** Refused requests from the last 24 hours, newest first (capped at 1000). */
    public List<SecurityEvent> recentEvents() {
        Instant cutoff = Instant.now().minusSeconds(EVENT_RETENTION_SECONDS);
        return events.stream().filter(e -> e.at().isAfter(cutoff)).toList();
    }

    /** Summary for dashboards: refused requests in the last hour and 24 hours, by rule, and the busiest networks. */
    public Map<String, Object> summary() {
        List<SecurityEvent> day = recentEvents();
        Instant hourAgo = Instant.now().minusSeconds(3600);
        Map<String, Long> byRule = new LinkedHashMap<>();
        Map<String, Long> byNetwork = new LinkedHashMap<>();
        long lastHour = 0;
        for (SecurityEvent e : day) {
            byRule.merge(e.rule(), 1L, Long::sum);
            byNetwork.merge(e.network(), 1L, Long::sum);
            if (e.at().isAfter(hourAgo)) lastHour++;
        }
        List<Map<String, Object>> top = new ArrayList<>();
        byNetwork.entrySet().stream().sorted(Map.Entry.<String, Long>comparingByValue(Comparator.reverseOrder())).limit(5)
            .forEach(e -> top.add(Map.of("network", e.getKey(), "refused", e.getValue())));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("enabled", enabled);
        out.put("refusedLastHour", lastHour);
        out.put("refused24h", day.size());
        out.put("byRule", byRule);
        out.put("topNetworks", top);
        out.put("since", startedAt);
        out.put("refusedSinceStart", refusedTotals.entrySet().stream().collect(java.util.stream.Collectors.toMap(Map.Entry::getKey, e -> e.getValue().get())));
        out.put("limits", rules.stream().map(r -> Map.of("rule", r.name(), "method", r.method(), "path", r.path(), "limit", r.limit(), "windowSeconds", r.windowSeconds())).toList());
        return out;
    }

    /** IPv4 → a.b.c.0/24, IPv6 → first 48 bits; anything unparsable → "unknown". */
    static String network(String address) {
        byte[] ip = literal(address);
        if (ip == null) return "unknown";
        if (ip.length == 4) return (ip[0] & 0xff) + "." + (ip[1] & 0xff) + "." + (ip[2] & 0xff) + ".0/24";
        return String.format("%x:%x:%x::/48", ((ip[0] & 0xff) << 8) | (ip[1] & 0xff), ((ip[2] & 0xff) << 8) | (ip[3] & 0xff), ((ip[4] & 0xff) << 8) | (ip[5] & 0xff));
    }

    // ---------------------------------------------------------------------------------------------- helpers

    private static List<Rule> applyOverrides(String overrides) {
        Map<String, int[]> custom = new LinkedHashMap<>();
        for (String part : overrides.split(",")) {
            String p = part.trim();
            if (p.isEmpty()) continue;
            String[] kv = p.split("=");
            String[] lw = kv.length == 2 ? kv[1].split("/") : new String[0];
            if (lw.length != 2) throw new IllegalArgumentException("app.rate-limit.overrides: use rule=requests/seconds, got '" + p + "'");
            custom.put(kv[0].trim(), new int[] { Integer.parseInt(lw[0].trim()), Integer.parseInt(lw[1].trim()) });
        }
        for (String name : custom.keySet())
            if (RULES.stream().noneMatch(r -> r.name().equals(name))) throw new IllegalArgumentException("app.rate-limit.overrides: unknown rule '" + name + "'");
        return RULES.stream().map(r -> custom.containsKey(r.name())
            ? new Rule(r.name(), r.method(), r.path(), custom.get(r.name())[0], custom.get(r.name())[1]) : r).toList();
    }

    private static Cidr cidr(String spec) {
        String[] parts = spec.split("/");
        byte[] ip = literal(parts[0]);
        if (ip == null) throw new IllegalArgumentException("app.rate-limit.trusted-proxies: not an IP address or CIDR range: " + spec);
        int bits = parts.length > 1 ? Integer.parseInt(parts[1]) : ip.length * 8;
        if (bits < 0 || bits > ip.length * 8) throw new IllegalArgumentException("app.rate-limit.trusted-proxies: bad prefix length in " + spec);
        return new Cidr(ip, bits);
    }

    private static boolean contains(Cidr c, byte[] ip) {
        byte[] net = c.network();
        if (net.length != ip.length) {
            // ::ffff:a.b.c.d (IPv4-mapped) against an IPv4 range.
            if (net.length == 4 && ip.length == 16 && isMapped(ip)) ip = Arrays.copyOfRange(ip, 12, 16);
            else return false;
        }
        int full = c.bits() / 8, rest = c.bits() % 8;
        for (int i = 0; i < full; i++) if (net[i] != ip[i]) return false;
        if (rest == 0) return true;
        int mask = (0xff << (8 - rest)) & 0xff;
        return (net[full] & mask) == (ip[full] & mask);
    }

    private static boolean isMapped(byte[] ip) {
        for (int i = 0; i < 10; i++) if (ip[i] != 0) return false;
        return (ip[10] & 0xff) == 0xff && (ip[11] & 0xff) == 0xff;
    }

    /** Parses only literal addresses (never resolves names). */
    private static byte[] literal(String address) {
        if (address == null) return null;
        String a = address.trim();
        int zone = a.indexOf('%');
        if (zone > 0) a = a.substring(0, zone);
        if (a.startsWith("[") && a.endsWith("]")) a = a.substring(1, a.length() - 1);
        if (!IP_LITERAL.matcher(a).matches() || (!a.contains(":") && !a.matches("\\d{1,3}(\\.\\d{1,3}){3}"))) return null;
        try { return InetAddress.getByName(a).getAddress(); } catch (UnknownHostException ex) { return null; }
    }

    private void sweep(long now) {
        if (now - lastSweep < 60) return;
        lastSweep = now;
        windows.entrySet().removeIf(e -> now - e.getValue().start() > 3600);
        Instant cutoff = Instant.now().minusSeconds(EVENT_RETENTION_SECONDS);
        events.removeIf(e -> e.at().isBefore(cutoff));
    }

    /** Test hook. */
    public void reset() { windows.clear(); events.clear(); refusedTotals.clear(); }
}
