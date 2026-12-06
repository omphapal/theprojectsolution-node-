package com.projectsolution.common;

import static org.junit.jupiter.api.Assertions.*;

import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class TurnstileFilterTest {
    private final RateLimitFilter clients = new RateLimitFilter(true, "127.0.0.1");

    private int call(TurnstileFilter f, String method, String path, String token) throws Exception {
        var req = new MockHttpServletRequest(method, "/api" + path);
        req.setContextPath("/api");
        req.setRemoteAddr("203.0.113.9");
        if (token != null) req.addHeader("X-Turnstile-Token", token);
        var res = new MockHttpServletResponse();
        f.doFilter(req, res, new MockFilterChain());
        return res.getStatus();
    }

    @Test void offWithoutSecretKey() throws Exception {
        var f = new TurnstileFilter(false, (t, ip) -> false, clients);
        assertEquals(200, call(f, "POST", "/enquiries", null));
    }

    @Test void formsNeedAValidTokenWhenOn() throws Exception {
        AtomicReference<String> seenIp = new AtomicReference<>();
        var f = new TurnstileFilter(true, (t, ip) -> { seenIp.set(ip); return "good".equals(t); }, clients);
        assertEquals(403, call(f, "POST", "/enquiries", null));
        assertEquals(403, call(f, "POST", "/requests/custom", "forged"));
        assertEquals(200, call(f, "POST", "/leads/catalogue", "good"));
        assertEquals("203.0.113.9", seenIp.get(), "the visitor's address is sent to Cloudflare, as siteverify expects");
        // Reads and non-form endpoints are untouched.
        assertEquals(200, call(f, "GET", "/catalogue/projects", null));
        assertEquals(200, call(f, "POST", "/analytics/events", null));
    }

    @Test void cloudflareOutageDoesNotLoseForms() throws Exception {
        var f = new TurnstileFilter(true, (t, ip) -> null, clients);
        assertEquals(200, call(f, "POST", "/enquiries", "any"));
    }
}
