package com.projectsolution.auth;

import java.util.List;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

/**
 * What a signed-in account may do. Enforced by Spring Security on the API (see SecurityConfig):
 * <ul>
 *   <li>OWNER: everything, including authorized accounts and role assignment (also holds ROLE_ADMIN).</li>
 *   <li>ADMIN: all website management, customer requests, students and analytics; not account management.</li>
 *   <li>DEVELOPER: technical tools only (/admin/developer/**); no customer data, no account management.</li>
 * </ul>
 */
public enum AdminRole {
    OWNER, ADMIN, DEVELOPER;

    public List<GrantedAuthority> authorities() {
        return switch (this) {
            case OWNER -> List.of(new SimpleGrantedAuthority("ROLE_OWNER"), new SimpleGrantedAuthority("ROLE_ADMIN"));
            case ADMIN -> List.of(new SimpleGrantedAuthority("ROLE_ADMIN"));
            case DEVELOPER -> List.of(new SimpleGrantedAuthority("ROLE_DEVELOPER"));
        };
    }
}
