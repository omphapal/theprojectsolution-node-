# Security operations: Cloudflare, firewall, abuse protection and incident response

For the person running the server. What protects the site at each layer, how to switch on the free parts that need
an account, and what to do when something goes wrong. Deployment steps: [PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md).

## 0. Layers (outside in)

| Layer | What it does | Status |
| --- | --- | --- |
| Cloudflare (Free) | Absorbs DDoS, managed WAF rules, hides the server's IP, caches static files, 1 custom rate-limit rule | **Needs the owner's Cloudflare account and a DNS change.** Not done. |
| Origin firewall | `deploy/firewall/ufw-origin-lockdown.sh`: SSH + 80/443 only; with `--cloudflare-only`, 80/443 only from Cloudflare | Script ready (dry run by default). Not applied: needs the server. |
| nginx | TLS, one canonical host, request size/time limits, per-IP request rates (site 20/s, API 10/s, sign-in 12/min), drops unknown hosts, real visitor IP only from Cloudflare, removes forged forwarding headers, blocks `/backend/actuator/` | Tested in local staging. |
| Turnstile | Invisible human check on the public forms, verified by the API | Built; **off** until a site key and secret are set. |
| API rate limits | Per-client limits per form and sign-in (Security page → "Current limits"), adjustable with `RATE_LIMIT_OVERRIDES` | On; tested. |
| Admin access | Google allowlist (owner manages), roles, CSRF, 30 min idle + 12 h absolute session limit, disabled accounts lose access on the next request | On; tested (Google itself needs real credentials). |
| Database | Internal network only, root only inside the container, least-privilege app/migrator/backup accounts | Tested in local staging. |
| Backups | Nightly, encrypted, verified, 7/4/12 retention, restore drill | Tested locally; timer not installed (needs the server). |

## 1. Cloudflare setup (free plan; needs the owner's account)

1. Export the current DNS zone at Hostinger first (PRODUCTION_DEPLOYMENT.md §4). Email records must survive unchanged.
2. Add the site in Cloudflare (Free). Compare the imported records with the export. Proxy (orange cloud) only `@`
   and `www`; keep `MX`, mail `A/CNAME` records, `TXT` (SPF, DKIM, DMARC, verification) as they are.
3. Change the name servers at the registrar to the two Cloudflare gives you. Wait until Cloudflare shows "Active".
4. SSL/TLS → **Full (strict)** with a Cloudflare Origin CA certificate on nginx. Edge Certificates → Always Use
   HTTPS on, minimum TLS 1.2, HSTS can stay off at Cloudflare (the site sends its own).
5. Security → WAF → **Managed rules**: enable the Cloudflare Free managed ruleset.
6. Security → WAF → **Custom rules** (free plan allows 5):
   * Block or challenge admin from outside India, if the owner only works from India:
     `(http.request.uri.path wildcard "/admin*" or http.request.uri.path wildcard "/backend/admin*") and ip.geoip.country ne "IN"` → Managed Challenge.
   * Block obvious probes: `http.request.uri.path contains "/wp-" or (http.request.uri.path contains ".php" and not http.request.uri.path in {"/project.php" "/projects.php" "/services.php" "/about.php" "/contact.php" "/terms.php" "/privacy.php" "/project-topics.php" "/index.php"})` → Block.
     (The listed `.php` paths are redirects from the old site and must keep working.)
7. Security → WAF → **Rate limiting rules** (free plan: 1 rule, 10-second period):
   `http.request.uri.path wildcard "/backend/auth/*"`, 10 requests / 10 s per IP → Block for 10 s.
