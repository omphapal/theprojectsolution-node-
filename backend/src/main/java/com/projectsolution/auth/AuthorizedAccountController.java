package com.projectsolution.auth;

import com.projectsolution.audit.AuditService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Settings, Authorized accounts (owner only). The allowlist of Google accounts that may open the admin panel.
 * Rules enforced here, whatever the browser sends:
 * <ul>
 *   <li>Only ADMIN or DEVELOPER can be assigned. OWNER comes from ADMIN_OWNER_EMAIL only (no self-escalation).</li>
 *   <li>The primary owner cannot be changed, disabled or removed, and nobody can change their own account.</li>
 *   <li>At least one active owner always remains.</li>
 *   <li>Removing is a soft delete (removed_at): access ends immediately, history and audit entries stay.</li>
 * </ul>
 * Every change is written to the audit log.
 */
@RestController
@RequestMapping("/admin/accounts")
@PreAuthorize("hasRole('OWNER')")
public class AuthorizedAccountController {
    /** A plain email address that fits the 80-character username column. */
    static final Pattern EMAIL = Pattern.compile("^(?=.{6,80}$)[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}$");

    private final AdminUserRepository users;
    private final AdminAccessSettings settings;
    private final AuditService audit;

    public AuthorizedAccountController(AdminUserRepository users, AdminAccessSettings settings, AuditService audit) {
        this.users = users; this.settings = settings; this.audit = audit;
    }

    public record Account(long id, String email, String username, String displayName, AdminRole role, boolean enabled,
                          Instant createdAt, Instant lastLoginAt, String addedBy, boolean primaryOwner, boolean you,
                          boolean googleLinked, boolean passwordSignIn) {}
    public record AddAccount(@NotBlank @Size(max = 80) String email, @NotBlank String role, @Size(max = 160) String displayName) {}
    public record ChangeAccount(String role, Boolean enabled) {}

    @GetMapping @Transactional(readOnly = true)
    public Map<String, Object> list(Authentication me) {
        List<Account> items = users.findByRemovedAtIsNullOrderByRoleAscUsernameAsc().stream().map(u -> view(u, me)).toList();
        return Map.of("items", items, "ownerConfigured", !settings.ownerEmail().isEmpty(), "assignableRoles", List.of("ADMIN", "DEVELOPER"));
    }

    /** Authorizes a Google account by email. A previously removed account is restored (same row). */
    @PostMapping @ResponseStatus(HttpStatus.CREATED) @Transactional
    public Account add(@Valid @RequestBody AddAccount body, Authentication me) {
        String email = AdminAccessSettings.normalise(body.email());
        if (!EMAIL.matcher(email).matches()) throw bad("Enter a valid email address (at most 80 characters).");
        AdminRole role = assignable(body.role());
        String name = body.displayName() == null || body.displayName().isBlank() ? email.substring(0, email.indexOf('@')) : body.displayName().trim();
        AdminUser existing = users.findByEmailIgnoreCase(email).or(() -> users.findByUsernameIgnoreCase(email)).orElse(null);
        if (existing != null && existing.getRemovedAt() == null)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That account is already authorized. Change its role or status in the list instead.");
        if (existing != null) {
            if (existing.getEmail() == null) existing.setEmail(email);
            existing.restore(role, me.getName());
            audit.record("ACCOUNT_RESTORE_" + role, "ADMIN_USER", existing.getUsername());
            return view(existing, me);
        }
        AdminUser saved = users.save(AdminUser.google(email, name, role, true, me.getName()));
        audit.record("ACCOUNT_ADD_" + role, "ADMIN_USER", saved.getUsername());
        return view(saved, me);
    }

    /** Changes the role and/or turns access off or on. Takes effect on the account's next request. */
    @PatchMapping("/{id}") @Transactional
    public Account change(@PathVariable long id, @RequestBody ChangeAccount body, Authentication me) {
        AdminUser user = editable(id, me);
        if (body.role() == null && body.enabled() == null) throw bad("Nothing to change.");
        if (body.role() != null) {
            AdminRole role = assignable(body.role());
            if (role != user.getRole()) {
                keepAnOwner(user);
                AdminRole before = user.getRole();
                user.setRole(role);
                audit.record("ACCOUNT_ROLE_" + before + "_TO_" + role, "ADMIN_USER", user.getUsername());
            }
        }
        if (body.enabled() != null && body.enabled() != user.isEnabled()) {
            if (!body.enabled()) keepAnOwner(user);
            user.setEnabled(body.enabled());
            audit.record(body.enabled() ? "ACCOUNT_ENABLE" : "ACCOUNT_DISABLE", "ADMIN_USER", user.getUsername());
        }
        return view(user, me);
    }

    /** Revokes access immediately. The row is kept (soft delete) so the audit history stays meaningful. */
    @DeleteMapping("/{id}") @Transactional
    public Map<String, String> remove(@PathVariable long id, Authentication me) {
        AdminUser user = editable(id, me);
        keepAnOwner(user);
        user.remove();
        audit.record("ACCOUNT_REMOVE", "ADMIN_USER", user.getUsername());
        return Map.of("status", "removed");
    }

    private AdminUser editable(long id, Authentication me) {
        AdminUser user = users.findById(id).filter(u -> u.getRemovedAt() == null)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "That account is not in the authorized list."));
        if (settings.isPrimaryOwner(user)) throw forbidden("The primary owner (ADMIN_OWNER_EMAIL) cannot be changed, disabled or removed here.");
        if (user.getUsername().equals(me.getName())) throw forbidden("You cannot change your own account.");
        return user;
    }

    /** Refuses a change that would leave no active owner. */
    private void keepAnOwner(AdminUser user) {
        if (user.getRole() == AdminRole.OWNER && user.isActive() && users.countByRoleAndEnabledTrueAndRemovedAtIsNull(AdminRole.OWNER) <= 1)
            throw forbidden("At least one active owner must remain.");
    }

    private static AdminRole assignable(String raw) {
        if ("ADMIN".equals(raw)) return AdminRole.ADMIN;
        if ("DEVELOPER".equals(raw)) return AdminRole.DEVELOPER;
        throw bad("Choose ADMIN or DEVELOPER. The owner role is set only by ADMIN_OWNER_EMAIL on the server.");
    }

    private Account view(AdminUser u, Authentication me) {
        return new Account(u.getId(), u.getEmail(), u.getUsername(), u.getDisplayName(), u.getRole(), u.isEnabled(), u.getCreatedAt(),
            u.getLastLoginAt(), u.getAddedBy(), settings.isPrimaryOwner(u), me != null && u.getUsername().equals(me.getName()),
            u.getGoogleSubject() != null, u.getPasswordHash() != null);
    }

    private static ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    private static ResponseStatusException forbidden(String message) { return new ResponseStatusException(HttpStatus.FORBIDDEN, message); }
}
