package com.projectsolution.auth;

import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Who may administer the site, from the environment. Nothing here is guessed: unset values stay empty. */
@Component
public class AdminAccessSettings {
    private final String ownerEmail;
    private final String developerEmail;
    private final boolean developerEnabled;
    private final boolean passwordLogin;

    public AdminAccessSettings(
        @Value("${app.admin.owner-email:}") String ownerEmail,
        @Value("${app.admin.developer-email:}") String developerEmail,
        @Value("${app.admin.developer-enabled:false}") boolean developerEnabled,
        @Value("${app.admin.password-login:true}") boolean passwordLogin) {
        this.ownerEmail = normalise(ownerEmail);
        this.developerEmail = normalise(developerEmail);
        this.developerEnabled = developerEnabled;
        this.passwordLogin = passwordLogin;
    }

    public static String normalise(String email) { return email == null ? "" : email.trim().toLowerCase(Locale.ROOT); }

    /** ADMIN_OWNER_EMAIL, lower case, or "" when not set. */
    public String ownerEmail() { return ownerEmail; }
    public String developerEmail() { return developerEmail; }
    public boolean developerEnabled() { return developerEnabled; }
    public boolean passwordLogin() { return passwordLogin; }

    /** The owner named in the environment: cannot be removed, disabled or given another role from the panel. */
    public boolean isPrimaryOwner(AdminUser user) {
        return !ownerEmail.isEmpty() && user.getRole() == AdminRole.OWNER && ownerEmail.equalsIgnoreCase(user.getEmail());
    }
}
