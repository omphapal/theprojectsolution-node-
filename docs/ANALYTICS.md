# Visitor analytics

These analytics are first-party and need consent. Nothing is sent to third parties, and nothing is recorded unless the visitor clicks **Accept analytics**.

## Flow

```
browser (src/lib/analytics.ts)
  └─ navigator.sendBeacon → POST /backend/analytics/events   (Next proxy → Spring /api/analytics/events)
        └─ AnalyticsController → Classifier → AnalyticsStore (JdbcTemplate, prepared statements)
              └─ visitors · visitor_sessions · page_views · visitor_events   (Flyway V2)
admin: GET /api/admin/analytics/summary?days=7|30|90|365 · GET /api/admin/analytics/live   (ADMIN role)
```

## Consent and identifiers

The consent choice is stored in `localStorage["tps-consent"]` as either `all` or `essential`. If there is no choice, nothing is sent. Visitors can reopen the dialog at any time with **Cookie settings** in the footer or on `/cookie-policy`.

When consent is `all`, the browser keeps three random identifiers:

| Key | Storage | Lifetime | Purpose |
|---|---|---|---|
| `tps-vid` | localStorage | until cleared | Random visitor ID, used to count returning visitors |
| `tps-session` | localStorage | 30 min idle | Random session ID |
| `tps-utm` | sessionStorage | tab session | Campaign parameters from the landing URL |

Choosing **Essential only** deletes all three immediately.

The server never stores these raw IDs. It stores HMAC-SHA256 digests keyed with `ANALYTICS_SALT`.

## What is and isn't stored

| Stored | Not stored |
|---|---|
| Path, with the query string and fragment stripped | IP addresses (not stored anywhere) |
| Referrer **host** only, with the site's own host dropped | Full referrer URL |
| Traffic source category and UTM source, medium and campaign | Raw user agent |
| Device type, browser family and OS family | Fingerprints of any kind |
| Country, only if the CDN sends a header (`CF-IPCountry`, `CloudFront-Viewer-Country`, `X-Vercel-IP-Country`, `X-Country-Code`) | Precise location |
| Engaged seconds while the tab is visible | Form contents, names, phone numbers and emails |
| Allow-listed event names, plus a short label such as the WhatsApp context or a search query | Admin pages (`/admin/*` is ignored on both the client and the server) |

Allow-listed events, with conversions marked ★:

| Group | Events |
|---|---|
| Conversions | `whatsapp_click`★, `call_click`★, `email_click`★, `enquiry_submit`★, `custom_request_submit`★ |
| Interactions | `finder_complete`, `project_save`, `project_compare`, `search`, `outbound_click` |

## Spam and bot protection

The backend applies these checks:

- **Validation.** IDs must match `[A-Za-z0-9-]{16,64}`, event names must be on the allow-list, and paths are sanitised.
- **Bot filter.** A user-agent regex catches crawlers, headless browsers, HTTP libraries and Lighthouse; an empty or very short user agent also counts as a bot. Bots receive `202` but nothing is written.
- **Dedupe.** The same page view or event repeated within 4 s is dropped.
- **Rate limit.** At most 300 analytics requests per 5 minutes from each client address (`RateLimitFilter`), after which the server returns 429.
- **CSRF.** The endpoint is exempt so that `sendBeacon` works. It is write-only and accepts no credentials.

On the client, tracking is off when `navigator.webdriver` is set. This means automated browsers don't pollute the data.

## Retention

`AnalyticsRetention` runs every day at 03:30 UTC. It deletes analytics rows older than `ANALYTICS_RETENTION_DAYS` (default 395, about 13 months), in batches of 5,000. Set the value to `0` to turn purging off.

The legacy `analytics_events` table is **not** touched.

## Dashboard (`/admin/analytics`, `/admin/visitors`)

`/admin/analytics` shows the following for a range of 7, 30, 90 or 365 days:

- **Totals:** visitors (new and returning), sessions, page views, average session length, pages per session, bounce rate, conversions and conversion rate.
- **Periods:** today, last 7 days and last 30 days.
- **Trend chart:** daily buckets, switching to monthly beyond 120 days. Days are bucketed in IST (`ANALYTICS_TZ_OFFSET`).
- **Ranked lists:** pages, projects, landing pages, sources, referrers, campaigns, devices, browsers, OS, countries, conversions and interactions.

`/admin/visitors` lists sessions active in the last 5 minutes and refreshes every 15 seconds.

Both pages need an ADMIN session.

## Configuration

| Env var | Default | Notes |
|---|---|---|
| `ANALYTICS_SALT` | *(empty)* | **Set in production.** It must be a random string of at least 32 characters. If it is missing, a random per-process salt is used: visitors then can't be linked across restarts, and a warning is logged. |
| `ANALYTICS_RETENTION_DAYS` | `395` | `0` turns purging off. |
| `ANALYTICS_TZ_OFFSET` | `+05:30` | Offset used for daily buckets. |
| `TRUSTED_PROXIES` | `127.0.0.1,::1,0:0:0:0:0:0:0:1` | Peers whose `X-Forwarded-For` header is trusted, for rate limiting. Add your load balancer or Next server address. |

## Tests

Two backend test classes cover this:

- `ClassifierTest` (unit tests): bot detection, user-agent reduction, source classification and path sanitising.
- `AnalyticsIntegrationTest` (real MySQL): the full page-view → dedupe → engagement → conversion flow; that raw IDs are never stored; returning visitors; rejection of invalid input; bots and admin pages ignored; summary aggregates; admin-only access; and login rate limiting.
