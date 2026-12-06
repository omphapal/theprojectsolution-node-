package com.projectsolution.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

/** Password sign-in (kept for existing accounts). Google-only accounts have no password and cannot use it. */
@Service
public class AdminUserDetailsService implements UserDetailsService {
    private final AdminUserRepository users;
    private final boolean passwordLogin;
    public AdminUserDetailsService(AdminUserRepository users, @Value("${app.admin.password-login:true}") boolean passwordLogin) {
        this.users = users; this.passwordLogin = passwordLogin;
    }
    @Override public UserDetails loadUserByUsername(String username) {
        AdminUser user = users.findByUsername(username)
            .filter(u -> passwordLogin && u.getPasswordHash() != null && u.getRemovedAt() == null)
            .orElseThrow(() -> new UsernameNotFoundException("Invalid credentials"));
        return User.withUsername(user.getUsername()).password(user.getPasswordHash()).authorities(user.getRole().authorities()).disabled(!user.isEnabled()).build();
    }
}
