#!/usr/bin/env bash
# Origin firewall for the VPS (Ubuntu/Debian, ufw). DRY RUN by default: prints the commands. Apply with --apply.
#
#   sudo ./ufw-origin-lockdown.sh                 # show what would change
#   sudo ./ufw-origin-lockdown.sh --apply         # apply
#   sudo ./ufw-origin-lockdown.sh --apply --cloudflare-only
#
# Always: allow SSH first (so you cannot lock yourself out), deny other inbound, allow 80/443.
# --cloudflare-only: 80/443 only from Cloudflare's edge (cloudflare-ips.txt; refresh with ../nginx/update-cloudflare-ips.sh).
#   Use ONLY after the DNS records are proxied (orange cloud) and the site works through Cloudflare. Then the origin
#   address cannot be attacked directly. Let's Encrypt HTTP-01 also arrives via Cloudflare when proxied.
# Docker note: ports published by Docker bypass ufw's INPUT rules. This script therefore also writes the same
# allow-list into the DOCKER-USER chain (iptables), which Docker honours.
set -euo pipefail
APPLY=false; CF_ONLY=false; SSH_PORT="${SSH_PORT:-22}"
for a in "$@"; do case "$a" in --apply) APPLY=true ;; --cloudflare-only) CF_ONLY=true ;; *) echo "unknown option $a" >&2; exit 2 ;; esac; done
cd "$(dirname "$0")"
run() { if $APPLY; then echo "+ $*"; "$@"; else echo "[dry-run] $*"; fi; }

run ufw allow "$SSH_PORT"/tcp comment 'SSH (keep first)'
run ufw default deny incoming
run ufw default allow outgoing
if $CF_ONLY; then
  [ -s cloudflare-ips.txt ] || { echo "cloudflare-ips.txt missing" >&2; exit 1; }
  run ufw delete allow 80/tcp || true
  run ufw delete allow 443/tcp || true
  while read -r net; do
    [ -z "$net" ] && continue
    run ufw allow proto tcp from "$net" to any port 80,443 comment 'Cloudflare'
  done < cloudflare-ips.txt
  # Docker-published ports: only Cloudflare (and established traffic) may reach 80/443.
  ext_if="$(ip route show default | awk '{print $5; exit}')"
  run iptables -I DOCKER-USER -i "$ext_if" -p tcp -m multiport --dports 80,443 -j DROP
  while read -r net; do
    [[ -z "$net" || "$net" == *:* ]] && continue
    run iptables -I DOCKER-USER -i "$ext_if" -p tcp -s "$net" -m multiport --dports 80,443 -j RETURN
  done < cloudflare-ips.txt
  run iptables -I DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
  echo "Note: iptables rules are not persistent; install iptables-persistent (netfilter-persistent save) to keep them."
else
  run ufw allow 80/tcp
  run ufw allow 443/tcp
fi
run ufw --force enable
$APPLY && ufw status verbose || echo "Dry run only. Re-run with --apply."
