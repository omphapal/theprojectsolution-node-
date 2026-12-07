#!/usr/bin/env bash
# The Project Solution: prove a backup bundle can be restored, without touching the real database.
#
#   MYSQL_DEFAULTS_FILE=/path/disposable.cnf BACKUP_PASSPHRASE_FILE=/path/passphrase \
#   ./tps-restore-test.sh /backups/daily/tps-20261206T020000Z.tar.enc
#
# Restores into a NEW database named restore_test_<timestamp> (the name is enforced; an existing database is never
# reused), on the server named in MYSQL_DEFAULTS_FILE. Point that at a disposable MySQL (for example a throwaway
# Docker container), never at production. Then checks:
#   - every checksum inside the bundle;
#   - the restored tables and their row counts against the counts taken at backup time;
#   - migration history: node_schema_migrations (and Flyway's table, if the database came from the old Java API);
#   - every single-column foreign key has no orphaned rows;
#   - every uploaded file matches its SHA-256 after extraction.
# The restore database is dropped afterwards unless KEEP_RESTORE=1. Exit code 0 only if every check passes.
set -Eeuo pipefail
umask 077

BUNDLE="${1:?Usage: tps-restore-test.sh <bundle.tar.enc|bundle.tar>}"
: "${MYSQL_DEFAULTS_FILE:?Set MYSQL_DEFAULTS_FILE (disposable server)}"
BACKUP_PASSPHRASE_FILE="${BACKUP_PASSPHRASE_FILE:-}"
MYSQL="${MYSQL:-mysql}"
KEEP_RESTORE="${KEEP_RESTORE:-0}"
DB="restore_test_$(date -u +%Y%m%d%H%M%S)"
WORK="$(mktemp -d)"
FAILS=0
CREATED=false
trap 'rm -rf "$WORK"; if [ "$CREATED" = true ] && [ "$KEEP_RESTORE" != 1 ]; then "$MYSQL" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" -e "DROP DATABASE IF EXISTS \`$DB\`" || true; fi' EXIT

ok() { printf '  PASS  %s\n' "$*"; }
bad() { printf '  FAIL  %s\n' "$*"; FAILS=$((FAILS + 1)); }
# tr: the Windows mysql client ends lines with \r.
q() { "$MYSQL" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" -N -B "$DB" -e "$1" | tr -d '\r'; }

[[ "$DB" =~ ^restore_test_[0-9]{14}$ ]] || { echo "refusing: unexpected restore database name"; exit 2; }
echo "Restore test of $(basename "$BUNDLE") into $DB"

# 1. Unpack and verify checksums
if [ -f "$BUNDLE.sha256" ]; then
  (cd "$(dirname "$BUNDLE")" && sha256sum -c --quiet "$(basename "$BUNDLE").sha256") && ok "bundle checksum" || bad "bundle checksum"
fi
case "$BUNDLE" in
  *.enc) [ -s "$BACKUP_PASSPHRASE_FILE" ] || { echo "BACKUP_PASSPHRASE_FILE is required for an encrypted bundle"; exit 2; }
         openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$BACKUP_PASSPHRASE_FILE" -in "$BUNDLE" | tar -C "$WORK" -xf - ;;
  *)     tar -C "$WORK" -xf "$BUNDLE" ;;
esac
PART="$(find "$WORK" -mindepth 1 -maxdepth 1 -type d -name 'tps-*' | head -n 1)"
[ -n "$PART" ] || { echo "bundle has no tps-* directory"; exit 1; }
if (cd "$PART" && sha256sum -c --quiet SHA256SUMS); then ok "contents match SHA256SUMS"
else bad "contents do not match SHA256SUMS"; echo; echo "RESTORE TEST FAILED: the bundle is damaged or the passphrase is wrong"; exit 1; fi

