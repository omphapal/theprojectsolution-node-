package com.projectsolution.auth;

import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class AdminUserDetailsService implements UserDetailsService {
    private final AdminUserRepository users;
    public AdminUserDetailsService(AdminUserRepository users) { this.users = users; }
    @Override public UserDetails loadUserByUsername(String username) {
        AdminUser user = users.findByUsername(username).orElseThrow(() -> new UsernameNotFoundException("Invalid credentials"));
        return User.withUsername(user.getUsername()).password(user.getPasswordHash()).roles("ADMIN").disabled(!user.isEnabled()).build();
    }
}
