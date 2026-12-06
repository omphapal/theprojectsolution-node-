#!/usr/bin/env bash
# The Project Solution: encrypted backup of the MySQL database and uploaded files.
#
#   BACKUP_DIR=/backups MYSQL_DEFAULTS_FILE=/run/secrets/backup.cnf DB_NAME=TheProjectSolution \
#   STORAGE_DIR=/var/lib/project-solution/storage BACKUP_PASSPHRASE_FILE=/run/secrets/backup-passphrase \
#   ./tps-backup.sh
#
# What it does
#   1. mysqldump --single-transaction (consistent, no table locks for InnoDB) of DB_NAME, gzip.
#   2. Row counts per table (used by tps-restore-test.sh to check a restore).
#   3. tar.gz of STORAGE_DIR (uploads and images) plus a SHA-256 list of every file.
#   4. One bundle, encrypted with AES-256 (openssl, PBKDF2, 200k iterations); SHA-256 of the result.
#   5. Verifies the bundle decrypts and every part inside is intact before calling it a success.
#   6. Keeps RETAIN_DAILY daily, RETAIN_WEEKLY weekly (Sundays) and RETAIN_MONTHLY monthly (1st) bundles.
#   7. Optional off-site copy (BACKUP_OFFSITE_CMD, run with the bundle path as $1).
#   8. Writes BACKUP_STATUS_FILE (JSON) so the admin dashboard can alert when backups fail or stop.
#
# Secrets never appear on a command line or in the log: the database password comes from a MySQL option file
# (MYSQL_DEFAULTS_FILE, [client] user=/password=/host=/port=) and the passphrase from a file.
set -Eeuo pipefail
umask 077

: "${BACKUP_DIR:?Set BACKUP_DIR}"
: "${MYSQL_DEFAULTS_FILE:?Set MYSQL_DEFAULTS_FILE (MySQL option file with [client] user, password, host, port)}"
: "${DB_NAME:?Set DB_NAME}"
STORAGE_DIR="${STORAGE_DIR:-}"
BACKUP_ENCRYPT="${BACKUP_ENCRYPT:-true}"
BACKUP_PASSPHRASE_FILE="${BACKUP_PASSPHRASE_FILE:-}"
RETAIN_DAILY="${RETAIN_DAILY:-7}"
RETAIN_WEEKLY="${RETAIN_WEEKLY:-4}"
RETAIN_MONTHLY="${RETAIN_MONTHLY:-12}"
BACKUP_STATUS_FILE="${BACKUP_STATUS_FILE:-}"
BACKUP_OFFSITE_CMD="${BACKUP_OFFSITE_CMD:-}"
MYSQLDUMP="${MYSQLDUMP:-mysqldump}"
MYSQL="${MYSQL:-mysql}"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
STARTED="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
LOG="$BACKUP_DIR/backup.log"
WORK=""
mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/weekly" "$BACKUP_DIR/monthly"

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" | tee -a "$LOG" >&2; }

status() { # status <success|failed> <message> [bundle] [bytes] [offsite]
  [ -n "$BACKUP_STATUS_FILE" ] || return 0
  local tmp="$BACKUP_STATUS_FILE.tmp"
  mkdir -p "$(dirname "$BACKUP_STATUS_FILE")"
  printf '{"status":"%s","message":"%s","startedAt":"%s","finishedAt":"%s","bundle":"%s","sizeBytes":%s,"offsite":"%s","encrypted":%s}\n' \
    "$1" "${2//\"/\'}" "$STARTED" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${3:-}" "${4:-0}" "${5:-not-configured}" \
    "$([ "$BACKUP_ENCRYPT" = true ] && echo true || echo false)" > "$tmp"
  chmod 644 "$tmp"; mv -f "$tmp" "$BACKUP_STATUS_FILE"
}

REPORTED=false
fail() { log "FAILED: $*"; status failed "$*"; REPORTED=true; exit 1; }
trap 'rc=$?; [ -n "$WORK" ] && rm -rf "$WORK"; if [ $rc -ne 0 ] && [ "$REPORTED" = false ]; then log "FAILED (exit $rc)"; status failed "backup aborted (exit $rc)"; fi' EXIT

[ -r "$MYSQL_DEFAULTS_FILE" ] || fail "cannot read MYSQL_DEFAULTS_FILE"
if [ "$BACKUP_ENCRYPT" = true ]; then
  [ -n "$BACKUP_PASSPHRASE_FILE" ] && [ -s "$BACKUP_PASSPHRASE_FILE" ] || fail "BACKUP_PASSPHRASE_FILE is missing or empty (set BACKUP_ENCRYPT=false only for a throwaway test)"
fi
[ -z "$STORAGE_DIR" ] || [ -d "$STORAGE_DIR" ] || fail "STORAGE_DIR does not exist"

WORK="$(mktemp -d "$BACKUP_DIR/.work-XXXXXX")"
PART="$WORK/tps-$STAMP"
mkdir -p "$PART"
log "backup $STAMP started (database $DB_NAME${STORAGE_DIR:+, files from $STORAGE_DIR})"

# 1. Database ------------------------------------------------------------------------------------------------
"$MYSQLDUMP" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" --single-transaction --quick --routines --triggers --events \
  --hex-blob --no-tablespaces --set-gtid-purged=OFF --default-character-set=utf8mb4 "$DB_NAME" \
  2> "$WORK/dump.err" | gzip -6 > "$PART/database.sql.gz" || { cat "$WORK/dump.err" >> "$LOG"; fail "mysqldump failed"; }
gzip -t "$PART/database.sql.gz" || fail "database dump is not a valid gzip file"
zcat "$PART/database.sql.gz" | tail -n 1 | grep -q "Dump completed" || fail "database dump is incomplete (no 'Dump completed' trailer)"

