package com.projectsolution.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Accounts that come from the environment:
 * <ul>
 *   <li>ADMIN_OWNER_EMAIL: the primary owner (Google sign-in). Always kept as an active OWNER.</li>
 *   <li>ADMIN_DEVELOPER_EMAIL: an optional developer account, created once and only enabled when
 *       ADMIN_DEVELOPER_ENABLED=true. After that the owner manages it from Settings, Authorized accounts.</li>
 *   <li>ADMIN_USERNAME / ADMIN_PASSWORD: the original password administrator (created once, never overwritten).</li>
 * </ul>
 * Emails are never logged.
 */
@Component
public class AdminBootstrap implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);
    private final AdminUserRepository users;
    private final PasswordEncoder encoder;
    private final AdminAccessSettings settings;
    @Value("${app.admin.username:}") private String username;
    @Value("${app.admin.password:}") private String password;
    @Value("${app.admin.display-name:Project Solution Administrator}") private String displayName;

    public AdminBootstrap(AdminUserRepository users, PasswordEncoder encoder, AdminAccessSettings settings) {
        this.users = users; this.encoder = encoder; this.settings = settings;
    }

    @Override @Transactional public void run(ApplicationArguments args) {
        bootstrapOwner();
        bootstrapDeveloper();
        bootstrapPasswordAdmin();
    }

    private void bootstrapOwner() {
        String email = settings.ownerEmail();
        if (email.isEmpty()) { log.info("ADMIN_OWNER_EMAIL is not set; no Google owner account is configured."); return; }
        check(email, "ADMIN_OWNER_EMAIL");
        AdminUser owner = users.findByEmailIgnoreCase(email).or(() -> users.findByUsernameIgnoreCase(email)).orElse(null);
        if (owner == null) {
            users.save(AdminUser.google(email, "Owner", AdminRole.OWNER, true, "environment"));
            log.info("Created the owner account from ADMIN_OWNER_EMAIL.");
            return;
        }
        if (owner.getEmail() == null) owner.setEmail(email);
        if (owner.getRemovedAt() != null) owner.restore(AdminRole.OWNER, "environment");
        owner.setRole(AdminRole.OWNER);
        owner.setEnabled(true);
        log.info("Owner account from ADMIN_OWNER_EMAIL is active.");
    }

    private void bootstrapDeveloper() {
        String email = settings.developerEmail();
        if (email.isEmpty()) return;
        check(email, "ADMIN_DEVELOPER_EMAIL");
        if (email.equals(settings.ownerEmail())) throw new IllegalStateException("ADMIN_DEVELOPER_EMAIL must differ from ADMIN_OWNER_EMAIL.");
        if (users.findByEmailIgnoreCase(email).or(() -> users.findByUsernameIgnoreCase(email)).isPresent()) {
            log.info("Developer account from ADMIN_DEVELOPER_EMAIL already exists; the owner manages it from Authorized accounts.");
            return;
        }
        users.save(AdminUser.google(email, "Developer", AdminRole.DEVELOPER, settings.developerEnabled(), "environment"));
        log.info("Created the developer account from ADMIN_DEVELOPER_EMAIL ({}).", settings.developerEnabled() ? "enabled" : "disabled until the owner enables it");
    }

    private void bootstrapPasswordAdmin() {
        if (username.isBlank() && password.isBlank()) return;
        if (username.isBlank() || password.length() < 14) throw new IllegalStateException("Set ADMIN_USERNAME and an ADMIN_PASSWORD of at least 14 characters together.");
        if (users.existsByUsername(username)) { log.info("Configured password administrator already exists; its password is not changed."); return; }
        users.save(new AdminUser(username, encoder.encode(password), displayName));
        log.info("Bootstrapped the configured password administrator.");
    }

    private static void check(String email, String variable) {
        if (!AuthorizedAccountController.EMAIL.matcher(email).matches())
            throw new IllegalStateException(variable + " is not a valid email address of at most 80 characters.");
    }
}
