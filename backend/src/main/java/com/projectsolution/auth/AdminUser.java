package com.projectsolution.auth;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "admin_users")
public class AdminUser {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    /** Sign-in name. For Google accounts this is the authorized email address. */
    @Column(nullable = false, unique = true, length = 80) private String username;
    /** BCrypt hash for password sign-in; null for Google-only accounts. */
    @Column(name = "password_hash", length = 100) private String passwordHash;
    @Column(name = "display_name", nullable = false, length = 160) private String displayName;
    @Column(nullable = false) private boolean enabled = true;
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;
    @Column(name = "last_login_at") private Instant lastLoginAt;
    /** Authorized Google email (lower case). */
    @Column(length = 254, unique = true) private String email;
    /** Google's stable account id ("sub"), linked on the first successful Google sign-in. */
    @Column(name = "google_subject", length = 255, unique = true) private String googleSubject;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 16) private AdminRole role = AdminRole.ADMIN;
    @Column(name = "added_by", length = 80) private String addedBy;
    @Column(name = "removed_at") private Instant removedAt;

    protected AdminUser() {}
    /** A password account (the original sign-in method). */
    public AdminUser(String username, String passwordHash, String displayName) {
        this.username = username; this.passwordHash = passwordHash; this.displayName = displayName; this.enabled = true;
    }
    /** A Google account authorized by email. */
    static AdminUser google(String email, String displayName, AdminRole role, boolean enabled, String addedBy) {
        AdminUser u = new AdminUser(email, null, displayName);
        u.email = email; u.role = role; u.enabled = enabled; u.addedBy = addedBy;
        return u;
    }

    public Long getId() { return id; }
    public String getUsername() { return username; }
    public String getPasswordHash() { return passwordHash; }
    public String getDisplayName() { return displayName; }
    public boolean isEnabled() { return enabled; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getLastLoginAt() { return lastLoginAt; }
    public String getEmail() { return email; }
    public String getGoogleSubject() { return googleSubject; }
    public AdminRole getRole() { return role; }
    public String getAddedBy() { return addedBy; }
    public Instant getRemovedAt() { return removedAt; }
    /** Allowed to sign in right now. */
    public boolean isActive() { return enabled && removedAt == null; }

    void setEnabled(boolean enabled) { this.enabled = enabled; }
    void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    void setRole(AdminRole role) { this.role = role; }
    void setEmail(String email) { this.email = email; }
    void linkGoogle(String subject) { this.googleSubject = subject; }
    void markSignedIn() { this.lastLoginAt = Instant.now(); }
    void remove() { this.removedAt = Instant.now(); this.enabled = false; }
    /** Re-authorizes a previously removed account (same row, history kept). */
    void restore(AdminRole role, String addedBy) { this.removedAt = null; this.enabled = true; this.role = role; this.addedBy = addedBy; }
}
