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
    public AuthController(AuthenticationManager authenticationManager, SecurityContextRepository contexts, AuditService audit) { this.authenticationManager = authenticationManager; this.contexts = contexts; this.audit = audit; }

    @GetMapping("/csrf") public Map<String, String> csrf(CsrfToken token) { return Map.of("token", token.getToken()); }

    @PostMapping("/login")
    public Map<String, Object> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
        try {
            Authentication auth = authenticationManager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
            var old = request.getSession(false);
            if (old != null) old.invalidate();
            SecurityContext context = SecurityContextHolder.getContextHolderStrategy().createEmptyContext();
            context.setAuthentication(auth);
            SecurityContextHolder.getContextHolderStrategy().setContext(context);
            contexts.saveContext(context, request, response);
            audit.record("LOGIN", "ADMIN_USER", auth.getName());
            return session(auth);
        } catch (org.springframework.security.core.AuthenticationException ex) {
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
        return Map.of("username", auth.getName(), "roles", auth.getAuthorities().stream().map(a -> a.getAuthority()).toList());
    }

    public record LoginRequest(@NotBlank String username, @NotBlank String password, String otp) {}
}
