package com.projectsolution.auth;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "admin_users")
public class AdminUser {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, unique = true, length = 80) private String username;
    @Column(name = "password_hash", nullable = false, length = 100) private String passwordHash;
    @Column(name = "display_name", nullable = false, length = 160) private String displayName;
    @Column(nullable = false) private boolean enabled = true;
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;

    protected AdminUser() {}
    public AdminUser(String username, String passwordHash, String displayName) {
        this.username = username; this.passwordHash = passwordHash; this.displayName = displayName; this.enabled = true;
    }
    public Long getId() { return id; }
    public String getUsername() { return username; }
    public String getPasswordHash() { return passwordHash; }
    public String getDisplayName() { return displayName; }
    public boolean isEnabled() { return enabled; }
}
