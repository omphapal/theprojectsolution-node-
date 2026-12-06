package com.projectsolution.auth;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

/**
 * Google's side of administrator sign-in (OAuth 2.0 authorization code flow with PKCE, OpenID Connect).
 * The browser never sees the client secret or the tokens: the API exchanges the code with Google itself and
 * accepts the identity only after checking the ID token's signature (Google's published keys), issuer, audience,
 * authorized party, expiry and nonce. The email address is used only if Google marks it verified.
 */
@Component
public class GoogleIdentityVerifier {
    public record GoogleIdentity(String subject, String email, boolean emailVerified, String name) {}
    public static class GoogleSignInException extends RuntimeException { GoogleSignInException(String m) { super(m); } }

    private final String clientId;
    private final String clientSecret;
    private final String authorizationUri;
    private final String tokenUri;
    private final String redirectUri;
    private final RestClient http;
    private final JwtDecoder decoder;

    public GoogleIdentityVerifier(
        @Value("${app.google.client-id:}") String clientId,
        @Value("${app.google.client-secret:}") String clientSecret,
        @Value("${app.google.authorization-uri:https://accounts.google.com/o/oauth2/v2/auth}") String authorizationUri,
        @Value("${app.google.token-uri:https://oauth2.googleapis.com/token}") String tokenUri,
        @Value("${app.google.jwk-set-uri:https://www.googleapis.com/oauth2/v3/certs}") String jwkSetUri,
        @Value("${app.google.issuers:https://accounts.google.com,accounts.google.com}") List<String> issuers,
        @Value("${app.google.redirect-uri:}") String redirectUri,
        @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl) {
        this.clientId = clientId.trim(); this.clientSecret = clientSecret.trim();
        this.authorizationUri = authorizationUri; this.tokenUri = tokenUri;
        // Default: the public site's /backend proxy, i.e. the URL the browser actually returns to.
        this.redirectUri = redirectUri.isBlank() ? frontendUrl.replaceAll("/+$", "") + "/backend/auth/google/callback" : redirectUri.trim();
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(10)); factory.setReadTimeout(Duration.ofSeconds(15));
        this.http = RestClient.builder().requestFactory(factory).build();
        NimbusJwtDecoder nimbus = NimbusJwtDecoder.withJwkSetUri(jwkSetUri).build(); // RS256, keys cached and refreshed
        nimbus.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
            new JwtTimestampValidator(Duration.ofSeconds(60)),
            claim("iss", "issuer", jwt -> jwt.getIssuer() != null && issuers.contains(jwt.getClaimAsString("iss"))),
            claim("aud", "audience", jwt -> jwt.getAudience() != null && jwt.getAudience().contains(this.clientId)),
            claim("azp", "authorized party", jwt -> jwt.getClaimAsString("azp") == null || this.clientId.equals(jwt.getClaimAsString("azp"))),
            claim("sub", "subject", jwt -> jwt.getSubject() != null && !jwt.getSubject().isBlank())));
        this.decoder = nimbus;
    }

    /** True when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set. */
    public boolean configured() { return !clientId.isEmpty() && !clientSecret.isEmpty(); }
    public String redirectUri() { return redirectUri; }

    public String authorizationUrl(String state, String nonce, String codeChallenge) {
        return org.springframework.web.util.UriComponentsBuilder.fromUriString(authorizationUri)
            .queryParam("client_id", clientId).queryParam("redirect_uri", redirectUri).queryParam("response_type", "code")
            .queryParam("scope", "openid email profile").queryParam("state", state).queryParam("nonce", nonce)
            .queryParam("code_challenge", codeChallenge).queryParam("code_challenge_method", "S256")
            .queryParam("prompt", "select_account").encode().build().toUriString();
    }

    /** Exchanges the one-time code for tokens and returns the verified identity, or throws. */
    public GoogleIdentity exchange(String code, String codeVerifier, String expectedNonce) {
        var form = new LinkedMultiValueMap<String, String>();
        form.add("grant_type", "authorization_code"); form.add("code", code); form.add("redirect_uri", redirectUri);
        form.add("client_id", clientId); form.add("client_secret", clientSecret); form.add("code_verifier", codeVerifier);
        Map<?, ?> tokens;
        try {
            tokens = http.post().uri(tokenUri).contentType(MediaType.APPLICATION_FORM_URLENCODED).accept(MediaType.APPLICATION_JSON).body(form).retrieve().body(Map.class);
        } catch (RuntimeException ex) {
            throw new GoogleSignInException("token exchange failed: " + ex.getClass().getSimpleName());
        }
        Object idToken = tokens == null ? null : tokens.get("id_token");
        if (!(idToken instanceof String token) || token.isBlank()) throw new GoogleSignInException("no ID token in the token response");
        Jwt jwt;
        try { jwt = decoder.decode(token); }
        catch (RuntimeException ex) { throw new GoogleSignInException("ID token rejected: " + ex.getMessage()); }
        if (expectedNonce == null || !expectedNonce.equals(jwt.getClaimAsString("nonce"))) throw new GoogleSignInException("ID token nonce does not match");
        Object verified = jwt.getClaims().get("email_verified");
        return new GoogleIdentity(jwt.getSubject(), jwt.getClaimAsString("email"),
            Boolean.TRUE.equals(verified) || "true".equals(String.valueOf(verified)), jwt.getClaimAsString("name"));
    }

    private static OAuth2TokenValidator<Jwt> claim(String code, String what, java.util.function.Predicate<Jwt> ok) {
        return jwt -> ok.test(jwt) ? OAuth2TokenValidatorResult.success()
            : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "The ID token " + what + " (" + code + ") is not valid.", null));
    }
}
