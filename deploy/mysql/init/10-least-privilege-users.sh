#!/usr/bin/env bash
# Run by the official mysql image's entrypoint on the FIRST start with an empty data volume (executed, or sourced if
# the file is not executable). Creates three accounts, each limited to the internal database network
# (DB_CLIENT_HOSTS, e.g. 172.30.20.%):
#   tps_app       the running app (Node.js API): data only (SELECT/INSERT/UPDATE/DELETE). No DDL, DROP or GRANT.
#   tps_migrator  schema migrations (DB_MIGRATE_USERNAME, applied on the first request after a start): this database only.
#   tps_backup    tps-backup.sh: read-only, enough for a consistent mysqldump with routines, triggers and events.
# Passwords are read from Docker secret files and passed to mysql on stdin; they never appear in arguments, the
# environment or the logs. Changing one later: ALTER USER in mysql, update the secret file, restart the app (frontend service).

tps_secret() { # prints the secret; only characters that need no SQL escaping (create-secrets.sh makes letters and digits)
  local v; v="$(cat "/run/secrets/$1")" || return 1
  local ok='^[A-Za-z0-9._@%+=:,/-]+$'
  if ! [[ "$v" =~ $ok ]]; then echo "10-least-privilege-users: secret $1 is empty or has characters other than letters, digits and ._@%+=:,/-" >&2; return 1; fi
  printf '%s' "$v"
}

tps_sql() { # root over the local socket; works whether this file is executed or sourced by the entrypoint
  MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" mysql --protocol=socket -uroot --database=mysql
}

tps_create_users() {
  [ -n "${DB_NAME:-}" ] && [ -n "${DB_CLIENT_HOSTS:-}" ] || { echo "10-least-privilege-users: DB_NAME and DB_CLIENT_HOSTS must be set" >&2; return 1; }
  local app mig bak
  app="$(tps_secret db_app_password)" && mig="$(tps_secret db_migrator_password)" && bak="$(tps_secret db_backup_password)" || return 1
  tps_sql <<SQL || return 1
CREATE USER IF NOT EXISTS 'tps_app'@'${DB_CLIENT_HOSTS}' IDENTIFIED BY '${app}';
GRANT SELECT, INSERT, UPDATE, DELETE ON \`${DB_NAME}\`.* TO 'tps_app'@'${DB_CLIENT_HOSTS}';
CREATE USER IF NOT EXISTS 'tps_migrator'@'${DB_CLIENT_HOSTS}' IDENTIFIED BY '${mig}';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP, CREATE VIEW, SHOW VIEW
  ON \`${DB_NAME}\`.* TO 'tps_migrator'@'${DB_CLIENT_HOSTS}';
CREATE USER IF NOT EXISTS 'tps_backup'@'${DB_CLIENT_HOSTS}' IDENTIFIED BY '${bak}';
GRANT SELECT, SHOW VIEW, TRIGGER, EVENT, LOCK TABLES ON \`${DB_NAME}\`.* TO 'tps_backup'@'${DB_CLIENT_HOSTS}';
GRANT SHOW_ROUTINE ON *.* TO 'tps_backup'@'${DB_CLIENT_HOSTS}';
FLUSH PRIVILEGES;
SQL
  echo "10-least-privilege-users: created tps_app, tps_migrator, tps_backup for ${DB_CLIENT_HOSTS}"
}

# A failure must stop the first start: otherwise MySQL would come up without the accounts and never retry.
tps_create_users || { echo "10-least-privilege-users: FAILED; remove the mysql_data volume and fix the cause before retrying" >&2; exit 1; }
