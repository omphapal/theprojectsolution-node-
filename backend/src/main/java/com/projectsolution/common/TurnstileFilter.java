package com.projectsolution.common;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/**
 * Cloudflare Turnstile (free) on the public forms, checked on the server. OFF unless TURNSTILE_SECRET_KEY is set, so
 * nothing changes until the owner creates a Turnstile widget. When on, each POST to a form endpoint must carry a fresh
 * token in X-Turnstile-Token (the browser gets one from an invisible widget, src/lib/turnstile.ts); the token is
 * verified with Cloudflare's siteverify API before the form is processed.
 * If Cloudflare cannot be reached the form is let through (and logged): rate limits still apply, and an outage at
 * Cloudflare must not silently lose students' enquiries. A token Cloudflare rejects is always refused.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 11)
public class TurnstileFilter extends OncePerRequestFilter {
    /** Answers: true = human, false = rejected, null = could not check. */
    public interface Verifier { Boolean verify(String token, String remoteIp); }

    static final Set<String> PROTECTED = Set.of("/enquiries", "/requests/custom", "/leads/interest", "/leads/catalogue", "/leads/custom");
    private static final Logger log = LoggerFactory.getLogger(TurnstileFilter.class);
    private final boolean enabled;
    private final Verifier verifier;
    private final RateLimitFilter clients;

    @Autowired
    public TurnstileFilter(@Value("${app.turnstile.secret-key:}") String secret, RateLimitFilter clients, JsonMapper json) {
        this(!secret.isBlank(), siteverify(secret.trim(), json), clients);
    }
    public TurnstileFilter(boolean enabled, Verifier verifier, RateLimitFilter clients) {
        this.enabled = enabled; this.verifier = verifier; this.clients = clients;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!enabled || !"POST".equalsIgnoreCase(request.getMethod())) return true;
        return !PROTECTED.contains(request.getRequestURI().substring(request.getContextPath().length()));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        String token = request.getHeader("X-Turnstile-Token");
        Boolean ok = token == null || token.isBlank() || token.length() > 2048 ? Boolean.FALSE : verifier.verify(token, clients.clientAddress(request));
        if (ok == null) log.warn("Turnstile could not be checked (Cloudflare unreachable); form allowed, rate limits still apply.");
        if (Boolean.FALSE.equals(ok)) {
            response.setStatus(403);
            response.setContentType("application/json");
            response.getOutputStream().write("{\"status\":403,\"error\":\"Forbidden\",\"message\":\"The security check did not complete. Please reload the page and try again.\"}".getBytes(StandardCharsets.UTF_8));
            return;
        }
        chain.doFilter(request, response);
    }

    private static Verifier siteverify(String secret, JsonMapper json) {
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
        return (token, ip) -> {
            String form = "secret=" + URLEncoder.encode(secret, StandardCharsets.UTF_8) + "&response=" + URLEncoder.encode(token, StandardCharsets.UTF_8)
                + (ip == null ? "" : "&remoteip=" + URLEncoder.encode(ip, StandardCharsets.UTF_8));
            try {
                HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create("https://challenges.cloudflare.com/turnstile/v0/siteverify"))
                    .timeout(Duration.ofSeconds(6)).header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form)).build(), HttpResponse.BodyHandlers.ofString());
                if (r.statusCode() != 200) return null;
                return Boolean.TRUE.equals(json.readTree(r.body()).path("success").asBoolean(false));
            } catch (IOException ex) {
                return null;
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                return null;
            }
        };
    }
}
