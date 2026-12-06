package com.projectsolution.config;

import com.projectsolution.auth.ActiveAdminFilter;
import com.projectsolution.auth.AdminUserDetailsService;
import com.projectsolution.auth.AdminUserRepository;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, AdminUserDetailsService users, AdminUserRepository accounts, @Value("${SESSION_COOKIE_SECURE:false}") boolean secureCookies,
                                            @Value("${app.admin.session-max-age:12h}") java.time.Duration maxSession) throws Exception {
        CookieCsrfTokenRepository csrf = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrf.setCookiePath("/");
        csrf.setCookieCustomizer(cookie -> cookie.path("/").sameSite("Lax").secure(secureCookies));
        http
            // The anonymous analytics beacon (navigator.sendBeacon cannot set headers) changes no authenticated state.
            .csrf(c -> c.csrfTokenRepository(csrf).csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()).ignoringRequestMatchers("/analytics/events"))
            .cors(AbstractHttpConfigurer::disable)
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED))
            .securityContext(c -> c.securityContextRepository(securityContextRepository()))
            .userDetailsService(users)
            // Ends sessions of administrators who were disabled or removed after signing in.
            .addFilterBefore(new ActiveAdminFilter(accounts, securityContextRepository(), maxSession), AuthorizationFilter.class)
            .authorizeHttpRequests(a -> a
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers("/auth/login", "/auth/csrf", "/auth/options", "/auth/google/start", "/auth/google/callback", "/enquiries", "/requests/custom", "/analytics/events", "/leads/interest", "/leads/catalogue", "/leads/custom", "/leads/me", "/leads/forget", "/leads/activity", "/github/inspect").permitAll()
                .requestMatchers(HttpMethod.GET, "/media/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/catalogue/recommend").permitAll()
                // Full details are gated inside LeadService (lead session + recorded interest), not by role.
                .requestMatchers(HttpMethod.GET, "/catalogue/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/projects", "/projects/**", "/domains", "/branches", "/degrees", "/project-types", "/technologies", "/faqs", "/testimonials", "/articles", "/content/**", "/actuator/health", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                // Owner: authorized accounts. Developer: technical tools only. Admin (and owner): everything else.
                .requestMatchers("/admin/accounts", "/admin/accounts/**").hasRole("OWNER")
                .requestMatchers("/admin/developer/**", "/admin/account/password").hasAnyRole("ADMIN", "DEVELOPER")
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .formLogin(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)
            .logout(AbstractHttpConfigurer::disable)
            .exceptionHandling(e -> e
                // Write the JSON error directly: sendError() would re-dispatch to /error and mask 403 as 401.
                .authenticationEntryPoint((request, response, ex) -> json(response, 401, "Unauthorized", "Sign in to continue."))
                .accessDeniedHandler((request, response, ex) -> json(response, 403, "Forbidden",
                    ex instanceof org.springframework.security.web.csrf.CsrfException
                        ? "The request was refused. Reload the page and try again."
                        : "Your account does not have permission for this.")));
        return http.build();
    }

    private static void json(HttpServletResponse response, int status, String error, String message) throws java.io.IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getOutputStream().write(("{\"status\":" + status + ",\"error\":\"" + error + "\",\"message\":\"" + message + "\"}").getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }
    @Bean SecurityContextRepository securityContextRepository() { return new HttpSessionSecurityContextRepository(); }
    @Bean AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception { return configuration.getAuthenticationManager(); }
}
