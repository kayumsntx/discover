#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

: "${MONGODB_URI:?Set MONGODB_URI to the target Discover database}"
: "${BACKUP_ARCHIVE:?Set BACKUP_ARCHIVE to a verified Discover .archive.gz file}"
if [[ "${CONFIRM_RESTORE:-}" != "YES" ]]; then
  echo "Refusing destructive restore. Set CONFIRM_RESTORE=YES after verifying the target database and backup." >&2
  exit 2
fi
if [[ ! -f "$BACKUP_ARCHIVE" ]]; then
  echo "Backup archive not found" >&2
  exit 2
fi
command -v mongorestore >/dev/null 2>&1 || { echo "mongorestore is required (MongoDB Database Tools)" >&2; exit 127; }

echo "Restoring MongoDB collections from $(basename "$BACKUP_ARCHIVE") into the configured target."
mongorestore --uri="$MONGODB_URI" --archive="$BACKUP_ARCHIVE" --gzip --drop
echo "MongoDB restore command completed. Verify application data and indexes before reopening traffic."
