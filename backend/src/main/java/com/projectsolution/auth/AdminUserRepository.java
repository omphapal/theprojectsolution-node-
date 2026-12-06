package com.projectsolution.auth;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdminUserRepository extends JpaRepository<AdminUser, Long> {
    Optional<AdminUser> findByUsername(String username);
    Optional<AdminUser> findByUsernameIgnoreCase(String username);
    Optional<AdminUser> findByEmailIgnoreCase(String email);
    Optional<AdminUser> findByGoogleSubject(String googleSubject);
    boolean existsByUsername(String username);
    long countByRoleAndEnabledTrueAndRemovedAtIsNull(AdminRole role);
    List<AdminUser> findByRemovedAtIsNullOrderByRoleAscUsernameAsc();
}
