package com.projectsolution.auth;

import com.projectsolution.audit.AuditService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * The signed-in account's own password (only for accounts that still use password sign-in).
 * Google accounts have no password here; Google handles their sign-in.
 * Everyone else's access is managed by the owner in {@link AuthorizedAccountController}.
 */
@RestController
@RequestMapping("/admin/account")
@PreAuthorize("hasAnyRole('ADMIN', 'DEVELOPER')")
public class AdminAccountController {
    static final int MIN_PASSWORD = 14;
    private final AdminUserRepository users;
    private final PasswordEncoder encoder;
    private final AuditService audit;

    public AdminAccountController(AdminUserRepository users, PasswordEncoder encoder, AuditService audit) {
        this.users = users; this.encoder = encoder; this.audit = audit;
    }

    public record PasswordChange(@NotBlank String currentPassword, @NotBlank String newPassword) {}

    @PostMapping("/password") @Transactional
    public Map<String, String> changePassword(@Valid @RequestBody PasswordChange body, Authentication me) {
        AdminUser user = users.findByUsername(me.getName()).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (user.getPasswordHash() == null) throw bad("This account signs in with Google and has no password to change.");
        if (!encoder.matches(body.currentPassword(), user.getPasswordHash())) throw bad("The current password is not correct.");
        if (body.currentPassword().equals(body.newPassword())) throw bad("Choose a password different from the current one.");
        String password = body.newPassword();
        if (password.length() < MIN_PASSWORD) throw bad("Use a password of at least " + MIN_PASSWORD + " characters.");
        // BCrypt only uses the first 72 bytes; refuse longer passwords instead of silently ignoring the rest.
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) throw bad("Use a password of at most 72 characters.");
        if (password.toLowerCase().contains(user.getUsername().toLowerCase())) throw bad("The password must not contain the username.");
        user.setPasswordHash(encoder.encode(password));
        audit.record("PASSWORD_CHANGE", "ADMIN_USER", user.getUsername());
        return Map.of("status", "ok");
    }

    private static ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
}
