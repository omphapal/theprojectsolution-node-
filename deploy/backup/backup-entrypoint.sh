#!/usr/bin/env bash
# Entry point of the compose "backup" job (mysql:8.4 image, which has mysqldump, gzip, openssl, tar and sha256sum).
# Builds the MySQL option file from the Docker secret in a private temp dir, so the password is never on a command
# line or in the environment, then runs tps-backup.sh.
set -Eeuo pipefail
umask 077
pw="$(cat /run/secrets/db_backup_password)"
ok='^[A-Za-z0-9._@%+=:,/-]+$'   # same rule as mysql/init: nothing that would need quoting in the option file
[[ "$pw" =~ $ok ]] || { echo "backup: db_backup_password is empty or has unsupported characters" >&2; exit 1; }
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
printf '[client]\nuser=tps_backup\nhost=mysql\nport=3306\npassword=%s\n' "$pw" > "$dir/backup.cnf"
unset pw
MYSQL_DEFAULTS_FILE="$dir/backup.cnf" bash /opt/tps/tps-backup.sh