# 2. Row counts (exact COUNT(*) per base table) --------------------------------------------------------------
tables="$("$MYSQL" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" -N -B -e \
  "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name" "$DB_NAME" | tr -d '\r')" \
  || fail "could not list tables"
: > "$PART/row-counts.tsv"
for t in $tables; do
  c="$("$MYSQL" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" -N -B -e "SELECT COUNT(*) FROM \`$t\`" "$DB_NAME" | tr -d '\r')" || fail "could not count $t"
  printf '%s\t%s\n' "$t" "$c" >> "$PART/row-counts.tsv"
done
log "database: $(wc -l < "$PART/row-counts.tsv" | tr -d ' ') tables, dump $(du -h "$PART/database.sql.gz" | cut -f1)"

# 3. Files ---------------------------------------------------------------------------------------------------
if [ -n "$STORAGE_DIR" ]; then
  (cd "$STORAGE_DIR" && find . -type f ! -name '*.tmp' -print0 | sort -z | xargs -0 -r sha256sum) > "$PART/files.sha256"
  tar -C "$STORAGE_DIR" --exclude='./ops' -czf "$PART/files.tar.gz" . || fail "could not archive $STORAGE_DIR"
  gzip -t "$PART/files.tar.gz" || fail "files archive is not a valid gzip file"
  log "files: $(wc -l < "$PART/files.sha256" | tr -d ' ') files, archive $(du -h "$PART/files.tar.gz" | cut -f1)"
fi

# 4. Manifest, bundle, encryption ----------------------------------------------------------------------------
{
  echo "created=$STARTED"; echo "database=$DB_NAME"; echo "host=$(uname -n)"
  echo "format=tps-backup-1"
} > "$PART/MANIFEST"
(cd "$PART" && sha256sum database.sql.gz row-counts.tsv MANIFEST $( [ -f files.tar.gz ] && echo files.tar.gz files.sha256 )) > "$PART/SHA256SUMS"

if [ "$BACKUP_ENCRYPT" = true ]; then
  BUNDLE="tps-$STAMP.tar.enc"
  tar -C "$WORK" -cf - "tps-$STAMP" | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$BACKUP_PASSPHRASE_FILE" \
    -out "$WORK/$BUNDLE" || fail "encryption failed"
else
  BUNDLE="tps-$STAMP.tar"
  tar -C "$WORK" -cf "$WORK/$BUNDLE" "tps-$STAMP" || fail "could not create bundle"
fi

# 5. Verify the bundle as a restore would read it ------------------------------------------------------------
VERIFY="$WORK/verify"; mkdir -p "$VERIFY"
if [ "$BACKUP_ENCRYPT" = true ]; then
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$BACKUP_PASSPHRASE_FILE" -in "$WORK/$BUNDLE" | tar -C "$VERIFY" -xf - \
    || fail "bundle does not decrypt"
else
  tar -C "$VERIFY" -xf "$WORK/$BUNDLE" || fail "bundle does not unpack"
fi
(cd "$VERIFY/tps-$STAMP" && sha256sum -c --quiet SHA256SUMS) || fail "bundle contents do not match their checksums"

# 6. Store and rotate ----------------------------------------------------------------------------------------
mv "$WORK/$BUNDLE" "$BACKUP_DIR/daily/$BUNDLE"
(cd "$BACKUP_DIR/daily" && sha256sum "$BUNDLE" > "$BUNDLE.sha256")
[ "$(date -u +%u)" = 7 ] && cp "$BACKUP_DIR/daily/$BUNDLE" "$BACKUP_DIR/daily/$BUNDLE.sha256" "$BACKUP_DIR/weekly/"
[ "$(date -u +%d)" = 01 ] && cp "$BACKUP_DIR/daily/$BUNDLE" "$BACKUP_DIR/daily/$BUNDLE.sha256" "$BACKUP_DIR/monthly/"
prune() { # keep the newest $2 bundles in $1
  # Bundle names sort by their UTC timestamp, so newest-first is a reverse name sort (paths may contain spaces).
  local n=0 f
  while IFS= read -r f; do
    n=$((n + 1)); if [ "$n" -gt "$2" ]; then rm -f "$1/$f" "$1/$f.sha256"; log "pruned $f"; fi
  done < <(find "$1" -maxdepth 1 -type f -name 'tps-*.tar*' ! -name '*.sha256' -printf '%f\n' | sort -r)
}
prune "$BACKUP_DIR/daily" "$RETAIN_DAILY"; prune "$BACKUP_DIR/weekly" "$RETAIN_WEEKLY"; prune "$BACKUP_DIR/monthly" "$RETAIN_MONTHLY"
SIZE="$(wc -c < "$BACKUP_DIR/daily/$BUNDLE" | tr -d ' ')"

# 7. Off-site copy (optional) --------------------------------------------------------------------------------
OFFSITE="not-configured"
if [ -n "$BACKUP_OFFSITE_CMD" ]; then
  if bash -c "$BACKUP_OFFSITE_CMD" offsite "$BACKUP_DIR/daily/$BUNDLE" >> "$LOG" 2>&1; then OFFSITE="ok"
  else OFFSITE="failed"; log "WARNING: off-site copy failed; the local backup is fine"; fi
fi

log "backup $STAMP OK: $BUNDLE ($SIZE bytes, off-site: $OFFSITE)"
if [ "$OFFSITE" = failed ]; then status failed "local backup OK, off-site copy failed" "$BUNDLE" "$SIZE" "$OFFSITE"
else status success "backup verified" "$BUNDLE" "$SIZE" "$OFFSITE"; fi
echo "$BACKUP_DIR/daily/$BUNDLE"
