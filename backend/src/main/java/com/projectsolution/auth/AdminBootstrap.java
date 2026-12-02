package com.projectsolution.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class AdminBootstrap implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);
    private final AdminUserRepository users;
    private final PasswordEncoder encoder;
    @Value("${app.admin.username:}") private String username;
    @Value("${app.admin.password:}") private String password;
    @Value("${app.admin.display-name:Project Solution Administrator}") private String displayName;
    public AdminBootstrap(AdminUserRepository users, PasswordEncoder encoder) { this.users = users; this.encoder = encoder; }
    @Override @Transactional public void run(ApplicationArguments args) {
        if (username.isBlank() && password.isBlank()) {
            log.info("No admin bootstrap credentials configured; existing admin accounts are unchanged.");
            return;
        }
        if (username.isBlank() || password.length() < 14) throw new IllegalStateException("Set ADMIN_USERNAME and an ADMIN_PASSWORD of at least 14 characters together.");
        if (users.existsByUsername(username)) {
            log.info("Configured bootstrap admin already exists; its password is not changed.");
            return;
        }
        users.save(new AdminUser(username, encoder.encode(password), displayName));
        log.info("Bootstrapped configured administrator account.");
    }
}
