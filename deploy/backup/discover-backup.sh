#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

: "${MONGODB_URI:?Set MONGODB_URI to the Discover database connection string}"
BACKUP_DIR="${DISCOVER_BACKUP_DIR:-./backups/discover}"
RETENTION_DAYS="${DISCOVER_BACKUP_RETENTION_DAYS:-14}"
UPLOAD_DIR="${DISCOVER_UPLOAD_DIR:-/srv/acis-data/discover/uploads}"
VERIFICATION_DIR="${DISCOVER_VERIFICATION_DIR:-/srv/acis-data/discover/verification-private}"

if ! [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || (( RETENTION_DAYS < 1 )); then
  echo "DISCOVER_BACKUP_RETENTION_DAYS must be a positive integer" >&2
  exit 2
fi
command -v mongodump >/dev/null 2>&1 || { echo "mongodump is required (MongoDB Database Tools)" >&2; exit 127; }
command -v tar >/dev/null 2>&1 || { echo "tar is required" >&2; exit 127; }

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DB_FINAL="$BACKUP_DIR/discover-db-$STAMP.archive.gz"
DB_TMP="$(mktemp "$BACKUP_DIR/.discover-db-$STAMP.XXXXXX")"
FILES_FINAL="$BACKUP_DIR/discover-files-$STAMP.tar.gz"
FILES_TMP=""

cleanup() {
  rm -f "$DB_TMP"
  if [[ -n "$FILES_TMP" ]]; then rm -f "$FILES_TMP"; fi
}
trap cleanup EXIT

mongodump --uri="$MONGODB_URI" --archive="$DB_TMP" --gzip
gzip -t "$DB_TMP"
mv "$DB_TMP" "$DB_FINAL"
sha256sum "$DB_FINAL" > "$DB_FINAL.sha256"

existing_dirs=()
if [[ -d "$UPLOAD_DIR" ]]; then
  existing_dirs+=("$UPLOAD_DIR")
fi
if [[ -d "$VERIFICATION_DIR" ]]; then
  existing_dirs+=("$VERIFICATION_DIR")
fi
if (( ${#existing_dirs[@]} > 0 )); then
  FILES_TMP="$(mktemp "$BACKUP_DIR/.discover-files-$STAMP.XXXXXX")"
  tar_args=()
  for dir in "${existing_dirs[@]}"; do
    tar_args+=(-C "$(dirname "$dir")" "$(basename "$dir")")
  done
  tar -czf "$FILES_TMP" "${tar_args[@]}"
  tar -tzf "$FILES_TMP" >/dev/null
  mv "$FILES_TMP" "$FILES_FINAL"
  sha256sum "$FILES_FINAL" > "$FILES_FINAL.sha256"
  FILES_TMP=""
fi

find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'discover-db-*.archive.gz' -o -name 'discover-files-*.tar.gz' -o -name 'discover-db-*.archive.gz.sha256' -o -name 'discover-files-*.tar.gz.sha256' \) -mtime "+$RETENTION_DAYS" -delete
printf 'Discover backup completed: %s\n' "$(basename "$DB_FINAL")"
if [[ -f "$FILES_FINAL" ]]; then
  printf 'Private files backup completed: %s\n' "$(basename "$FILES_FINAL")"
else
  printf 'No upload or verification directories found; file archive skipped.\n'
fi
