#!/usr/bin/env bash
set -Eeuo pipefail

HEALTH_URL="${DISCOVER_HEALTH_URL:-http://127.0.0.1:5000/api/health/ready}"
BACKUP_DIR="${DISCOVER_BACKUP_DIR:-/var/backups/discover}"
MAX_BACKUP_AGE_HOURS="${DISCOVER_MAX_BACKUP_AGE_HOURS:-30}"
ALERT_SCRIPT="${DISCOVER_ALERT_SCRIPT:-/opt/discover/deploy/monitoring/discover-alert.sh}"
issues=()

if ! [[ "$MAX_BACKUP_AGE_HOURS" =~ ^[1-9][0-9]*$ ]]; then
  echo "DISCOVER_MAX_BACKUP_AGE_HOURS must be a positive integer" >&2
  exit 2
fi
command -v curl >/dev/null 2>&1 || { echo "curl is required" >&2; exit 127; }

if ! curl --fail --silent --show-error --max-time 8 "$HEALTH_URL" >/dev/null; then
  issues+=("API readiness probe failed: $HEALTH_URL")
fi

latest_backup="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'discover-db-*.archive.gz' -printf '%T@ %p\\n' 2>/dev/null | sort -nr | head -n 1 || true)"
if [[ -z "$latest_backup" ]]; then
  issues+=("No Discover database backup archive found in $BACKUP_DIR")
else
  backup_file="${latest_backup#* }"
  backup_epoch="${latest_backup%% *}"
  now_epoch="$(date +%s)"
  backup_age_seconds="$(( now_epoch - ${backup_epoch%.*} ))"
  max_age_seconds="$(( MAX_BACKUP_AGE_HOURS * 3600 ))"
  if (( backup_age_seconds > max_age_seconds )); then
    issues+=("Latest Discover database backup is older than ${MAX_BACKUP_AGE_HOURS} hours")
  fi
  if [[ ! -f "$backup_file.sha256" ]] || ! (cd "$BACKUP_DIR" && sha256sum -c "$(basename "$backup_file").sha256" >/dev/null 2>&1); then
    issues+=("Latest Discover database backup checksum is missing or invalid")
  fi
fi

if (( ${#issues[@]} > 0 )); then
  message="Discover monitoring alert: $(printf '%s; ' "${issues[@]}")"
  if [[ -x "$ALERT_SCRIPT" ]]; then
    "$ALERT_SCRIPT" "$message" || echo "Alert delivery failed; inspect webhook configuration and logs." >&2
  else
    echo "Alert script is not executable: $ALERT_SCRIPT" >&2
  fi
  printf '%s\\n' "${issues[@]}" >&2
  exit 1
fi

echo "Discover monitoring checks passed."
