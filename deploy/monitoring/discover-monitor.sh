#!/usr/bin/env bash
set -Eeuo pipefail

HEALTH_URL="${DISCOVER_HEALTH_URL:-http://127.0.0.1:5000/api/health/ready}"
BACKUP_DIR="${DISCOVER_BACKUP_DIR:-/var/backups/discover}"
MAX_BACKUP_AGE_HOURS="${DISCOVER_MAX_BACKUP_AGE_HOURS:-30}"
MAX_FILES_BACKUP_AGE_HOURS="${DISCOVER_MAX_FILES_BACKUP_AGE_HOURS:-30}"
MIN_FREE_DISK_PERCENT="${DISCOVER_MIN_FREE_DISK_PERCENT:-10}"
UPLOAD_DIR="${DISCOVER_UPLOAD_DIR:-/srv/acis-data/discover/uploads}"
VERIFICATION_DIR="${DISCOVER_VERIFICATION_DIR:-/srv/acis-data/discover/verification-private}"
ALERT_SCRIPT="${DISCOVER_ALERT_SCRIPT:-/opt/discover/deploy/monitoring/discover-alert.sh}"
issues=()

for setting in MAX_BACKUP_AGE_HOURS MAX_FILES_BACKUP_AGE_HOURS; do
  value="${!setting}"
  if ! [[ "$value" =~ ^[1-9][0-9]*$ ]]; then
    echo "Backup age limits must be positive integers" >&2
    exit 2
  fi
done
if ! [[ "$MIN_FREE_DISK_PERCENT" =~ ^([0-9]|[1-9][0-9]|100)$ ]]; then
  echo "DISCOVER_MIN_FREE_DISK_PERCENT must be an integer from 0 to 100" >&2
  exit 2
fi
command -v curl >/dev/null 2>&1 || { echo "curl is required" >&2; exit 127; }
command -v find >/dev/null 2>&1 || { echo "find is required" >&2; exit 127; }
command -v df >/dev/null 2>&1 || { echo "df is required" >&2; exit 127; }

if ! curl --fail --silent --show-error --max-time 8 "$HEALTH_URL" >/dev/null; then
  issues+=("API readiness probe failed: $HEALTH_URL")
fi

latest_db="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'discover-db-*.archive.gz' -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -n 1 || true)"
if [[ -z "$latest_db" ]]; then
  issues+=("No Discover database backup archive found in $BACKUP_DIR")
else
  db_file="${latest_db#* }"
  db_epoch="${latest_db%% *}"
  db_age="$(( $(date +%s) - ${db_epoch%.*} ))"
  if (( db_age > MAX_BACKUP_AGE_HOURS * 3600 )); then
    issues+=("Latest Discover database backup is older than ${MAX_BACKUP_AGE_HOURS} hours")
  fi
  if [[ ! -f "$db_file.sha256" ]] || ! (cd "$BACKUP_DIR" && sha256sum -c "$(basename "$db_file").sha256" >/dev/null 2>&1); then
    issues+=("Latest Discover database backup checksum is missing or invalid")
  fi
fi

if [[ -d "$UPLOAD_DIR" || -d "$VERIFICATION_DIR" ]]; then
  latest_files="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'discover-files-*.tar.gz' -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -n 1 || true)"
  if [[ -z "$latest_files" ]]; then
    issues+=("Private-file directories exist but no private-file backup archive was found")
  else
    files_file="${latest_files#* }"
    files_epoch="${latest_files%% *}"
    files_age="$(( $(date +%s) - ${files_epoch%.*} ))"
    if (( files_age > MAX_FILES_BACKUP_AGE_HOURS * 3600 )); then
      issues+=("Latest private-file backup is older than ${MAX_FILES_BACKUP_AGE_HOURS} hours")
    fi
    if [[ ! -f "$files_file.sha256" ]] || ! (cd "$BACKUP_DIR" && sha256sum -c "$(basename "$files_file").sha256" >/dev/null 2>&1); then
      issues+=("Private-file backup checksum is missing or invalid")
    fi
  fi
fi

disk_target="$BACKUP_DIR"
if [[ ! -d "$disk_target" ]]; then
  disk_target="$(dirname "$disk_target")"
fi
if [[ -d "$disk_target" ]]; then
  disk_use="$(df -P "$disk_target" | awk 'NR==2 {gsub(/%/,"",$5); print $5}')"
  if [[ "$disk_use" =~ ^[0-9]+$ ]]; then
    free_percent=$((100-disk_use))
    if (( free_percent < MIN_FREE_DISK_PERCENT )); then
      issues+=("Backup filesystem free space is below ${MIN_FREE_DISK_PERCENT}% (currently ${free_percent}%)")
    fi
  else
    issues+=("Could not determine free disk space for $disk_target")
  fi
else
  issues+=("Backup directory and parent do not exist: $BACKUP_DIR")
fi

if (( ${#issues[@]} > 0 )); then
  message="Discover monitoring alert: $(printf '%s; ' "${issues[@]}")"
  if [[ -x "$ALERT_SCRIPT" ]]; then
    "$ALERT_SCRIPT" "$message" || echo "Alert delivery failed; inspect webhook configuration and logs." >&2
  else
    echo "Alert script is not executable: $ALERT_SCRIPT" >&2
  fi
  printf '%s\n' "${issues[@]}" >&2
  exit 1
fi

echo "Discover monitoring checks passed."