8. Security → Bots → **Bot Fight Mode** on. Check afterwards that WhatsApp link previews and Google still reach the site.
9. Caching → leave default (Cloudflare caches `/_next/static/*` thanks to Next.js' immutable headers). Do not enable
   "Cache Everything": pages differ per visitor after the catalogue is unlocked.
10. Only now apply the origin lockdown on the server:
    `sudo deploy/firewall/ufw-origin-lockdown.sh` (read the dry run) then `--apply --cloudflare-only`.
    Refresh `deploy/nginx/update-cloudflare-ips.sh` monthly (the shipped list matched cloudflare.com/ips on 6 Dec 2026).

Under attack: Security → Settings → **I'm Under Attack** mode, turn it off when it ends.

## 2. Turnstile (free bot check on forms)

Cloudflare dashboard → Turnstile → Add widget → domain `www.theprojectsolution.in`, mode **Managed**.

* Site key → `TURNSTILE_SITE_KEY` in `deploy/.env.production` (it is built into the website, so rebuild:
  `docker compose … up -d --build frontend`).
* Secret key → `printf '%s' '<secret>' > deploy/secrets/turnstile_secret_key`, then restart the API.

Both set: every POST to `/enquiries`, `/requests/custom`, `/leads/interest`, `/leads/catalogue`, `/leads/custom`
needs a fresh token, verified with Cloudflare. A visitor normally sees nothing; Cloudflare shows a small check
only when unsure. If Cloudflare's verification service cannot be reached the form is accepted and a warning is
logged (rate limits still apply), so an outage never silently loses enquiries. Test after enabling: send the contact
form once from a phone and once from a desktop browser.

## 3. Watching

* **Admin → Dashboard**: alerts for failed/stale/missing backups, failed off-site copy, low disk space, unusual
  numbers of refused requests (≥ 100/hour, `ALERT_REFUSED_PER_HOUR`) and refused admin sign-ins (≥ 10/hour,
  `ALERT_DENIED_SIGN_INS_PER_HOUR`). Each alert links to where it is handled.
* **Admin → Security**: refused requests by rule and by network (shortened to /24 for IPv4, /48 for IPv6), sign-in
  activity for 7 days, backup state. Counters live in memory and restart with the API.
* **Admin → Developer tools**: database, migrations, runtime, backup and disk state (no customer data).
* **Uptime monitoring (recommended, free)**: an external monitor on `https://www.theprojectsolution.in/` every
  5 minutes, alerting the owner by email (for example UptimeRobot's free plan; check its terms for commercial use).
  Not configured: needs an account.
* **Error tracking (optional)**: Sentry's free Developer plan can be added later; not installed, to avoid a new
  dependency and sending data to another company without the owner's decision. If added: no request bodies, no
  cookies, no form fields.
* Logs: `docker compose … logs --since 1h api nginx`. nginx logs omit query strings and cookies; Docker keeps
  5 × 10 MB per service.

## 4. Incident response

Keep it simple and written down. For any incident, note times and actions as you go.

| Situation | First 15 minutes | Then |
| --- | --- | --- |
| **Site down** | `docker compose … ps` (which service is unhealthy?), `logs --tail 100 <service>`, `df -h`, `free -m`. Restart the one service: `docker compose … restart api`. | If a release caused it, roll back (PRODUCTION_DEPLOYMENT.md §5). |
| **Traffic flood / DDoS** | Cloudflare: I'm Under Attack mode. Check Security → Events for the attacking paths/countries and add a custom rule. Security page shows which networks hit the limits. | If the origin IP is being hit directly, apply `--cloudflare-only` firewall; if the IP leaked before Cloudflare, ask the host for a new IP. |
| **Form spam** | Turn on Turnstile (§2). Lower limits: `RATE_LIMIT_OVERRIDES=enquiry=3/3600,custom=2/3600` and restart the API. | Delete spam entries in the admin (they stay in the audit log). |
| **Suspicious admin sign-ins** (SIGN_IN_ABUSE alert, unknown account in sign-in activity) | Owner: Settings → Authorized accounts → disable or remove the account (its open sessions end on the next request). Set `ADMIN_PASSWORD_LOGIN=false` once Google sign-in works. | Review the audit log for that account's actions; change the Google account's password and turn on 2-step verification. |
| **Lost or stolen admin laptop/phone** | Owner disables that account (or removes and re-adds it), which ends its sessions. Sign out of Google on that device from myaccount.google.com. | Check the audit log since the loss. |
| **Secret leaked** (committed, pasted, emailed) | Rotate it: DB passwords (`ALTER USER` + secret file + restart api), Google client secret (Google Cloud Console), Turnstile secret, analytics salt (new salt only breaks returning-visitor counting). | If it was in git history, rotating is the fix; rewriting history is not enough on its own. |
| **Data damaged or deleted** | Stop writes (`stop api frontend`), take a backup of the current state, then follow BACKUP_AND_RECOVERY.md §4. | Tell the owner what period was affected. |
| **Personal data exposed** | Contain first (disable the account/route, rotate secrets). Record what data, whose, when and how. | The owner decides on notifying affected people and authorities; India's Digital Personal Data Protection Act and Rules set duties for this. Get legal advice; this document is not legal advice. |

Never "test" protections by attacking the live site. Use the local staging stack (PRODUCTION_DEPLOYMENT.md §7).

## 5. Privacy notes for operators

* Visitor analytics run only after consent; visitors appear as short pseudonymous codes, never by name, contact or
  IP address. Customer identities exist only in forms people submitted (leads, enquiries, requests).
* Retention: analytics about 13 months (`ANALYTICS_RETENTION_DAYS`), inactive leads 2 years (`LEAD_RETENTION_DAYS`),
  rate-limit notes 24 hours in memory, nginx/API logs by size rotation, backups up to 12 months.
* The public Privacy and Cookie policies describe this. If any of it changes, update them in the same release.
* India's DPDP Act 2023 and the 2025 Rules phase in obligations over time. The site's design (consent for analytics,
  purpose-limited forms, retention, access requests via the contact page) is a reasonable base, **not** a
  compliance certification. Have the owner confirm the obligations that apply with a qualified advisor.