# 2. Restore into a brand-new database (fails if it already exists)
"$MYSQL" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" -e "CREATE DATABASE \`$DB\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
CREATED=true
if zcat "$PART/database.sql.gz" | "$MYSQL" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" --default-character-set=utf8mb4 "$DB"; then ok "database restored"
else bad "database restore failed"; fi

# 3. Tables and row counts
expected="$(wc -l < "$PART/row-counts.tsv" | tr -d ' ')"
actual="$(q "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'")"
[ "$expected" = "$actual" ] && ok "$actual tables" || bad "tables: expected $expected, restored $actual"
mismatch=0; total=0
while IFS=$'\t' read -r t c; do
  r="$(q "SELECT COUNT(*) FROM \`$t\`" 2>/dev/null || echo missing)"
  total=$((total + ${c:-0}))
  [ "$r" = "$c" ] || { bad "row count $t: backup $c, restored $r"; mismatch=$((mismatch + 1)); }
done < "$PART/row-counts.tsv"
[ "$mismatch" = 0 ] && ok "row counts match for every table ($total rows)"

# 4. Migration history. node_schema_migrations is written by the Node.js migrator; a database first created by the
#    former Spring Boot API also keeps Flyway's flyway_schema_history, which must not contain failed migrations.
has() { [ "$(q "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = '$1'")" = 1 ]; }
if has node_schema_migrations; then
  latest="$(q "SELECT MAX(version) FROM node_schema_migrations")"
  ok "migration history intact (latest version V$latest)"
else
  bad "node_schema_migrations missing"
fi
if has flyway_schema_history; then
  failed="$(q "SELECT COUNT(*) FROM flyway_schema_history WHERE success = 0")"
  [ "$failed" = 0 ] && ok "Flyway history (from the former Java API) has no failed migrations" || bad "Flyway history has $failed failed migrations"
fi

# 5. Foreign keys: no orphaned rows
fks="$(q "SELECT CONCAT_WS(' ', k.table_name, k.column_name, k.referenced_table_name, k.referenced_column_name)
          FROM information_schema.key_column_usage k
          JOIN (SELECT constraint_name, table_name FROM information_schema.key_column_usage
                WHERE table_schema = DATABASE() AND referenced_table_name IS NOT NULL
                GROUP BY constraint_name, table_name HAVING COUNT(*) = 1) single
            ON single.constraint_name = k.constraint_name AND single.table_name = k.table_name
         WHERE k.table_schema = DATABASE() AND k.referenced_table_name IS NOT NULL")"
nfk=0; orphans=0
while read -r t c rt rc; do
  [ -n "${t:-}" ] || continue
  nfk=$((nfk + 1))
  n="$(q "SELECT COUNT(*) FROM \`$t\` x LEFT JOIN \`$rt\` p ON p.\`$rc\` = x.\`$c\` WHERE x.\`$c\` IS NOT NULL AND p.\`$rc\` IS NULL")"
  [ "$n" = 0 ] || { bad "$n orphaned rows in $t.$c -> $rt.$rc"; orphans=$((orphans + n)); }
done <<< "$fks"
[ "$orphans" = 0 ] && ok "$nfk foreign keys checked, no orphaned rows"

# 6. Files
if [ -f "$PART/files.tar.gz" ]; then
  mkdir -p "$WORK/files"; tar -C "$WORK/files" -xzf "$PART/files.tar.gz"
  n="$(wc -l < "$PART/files.sha256" | tr -d ' ')"
  if [ "$n" = 0 ]; then ok "no uploaded files in this backup"
  else (cd "$WORK/files" && sha256sum -c --quiet "$PART/files.sha256") && ok "$n uploaded files restored and verified" || bad "uploaded files do not match"; fi
else
  echo "  INFO  no files archive in this bundle"
fi

echo
if [ "$FAILS" = 0 ]; then echo "RESTORE TEST PASSED ($([ "$KEEP_RESTORE" = 1 ] && echo "kept $DB" || echo "restore database dropped"))"; exit 0
else echo "RESTORE TEST FAILED: $FAILS check(s)"; exit 1; fi
