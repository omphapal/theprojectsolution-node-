# Production deployment (one VPS, Docker Compose)

Step-by-step for putting the site on a Linux server with the files in [`deploy/`](../deploy). The general
reference (environment variables, release checks, rollback) is [DEPLOYMENT.md](DEPLOYMENT.md); backups are in
[BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md); Cloudflare, firewall and incidents are in
[SECURITY_OPERATIONS.md](SECURITY_OPERATIONS.md).

> Status: this stack was built and tested locally as a **staging** copy (self-signed certificate, throwaway
> secrets). It has **not** been deployed to a live server. Nothing in DNS has been changed.

## 1. What you get

```
visitor ─HTTPS─▶ Cloudflare (optional) ─▶ nginx :80/:443 ─▶ frontend (Next.js :3000) ─/backend/*─▶ api (:8080) ─▶ mysql
                                           web network 172.30.10.0/24                  db network 172.30.20.0/24 (internal)
```

| Service | Image | Notes |
| --- | --- | --- |
| `nginx` | nginx 1.28 | Only service with published ports. TLS, HTTP→HTTPS, one canonical host, request size and time limits, per-IP rate limits, real visitor IP from Cloudflare only. |
| `frontend` | built from `Dockerfile` | Next.js standalone server, non-root (uid 10002). |
| `api` | built from `backend/Dockerfile` | Spring Boot, `prod` profile, non-root (uid 10001). Uploads in the `uploads` volume. |
| `mysql` | mysql 8.4 | No published port; on the internal `db` network only. Data in the `mysql_data` volume. |
| `backup` | mysql 8.4 (one-shot) | `--profile ops`; run nightly by the systemd timer. |
| `certbot` | certbot (one-shot) | `--profile letsencrypt`; only if you use Let's Encrypt instead of a Cloudflare origin certificate. |

Secrets are files in `deploy/secrets/` (git-ignored), mounted at `/run/secrets`. The API reads them through
Spring's `configtree` import, so they are not environment variables and do not show in `docker inspect`.
Database accounts are least-privilege (created on first start by `deploy/mysql/init/`):

| Account | Can | Used by |
| --- | --- | --- |
| `tps_app` | SELECT, INSERT, UPDATE, DELETE | the running API |
| `tps_migrator` | schema changes on this database | Flyway, at API start-up |
| `tps_backup` | read-only (+ SHOW VIEW, TRIGGER, EVENT, LOCK TABLES, SHOW_ROUTINE) | backups |
| `root` | everything | nobody at run time; password only in `secrets/mysql_root_password` |

## 2. Server

Any VPS with 2 vCPU, 4 GB RAM and 40 GB disk or more (for example Hostinger KVM 2; about ₹779/month on the
introductory offer, renewing higher, prices checked 6 Dec 2026). Ubuntu 24.04 LTS.

```bash
# as root, once
apt update && apt -y upgrade && apt -y install ca-certificates curl ufw unattended-upgrades
curl -fsSL https://get.docker.com | sh          # Docker Engine + Compose plugin
adduser deploy && usermod -aG docker deploy      # log in as deploy from now on; SSH keys only
```

Before go-live, disable SSH password logins (`PasswordAuthentication no`) once your key works.

## 3. First start

```bash
sudo mkdir -p /opt/theprojectsolution /var/backups/tps && sudo chown deploy: /opt/theprojectsolution /var/backups/tps
git clone <your private repository> /opt/theprojectsolution
cd /opt/theprojectsolution/deploy
cp .env.production.example .env.production && nano .env.production   # SITE_URL, host names, owner email, ...
./secrets/create-secrets.sh                                           # random DB passwords, backup passphrase, salt
printf '%s' 'GOCSPX-…' > secrets/google_client_secret                 # when Google sign-in is set up
```

Copy `secrets/backup_passphrase` into a password manager now. Without it no backup can be restored.

TLS certificate, pick one:

* **Cloudflare Origin CA** (when the site is proxied by Cloudflare; free, 15 years): Cloudflare dashboard →
  SSL/TLS → Origin Server → Create certificate. Save as `deploy/certs/fullchain.pem` and `deploy/certs/privkey.pem`
  (`chmod 600 privkey.pem`). Set SSL/TLS mode to **Full (strict)**.
