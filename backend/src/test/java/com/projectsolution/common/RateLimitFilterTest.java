package com.projectsolution.common;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RateLimitFilterTest {
    private final RateLimitFilter filter = new RateLimitFilter(true, "127.0.0.1,::1");

    private MockHttpServletResponse post(String path, String peer, String xff) throws Exception {
        var req = new MockHttpServletRequest("POST", "/api" + path);
        req.setContextPath("/api");
        req.setRemoteAddr(peer);
        if (xff != null) req.addHeader("X-Forwarded-For", xff);
        var res = new MockHttpServletResponse();
        filter.doFilter(req, res, new MockFilterChain());
        return res;
    }

    @Test void blocksLoginAfterTenAttemptsPerClient() throws Exception {
        for (int i = 0; i < 10; i++) assertEquals(200, post("/auth/login", "203.0.113.5", null).getStatus());
        MockHttpServletResponse blocked = post("/auth/login", "203.0.113.5", null);
        assertEquals(429, blocked.getStatus());
        assertNotNull(blocked.getHeader("Retry-After"));
        assertTrue(blocked.getContentAsString().contains("Too many requests"));
        // A different client is unaffected.
        assertEquals(200, post("/auth/login", "203.0.113.6", null).getStatus());
    }

    @Test void usesRightMostUntrustedForwardedAddressBehindTrustedProxy() throws Exception {
        // Spoofed left-most entries must not let one client rotate identities.
        for (int i = 0; i < 10; i++) assertEquals(200, post("/auth/login", "127.0.0.1", "10.9.9." + i + ", 198.51.100.7").getStatus());
        assertEquals(429, post("/auth/login", "127.0.0.1", "1.1.1.1, 198.51.100.7").getStatus());
    }

    @Test void ignoresForwardedHeaderFromUntrustedPeer() {
        var req = new MockHttpServletRequest("POST", "/api/enquiries");
        req.setRemoteAddr("198.51.100.20");
        req.addHeader("X-Forwarded-For", "8.8.8.8");
        assertEquals("198.51.100.20", filter.clientAddress(req));
    }

    @Test void doesNotLimitReadsOrOtherPaths() throws Exception {
        for (int i = 0; i < 50; i++) {
            var req = new MockHttpServletRequest("GET", "/api/projects");
            req.setContextPath("/api");
            req.setRemoteAddr("203.0.113.9");
            var res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertEquals(200, res.getStatus());
        }
    }

    @Test void trustsProxyCidrRangesAndIpv4MappedPeers() throws Exception {
        var behindCidr = new RateLimitFilter(true, "10.0.0.0/8, 172.16.0.0/12");
        var req = new MockHttpServletRequest("POST", "/api/enquiries");
        req.setRemoteAddr("172.20.3.4");
        req.addHeader("X-Forwarded-For", "8.8.8.8, 198.51.100.44");
        assertEquals("198.51.100.44", behindCidr.clientAddress(req));
        var outside = new MockHttpServletRequest("POST", "/api/enquiries");
        outside.setRemoteAddr("172.32.0.1"); // just outside 172.16.0.0/12
        outside.addHeader("X-Forwarded-For", "198.51.100.44");
        assertEquals("172.32.0.1", behindCidr.clientAddress(outside));
        // Hostnames in the header are ignored (no DNS lookups), the trusted peer itself is used instead.
        var hostname = new MockHttpServletRequest("POST", "/api/enquiries");
        hostname.setRemoteAddr("10.1.2.3");
        hostname.addHeader("X-Forwarded-For", "evil.example.com");
        assertEquals("10.1.2.3", behindCidr.clientAddress(hostname));
    }

    @Test void overridesChangeLimitsAndRejectUnknownRules() throws Exception {
        var strict = new RateLimitFilter(true, "", "login=2/60");
        for (int i = 0; i < 2; i++) {
            var req = new MockHttpServletRequest("POST", "/api/auth/login"); req.setContextPath("/api"); req.setRemoteAddr("203.0.113.70");
            var res = new MockHttpServletResponse(); strict.doFilter(req, res, new MockFilterChain()); assertEquals(200, res.getStatus());
        }
        var req = new MockHttpServletRequest("POST", "/api/auth/login"); req.setContextPath("/api"); req.setRemoteAddr("203.0.113.70");
        var res = new MockHttpServletResponse(); strict.doFilter(req, res, new MockFilterChain());
        assertEquals(429, res.getStatus());
        assertThrows(IllegalArgumentException.class, () -> new RateLimitFilter(true, "", "nosuchrule=1/60"));
    }

    @Test void recordsRefusalsWithMaskedNetworkOnly() throws Exception {
        for (int i = 0; i < 11; i++) post("/auth/login", "203.0.113.88", null);
        var events = filter.recentEvents();
        assertEquals(1, events.size());
        assertEquals("login", events.get(0).rule());
        assertEquals("203.0.113.0/24", events.get(0).network());
        assertFalse(events.toString().contains("203.0.113.88"));
        var summary = filter.summary();
        assertEquals(1L, ((Number) summary.get("refusedLastHour")).longValue());
        assertEquals("2001:db8:1::/48", RateLimitFilter.network("2001:db8:1:2:3:4:5:6"));
    }
}
