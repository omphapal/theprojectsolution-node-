package com.projectsolution.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.time.Duration;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;

/** The absolute session lifetime: a session older than the limit ends even while it is being used. */
class ActiveAdminFilterTest {
    @AfterEach void clear() { SecurityContextHolder.clearContext(); }

    private MockHttpServletResponse run(Duration max, MockHttpSession session) throws Exception {
        AdminUser user = mock(AdminUser.class);
        when(user.isActive()).thenReturn(true);
        when(user.getUsername()).thenReturn("owner@example.com");
        when(user.getRole()).thenReturn(AdminRole.ADMIN);
        AdminUserRepository users = mock(AdminUserRepository.class);
        when(users.findByUsername("owner@example.com")).thenReturn(Optional.of(user));
        SecurityContextHolder.getContext().setAuthentication(
            UsernamePasswordAuthenticationToken.authenticated("owner@example.com", null, AdminRole.ADMIN.authorities()));
        var req = new MockHttpServletRequest("GET", "/api/admin/dashboard");
        req.setSession(session);
        var res = new MockHttpServletResponse();
        new ActiveAdminFilter(users, new HttpSessionSecurityContextRepository(), max).doFilter(req, res, new MockFilterChain());
        return res;
    }

    @Test void freshSessionPasses() throws Exception {
        var session = new MockHttpSession();
        assertEquals(200, run(Duration.ofHours(12), session).getStatus());
        assertFalse(session.isInvalid());
    }

    @Test void sessionOlderThanTheLimitEnds() throws Exception {
        var session = new MockHttpSession();
        Thread.sleep(20);
        var res = run(Duration.ofMillis(5), session);
        assertEquals(401, res.getStatus());
        assertTrue(session.isInvalid());
        assertTrue(res.getContentAsString().contains("Sign in again"));
    }
}
