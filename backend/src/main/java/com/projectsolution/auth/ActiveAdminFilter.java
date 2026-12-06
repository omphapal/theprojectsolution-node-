package com.projectsolution.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Spring Security checks an account only when it signs in. This filter re-reads it on every authenticated request
 * (one indexed lookup), so the owner's changes apply at once:
 * <ul>
 *   <li>disabled or removed: the session is ended and the request gets 401;</li>
 *   <li>role changed: the session's permissions are replaced with the new role's before authorization runs;</li>
 *   <li>signed in longer ago than the absolute limit (default 12 hours): the session ends even if it was used
 *       constantly, so a stolen or forgotten session cannot live forever. Sign-in always starts a new session,
 *       so the session's creation time is the sign-in time.</li>
 * </ul>
 * Not a @Component: it is added to the security chain only.
 */
public class ActiveAdminFilter extends OncePerRequestFilter {
    private final AdminUserRepository users;
    private final SecurityContextRepository contexts;
    private final long maxSessionMillis;
    public ActiveAdminFilter(AdminUserRepository users, SecurityContextRepository contexts) { this(users, contexts, java.time.Duration.ofHours(12)); }
    public ActiveAdminFilter(AdminUserRepository users, SecurityContextRepository contexts, java.time.Duration maxSession) {
        this.users = users; this.contexts = contexts; this.maxSessionMillis = maxSession.toMillis();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken)) {
            AdminUser account = users.findByUsername(auth.getName()).filter(AdminUser::isActive).orElse(null);
            var existing = request.getSession(false);
            boolean expired = existing != null && System.currentTimeMillis() - existing.getCreationTime() > maxSessionMillis;
            if (account == null || expired) {
                SecurityContextHolder.clearContext();
                var session = request.getSession(false);
                if (session != null) session.invalidate();
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                response.setContentType("application/json");
                response.getOutputStream().write("{\"status\":401,\"error\":\"Unauthorized\",\"message\":\"Your session has ended. Sign in again.\"}".getBytes(StandardCharsets.UTF_8));
                return;
            }
            var current = new HashSet<String>();
            for (GrantedAuthority a : auth.getAuthorities()) if (a.getAuthority().startsWith("ROLE_")) current.add(a.getAuthority());
            var wanted = new HashSet<String>();
            for (GrantedAuthority a : account.getRole().authorities()) wanted.add(a.getAuthority());
            if (!current.equals(wanted)) {
                SecurityContext context = SecurityContextHolder.getContextHolderStrategy().createEmptyContext();
                context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(account.getUsername(), null, account.getRole().authorities()));
                SecurityContextHolder.getContextHolderStrategy().setContext(context);
                contexts.saveContext(context, request, response);
            }
        }
        chain.doFilter(request, response);
    }
}
