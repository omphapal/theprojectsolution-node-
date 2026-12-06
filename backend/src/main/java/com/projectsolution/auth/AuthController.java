package com.projectsolution.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.projectsolution.audit.AuditService;

@RestController
@RequestMapping("/auth")
public class AuthController {
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository contexts;
    private final AuditService audit;
    private final AdminUserRepository users;
    private final AdminAccessSettings settings;
    private final GoogleIdentityVerifier google;
    public AuthController(AuthenticationManager authenticationManager, SecurityContextRepository contexts, AuditService audit, AdminUserRepository users,
                          AdminAccessSettings settings, GoogleIdentityVerifier google) {
        this.authenticationManager = authenticationManager; this.contexts = contexts; this.audit = audit; this.users = users;
        this.settings = settings; this.google = google;
    }

    /** Which sign-in methods the login page should offer. Reveals no account information. */
    @GetMapping("/options") public Map<String, Object> options() {
        return Map.of("google", google.configured(), "passwordLogin", settings.passwordLogin());
    }

    @GetMapping("/csrf") public Map<String, String> csrf(CsrfToken token) { return Map.of("token", token.getToken()); }

    @PostMapping("/login")
    public Map<String, Object> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
        if (!settings.passwordLogin()) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Password sign-in is turned off. Use Continue with Google.");
        try {
            Authentication auth = authenticationManager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
            var old = request.getSession(false);
            if (old != null) old.invalidate();
            SecurityContext context = SecurityContextHolder.getContextHolderStrategy().createEmptyContext();
            context.setAuthentication(auth);
            SecurityContextHolder.getContextHolderStrategy().setContext(context);
            contexts.saveContext(context, request, response);
            users.findByUsername(auth.getName()).ifPresent(u -> { u.markSignedIn(); users.save(u); });
            audit.record("LOGIN", "ADMIN_USER", auth.getName());
            return session(auth);
        } catch (org.springframework.security.core.AuthenticationException ex) {
            // Username only (truncated); the password is never recorded. Repeats are capped by the login rate limit.
            audit.record("LOGIN_FAILED", "ADMIN_USER", body.username().length() > 80 ? body.username().substring(0, 80) : body.username());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }
    }

    @GetMapping("/me") public Map<String, Object> me(Authentication authentication) { return session(authentication); }

    @PostMapping("/logout") public Map<String, String> logout(Authentication authentication, HttpServletRequest request, HttpServletResponse response) {
        if (authentication != null && authentication.isAuthenticated()) audit.record("LOGOUT", "ADMIN_USER", authentication.getName());
        new SecurityContextLogoutHandler().logout(request, response, authentication);
        return Map.of("status", "ok");
    }

    private Map<String, Object> session(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        AdminUser user = users.findByUsername(auth.getName()).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        var body = new java.util.LinkedHashMap<String, Object>();
        body.put("username", user.getUsername());
        body.put("displayName", user.getDisplayName());
        body.put("email", user.getEmail());
        body.put("role", user.getRole().name());
        body.put("roles", user.getRole().authorities().stream().map(a -> a.getAuthority()).toList());
        body.put("passwordAccount", user.getPasswordHash() != null);
        body.put("primaryOwner", settings.isPrimaryOwner(user));
        return body;
    }

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {}
}
