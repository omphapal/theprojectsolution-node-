# Security design

- Admin authentication uses Spring Security database-backed accounts and BCrypt strength 12. Bootstrap credentials come only from environment variables; no source-level or Compose default password exists.
- Authenticated state is a server-side Spring Security session, stored in HttpOnly cookie `JSESSIONID`; there is no browser localStorage token. Session fixation protection is explicit at login. Cookie path `/` supports the same-origin Next rewrite; set `SESSION_COOKIE_SECURE=true` on HTTPS production.
- CSRF uses a readable `XSRF-TOKEN` cookie and required `X-XSRF-TOKEN` request header. The frontend retrieves it before session check and echoes it on unsafe requests. `SameSite=Lax` is configured for the session; avoid cross-site frontend/API hosting unless the deployment and CSRF model are deliberately changed.
- All `/admin/**` routes require `ROLE_ADMIN`, regardless of frontend route guards. Password hashes and internal notes are not included in public response DTOs.
- Public custom-request uploads are limited to five, 10 MB each, allowlisted MIME types, checked against file signatures, stored with UUID filenames under a normalized private storage root, and never served by a public static route. Reverse proxies should apply a request-body limit near the configured 52 MB aggregate cap.
- Actuator exposes health/info/metrics only and health detail is hidden. Database explorer is read-only with fixed table/column/search allowlists, bounded page/export sizes, masked email/mobile/name fields, omitted password hashes/notes/payload/session hashes, and no arbitrary SQL endpoint.
- Validation and DB constraints protect slugs, sizes, contact data and workflow states. Errors do not return SQL or stack traces. Analytics is exposed only for the existing consent-gated page-view event and stores only a SHA-256 session hash, not raw client IP.

## Remaining security work

The first backend delivery still needs request-rate limiting/lockout, per-role permissions beyond `ROLE_ADMIN`, admin audit writes on all mutations, authenticated private-file retrieval, production Swagger restriction, and a security-focused test pass. No OTP implementation exists; the current optional UI field is ignored and should remain unused until an MFA contract is implemented.