* **Let's Encrypt**: start once with a temporary self-signed pair in `deploy/certs/` so nginx can boot, then
  `docker compose --env-file .env.production -f docker-compose.prod.yml --profile letsencrypt run --rm certbot certonly --webroot -w /var/www/acme -d www.theprojectsolution.in -d theprojectsolution.in`,
  set `TLS_CERT_DIR=/etc/letsencrypt/live/www.theprojectsolution.in` and restart nginx. Renew with the same
  service (`renew`) from a monthly cron, then `docker compose … exec nginx nginx -s reload`.

Start:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
docker compose --env-file .env.production -f docker-compose.prod.yml ps        # all healthy?
```

On the first start MySQL creates the database and the three accounts, then the API runs the Flyway migrations
(V1–V8) as `tps_migrator`. Import the catalogue and create the owner as described in DEPLOYMENT.md §3–4.

Backups: install the timer (BACKUP_AND_RECOVERY.md §2), run one backup by hand and a restore drill before
announcing the site.

## 4. DNS (needs the owner's approval; not done)

The domain currently uses Hostinger's parking name servers. Before changing anything, **export the full zone**
(every A, AAAA, CNAME, MX, TXT, SPF, DKIM, DMARC and SRV record) and keep the export. Email must keep working, so
every MX/TXT/DKIM record is copied unchanged.

* Without Cloudflare: point `A` records for `theprojectsolution.in` and `www` to the server's IP.
* With Cloudflare (recommended, Free plan): add the site in Cloudflare, check that the imported records match your
  export (especially email records), set `www` and the apex to **Proxied**, keep mail-related records **DNS only**,
  then change the name servers at the registrar. Then follow SECURITY_OPERATIONS.md §1.

## 5. Updating and rolling back

```bash
cd /opt/theprojectsolution && git pull
cd deploy && docker compose --env-file .env.production -f docker-compose.prod.yml run --rm backup   # backup first
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Rollback: `git checkout <previous tag>` and the same `up -d --build`. Migrations only add, so the previous API runs
on the newer schema. Restore a backup only if data was damaged (BACKUP_AND_RECOVERY.md §4). Tag every release
(`git tag release-YYYYMMDD`) so there is always a known-good version to return to.

## 6. Checks after each deployment

```bash
curl -sI https://www.theprojectsolution.in/ | grep -iE 'HTTP/|strict-transport|content-security'
curl -s  https://www.theprojectsolution.in/backend/actuator/health                 # 404 (blocked by nginx), by design
docker compose … exec api bash -c 'exec 3<>/dev/tcp/127.0.0.1/8080; printf "GET /api/actuator/health HTTP/1.0\r\n\r\n" >&3; cat <&3'   # UP
curl -s -o /dev/null -w '%{http_code}\n' https://www.theprojectsolution.in/backend/admin/accounts         # 401
curl -sI http://theprojectsolution.in/ | grep -i location                                             # https://www.…
```

Then sign in to `/admin`, open **Developer tools** (database UP, migrations applied, backup state) and **Security**.

## 7. Local staging (how this package was tested)

`deploy/` can run on a workstation with Docker Desktop under a separate project name, with throwaway secrets, a
self-signed certificate and high ports, so it cannot collide with a local MySQL or API:

```bash
docker compose -p tps-staging --env-file staging.env -f docker-compose.prod.yml -f staging.override.yml up -d --build
```

where `staging.override.yml` replaces the nginx ports with `127.0.0.1:18080:80` / `127.0.0.1:18443:443` and points
each secret at a throwaway file. Remove it afterwards with `docker compose -p tps-staging … down -v`.

## 8. Live hosting audit (7 Dec 2026)

The only access provided for the current host is an existing WinSCP session using FTP with Explicit TLS. Its visible
remote root contains the existing PHP site (`index.php`, `projects.php`, `config.php`, and PHP site folders). The
session's `/` path does not establish whether this is the public document root. No live files were modified or
deleted, and no new application files were uploaded.

The host's Node.js, Java, MySQL, persistent-process, SSH/SFTP, reverse-proxy, TLS and DNS capabilities are **not
verified**. The FTP account password was disclosed in chat and must be rotated before the next FTP connection; do
not send the replacement password in chat. The active database type is also unverified. The remote listing includes
`config.php`; `tps_local.db` was visible in the local project pane, not on the remote host. A complete live backup
was not transferred or verified, and no live files were changed.

The complete assessment and local check results are in [DEPLOYMENT_REPORT.md](DEPLOYMENT_REPORT.md). Until a
compatible runtime is confirmed, a complete website/database backup is verified, and the stack passes staging,
keep the existing PHP site in place. Use [BACKUP_RESTORE.md](BACKUP_RESTORE.md) before a future cutover.
