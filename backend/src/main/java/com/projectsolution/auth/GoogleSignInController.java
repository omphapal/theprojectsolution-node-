package com.projectsolution.auth;

import com.projectsolution.audit.AuditService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * "Continue with Google" for the admin panel. The browser goes
 * /backend/auth/google/start -> Google -> /backend/auth/google/callback -> /admin (or back to the login page with a reason).
 * <p>
 * The account is looked up only from what Google signed (sub, then the verified email); nothing the browser sends
 * decides who you are or what role you get. Only accounts the owner authorized (or ADMIN_OWNER_EMAIL) get in.
 * Accounts are never created here.
 */
@RestController
@RequestMapping("/auth/google")
public class GoogleSignInController {
    private static final Logger log = LoggerFactory.getLogger(GoogleSignInController.class);
    private static final String STATE = "google.state", NONCE = "google.nonce", VERIFIER = "google.verifier", NEXT = "google.next";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final GoogleIdentityVerifier google;
    private final AdminUserRepository users;
    private final SecurityContextRepository contexts;
    private final AuditService audit;
    private final String frontendUrl;

    public GoogleSignInController(GoogleIdentityVerifier google, AdminUserRepository users, SecurityContextRepository contexts,
                                  AuditService audit, @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl) {
        this.google = google; this.users = users; this.contexts = contexts; this.audit = audit;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    }

    @GetMapping("/start")
    public ResponseEntity<Void> start(@RequestParam(required = false) String next, HttpServletRequest request) {
        if (!google.configured()) return toLogin("unavailable");
        HttpSession session = request.getSession(true);
        String state = random(32), nonce = random(32), verifier = random(48);
        session.setAttribute(STATE, state);
        session.setAttribute(NONCE, nonce);
        session.setAttribute(VERIFIER, verifier);
        session.setAttribute(NEXT, safeNext(next));
        return redirect(google.authorizationUrl(state, nonce, challenge(verifier)));
    }

    @GetMapping("/callback") @Transactional
    public ResponseEntity<Void> callback(@RequestParam(required = false) String code, @RequestParam(required = false) String state,
                                         @RequestParam(required = false) String error, HttpServletRequest request, HttpServletResponse response) {
        HttpSession session = request.getSession(false);
        if (session == null) return toLogin("expired");
        String expectedState = (String) session.getAttribute(STATE);
        String nonce = (String) session.getAttribute(NONCE);
        String verifier = (String) session.getAttribute(VERIFIER);
        String next = (String) session.getAttribute(NEXT);
        // One attempt per start: the values cannot be replayed.
        session.removeAttribute(STATE); session.removeAttribute(NONCE); session.removeAttribute(VERIFIER); session.removeAttribute(NEXT);

        if (expectedState == null || state == null || !MessageDigest.isEqual(expectedState.getBytes(StandardCharsets.UTF_8), state.getBytes(StandardCharsets.UTF_8)))
            return toLogin("expired");
        if (error != null) return toLogin("access_denied".equals(error) ? "cancelled" : "google");
        if (code == null || code.isBlank()) return toLogin("google");

        GoogleIdentityVerifier.GoogleIdentity identity;
        try {
            identity = google.exchange(code, verifier, nonce);
        } catch (GoogleIdentityVerifier.GoogleSignInException ex) {
            log.warn("Google sign-in rejected: {}", ex.getMessage());
            audit.record("LOGIN_DENIED_GOOGLE_TOKEN", "ADMIN_USER", null);
            return toLogin("google");
        }

        String email = AdminAccessSettings.normalise(identity.email());
        AdminUser account = identity.emailVerified() && !email.isEmpty() ? match(identity.subject(), email) : null;
        if (account == null || !account.isActive()) {
            audit.record("LOGIN_DENIED", "ADMIN_USER", email.isEmpty() ? null : truncate(email));
            return toLogin("denied");
        }
        if (account.getGoogleSubject() == null) account.linkGoogle(identity.subject());
        account.markSignedIn();

        // New session id (no fixation), then store the signed-in context in it.
        session.invalidate();
        request.getSession(true);
        SecurityContext context = SecurityContextHolder.getContextHolderStrategy().createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(account.getUsername(), null, account.getRole().authorities()));
        SecurityContextHolder.getContextHolderStrategy().setContext(context);
        contexts.saveContext(context, request, response);
        audit.record("LOGIN_GOOGLE", "ADMIN_USER", account.getUsername());
        return redirect(frontendUrl + (next == null ? "/admin" : next));
    }

    /**
     * Google's stable id first. On the first sign-in the authorized email links the id; after that an email
     * whose account is linked to a different Google id is refused (a recycled or reassigned address).
     */
    private AdminUser match(String subject, String email) {
        var bySubject = users.findByGoogleSubject(subject);
        if (bySubject.isPresent()) return bySubject.get();
        return users.findByEmailIgnoreCase(email).filter(u -> u.getGoogleSubject() == null).orElse(null);
    }

    /** Only admin pages; never another site, a protocol-relative URL or the login page itself. */
    static String safeNext(String next) {
        if (next == null || !next.startsWith("/admin") || next.startsWith("/admin/login") || next.contains("//") || next.contains("\\")
            || next.length() > 300 || next.chars().anyMatch(c -> c < 0x21 || c == 0x7f)) return "/admin";
        return next;
    }

    private ResponseEntity<Void> toLogin(String reason) { return redirect(frontendUrl + "/admin/login?error=" + reason); }

    private static ResponseEntity<Void> redirect(String location) {
        return ResponseEntity.status(HttpStatus.FOUND).header(HttpHeaders.LOCATION, URI.create(location).toString())
            .header(HttpHeaders.CACHE_CONTROL, "no-store").build();
    }

    private static String random(int bytes) {
        byte[] b = new byte[bytes];
        RANDOM.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    private static String challenge(String verifier) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is required by every Java runtime", ex);
        }
    }

    private static String truncate(String s) { return s.length() > 80 ? s.substring(0, 80) : s; }
}
