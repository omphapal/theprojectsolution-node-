# Backup and recovery

What is backed up, how, how to prove a backup works, and how to recover. Scripts: [`deploy/backup/`](../deploy/backup).

## 1. Targets

| | Target | Why |
| --- | --- | --- |
| **RPO** (data you can lose) | ≤ 24 hours | Nightly backup. Enquiries and requests arrive a few per day; a lost day can be recovered from WhatsApp/email follow-ups. Run a manual backup before every release or risky change. |
| **RTO** (time to be back) | ≤ 4 hours on the same server; ≤ 8 hours on a new server | Rebuild = install Docker, clone, restore secrets, restore the newest bundle (§4). |

To lower the RPO later, run the timer every 6 hours (`OnCalendar=*-*-* 00/6:00:00 UTC`); the script and retention
work the same.

## 2. What runs, and when

`tps-backup.sh` (in the compose `backup` job, nightly at 02:30 IST via `deploy/systemd/tps-backup.timer`):

1. `mysqldump --single-transaction` (consistent, no locks for InnoDB) with routines, triggers and events, gzip.
   Checks the dump is complete (gzip test + "Dump completed" trailer).
2. Row count per table, saved in the bundle (used by the restore test).
3. `tar.gz` of uploads (Customize My Project attachments, admin images) and a SHA-256 of every file.
4. One bundle, encrypted with AES-256 (openssl, PBKDF2, 200 000 iterations) and a SHA-256 of the bundle.
5. Decrypts the bundle again and checks every part before calling the run a success.
6. Keeps **7 daily, 4 weekly (Sundays), 12 monthly (1st)** bundles.
7. Optional off-site copy: `BACKUP_OFFSITE_CMD` runs with the bundle path as `$1` (for example
   `rclone copy "$1" b2:tps-backups`). The bundle is already encrypted, so the storage provider cannot read it.
8. Writes `status.json`. The admin dashboard, Developer tools and Security pages read it and raise an alert when the
   last run failed, is older than 26 hours, never ran, or the off-site copy failed.

Install the timer on the server:

```bash
sudo cp /opt/theprojectsolution/deploy/systemd/tps-backup.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now tps-backup.timer
sudo systemctl start tps-backup.service && journalctl -u tps-backup.service -n 50   # first run, by hand
```

Secrets: the database password comes from `secrets/db_backup_password` (turned into a private option file at run
time, never on a command line); the passphrase from `secrets/backup_passphrase`. **Keep a copy of the passphrase
outside the server.** Losing it makes every backup useless.

Off-site (recommended, user decision): any S3-compatible bucket or a second machine. Free or very cheap options
exist (for example Backblaze B2 or Cloudflare R2 free tiers). Not configured yet: it needs an account and
credentials from the owner.

## 3. Proving a backup restores (restore drill)

```bash
cd /opt/theprojectsolution/deploy/backup
./restore-drill.sh                       # newest daily bundle; or pass a bundle path
```

It starts a **throwaway** MySQL container on its own isolated network (data in memory), restores the bundle into a
new database named `restore_test_<timestamp>`, and checks: bundle and part checksums, table list and row counts
against those recorded at backup time, Flyway history (all successful, latest version), single-column foreign keys
have no orphans, and every uploaded file's SHA-256. Then it deletes the container. The live database is never
touched. Exit code 0 only if every check passes.

Do this after installing, after every MySQL upgrade, and monthly. Record the date and result.

Verified so far (6 Dec 2026, on the development machine, not on a server): the compose backup job and
`restore-drill.sh` in the local staging stack (27 tables, Flyway V8, 19 foreign keys, all checks passed); a backup of the real local database
(27 tables, Flyway at V6) restored into a disposable MySQL 8.4 container with every check passing; a tampered
bundle was rejected by the checksum check.

## 4. Recovering

**Wrong data in one place (someone deleted a record):** restore the newest good bundle into a throwaway database
with `KEEP_RESTORE=1` (see `tps-restore-test.sh`), copy the needed rows across by hand, then drop the throwaway
database. Do not overwrite the live database for a small mistake.

**Database lost or corrupted (same server):**

```bash
cd /opt/theprojectsolution/deploy
docker compose --env-file .env.production -f docker-compose.prod.yml stop api frontend      # stop writes
docker compose … run --rm backup                       # one last backup of whatever is there, if MySQL still starts
# decrypt and unpack the chosen bundle into an empty folder (gives database.sql.gz, files.tar.gz, MANIFEST, ...):
#   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:secrets/backup_passphrase -in tps-….tar.enc | tar -x
# then load database.sql.gz as root into the existing (or freshly created) database:
#   gunzip -c database.sql.gz | docker compose … exec -T mysql sh -c 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" mysql -uroot TheProjectSolution'
# restore uploads: tar -xzf files.tar.gz into the uploads volume
docker compose … up -d
```

**Server lost:** new server (PRODUCTION_DEPLOYMENT.md §2–3) with the **saved** secrets (not new ones: the database
passwords must match the restored accounts, and the passphrase must match the bundles), copy the newest bundle
from off-site, start only `mysql`, load as above, then start everything.

After any recovery: check the release checks in DEPLOYMENT.md §6, and tell the owner which period of data, if any,
was lost.

## 5. Local development machine

The developer's local MySQL is not a production system. A one-off encrypted backup of it was made on 6 Dec 2026
(`%USERPROFILE%\Backups\the-project-solution\db\`) before any migration was applied to it; the passphrase is in
`%USERPROFILE%\.tps-backup\passphrase`.
