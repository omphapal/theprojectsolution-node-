#!/usr/bin/env bash
# Creates the secret files docker-compose.prod.yml mounts. Run once on the server, in deploy/:
#   ./secrets/create-secrets.sh
# Random values come from openssl; existing files are never overwritten. Optional secrets are created empty, fill in
# the ones you use (no trailing newline), e.g.:  printf '%s' 'GOCSPX-...' > secrets/google_client_secret
# Keep a copy of backup_passphrase OFF the server (password manager): without it no backup can be restored.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
rand() { openssl rand -base64 36 | tr -d '\n/+=' | cut -c1-40; }
for name in mysql_root_password db_app_password db_migrator_password db_backup_password backup_passphrase analytics_salt cron_secret; do
  if [ -s "$name" ]; then echo "kept     $name"; else rand > "$name.tmp" && printf '%s' "$(cat "$name.tmp")" > "$name" && rm -f "$name.tmp"; echo "created  $name"; fi
done
for name in admin_password google_client_secret turnstile_secret_key; do
  if [ -e "$name" ]; then echo "kept     $name"; else : > "$name"; echo "created  $name (empty: optional)"; fi
done
# Compose mounts these files into the containers with their host permissions, and the services run as non-root
# users (app uid 10002, mysql), so the files must be readable (644). The folder itself is 700: no other account on
# the server can reach them.
chmod 700 .
chmod 644 ./*_password ./*_passphrase ./*_salt ./*_secret ./cron_secret
chmod 755 create-secrets.sh
echo "Done. These files must never be committed (deploy/secrets/.gitignore)."
