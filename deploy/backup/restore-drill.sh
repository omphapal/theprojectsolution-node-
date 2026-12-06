#!/usr/bin/env bash
# Restore drill: proves the newest (or a given) backup bundle restores and is complete, using a THROWAWAY MySQL
# container on its own network. The production database is never touched.
#
#   ./restore-drill.sh                                  # newest bundle in $BACKUP_HOST_DIR (default /var/backups/tps)
#   ./restore-drill.sh /var/backups/tps/daily/tps-20261206T210000Z.tar.enc
# Needs: docker, and the backup passphrase file (default ../secrets/backup_passphrase).
set -euo pipefail
cd "$(dirname "$0")"
BACKUP_HOST_DIR="${BACKUP_HOST_DIR:-/var/backups/tps}"
PASSPHRASE="${PASSPHRASE_FILE:-$(cd ../secrets && pwd)/backup_passphrase}"
BUNDLE="${1:-$(ls -1t "$BACKUP_HOST_DIR"/daily/*.tar* 2>/dev/null | grep -v '\.sha256$' | head -1)}"
[ -n "$BUNDLE" ] && [ -f "$BUNDLE" ] || { echo "No bundle found" >&2; exit 1; }
[ -r "$PASSPHRASE" ] || { echo "Cannot read passphrase file $PASSPHRASE" >&2; exit 1; }
ID="tps-restore-drill-$$"
PW="$(openssl rand -hex 24)"   # throwaway root password for the throwaway server only
cleanup() { docker rm -f "$ID" >/dev/null 2>&1 || true; docker network rm "$ID" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker network create --internal "$ID" >/dev/null
docker run -d --name "$ID" --network "$ID" --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD="$PW" mysql:8.4 >/dev/null
echo "Waiting for the throwaway MySQL..."
# Over TCP: during first start the image runs a temporary socket-only server, which must not count as ready.
ready=false
for _ in $(seq 1 90); do
  if docker exec -e MYSQL_PWD="$PW" "$ID" mysqladmin ping -uroot -h127.0.0.1 --protocol=tcp --silent >/dev/null 2>&1; then ready=true; break; fi
  sleep 2
done
$ready || { echo "The throwaway MySQL did not start" >&2; exit 1; }
dir="$(dirname "$BUNDLE")"; base="$(basename "$BUNDLE")"
docker run --rm --network "$ID" -e RPW="$PW" \
  -v "$dir":/bundle:ro -v "$PWD":/opt/tps:ro -v "$PASSPHRASE":/run/secrets/backup_passphrase:ro \
  --entrypoint bash mysql:8.4 -c '
    umask 077; d=$(mktemp -d); printf "[client]\nuser=root\nhost='"$ID"'\npassword=\"%s\"\n" "$RPW" > "$d/r.cnf"; unset RPW
    MYSQL_DEFAULTS_FILE="$d/r.cnf" BACKUP_PASSPHRASE_FILE=/run/secrets/backup_passphrase bash /opt/tps/tps-restore-test.sh "/bundle/'"$base"'"'
