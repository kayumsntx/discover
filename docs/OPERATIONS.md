# Production operations and recovery

## Health probes

The API exposes lightweight probes that do not reveal credentials or internal configuration:

- `GET /api/health/live` — process liveness. Returns HTTP 200 while the API process can serve requests.
- `GET /api/health/ready` — readiness. Returns HTTP 200 only while MongoDB is connected; otherwise HTTP 503.
- `GET /api/health` — compatibility health endpoint with the same database readiness status.

Use the readiness endpoint for traffic admission and the liveness endpoint for process restart checks. A live process is not necessarily ready to serve database-backed requests.

Admin → Overview → System health shows MongoDB state, process uptime, Node.js version, process memory and whether optional LiveKit, Binance Pay and payout-encryption integrations are configured. It never displays secret values.

## Graceful shutdown

The API handles SIGTERM and SIGINT by:

1. Closing new HTTP connections.
2. Closing authenticated chat WebSocket clients with a server-shutdown code.
3. Waiting for the HTTP/WebSocket servers to close.
4. Disconnecting Mongoose from MongoDB.

The shutdown has a 15-second hard timeout. Configure the process manager/container stop grace period to at least 20 seconds so normal shutdown can finish.

## MongoDB and private-file backups

The repository provides:

- `deploy/backup/discover-backup.sh` — compressed `mongodump` archive plus a tar archive of upload and verification directories when present. It checks archive readability and writes SHA-256 checksum sidecars.
- `deploy/backup/discover-restore.sh` — destructive MongoDB restore guarded by an explicit `CONFIRM_RESTORE=YES`.
- `deploy/systemd/discover-backup.service` and `discover-backup.timer` — a daily, persistent systemd schedule template. The timer is not enabled automatically.

Example backup environment:

```bash
export MONGODB_URI='mongodb://.../discover'
export DISCOVER_BACKUP_DIR='/var/backups/discover'
export DISCOVER_BACKUP_RETENTION_DAYS=14
export DISCOVER_UPLOAD_DIR='/srv/acis-data/discover/uploads'
export DISCOVER_VERIFICATION_DIR='/srv/acis-data/discover/verification-private'
bash deploy/backup/discover-backup.sh
```

To install the supplied systemd template, first create a dedicated `discover-backup` service account, ensure it can read the MongoDB credential file and the configured upload/private verification directories, and create a backup directory writable only by that account. Copy the scripts to stable application paths such as `/opt/discover/deploy/backup/` and `/opt/discover/deploy/monitoring/`, install the service and timer files under `/etc/systemd/system/`, and create `/etc/discover/backup.env` readable only by root and the backup service group. Set `MONGODB_URI`, `DISCOVER_BACKUP_DIR`, `DISCOVER_BACKUP_RETENTION_DAYS`, `DISCOVER_UPLOAD_DIR` and `DISCOVER_VERIFICATION_DIR` in that file. Then run `systemctl daemon-reload`, `systemctl enable --now discover-backup.timer`, and verify `systemctl list-timers discover-backup.timer` plus `journalctl -u discover-backup.service`. The supplied schedule runs daily at 02:15 host-local time with up to 15 minutes of randomized delay and catches up after downtime. Review and adapt user/group/path settings before installation; this repository does not install or activate it.

## Monitoring and alert delivery

The monitoring templates add two checks:

- `deploy/monitoring/discover-monitor.sh` probes API readiness, checks freshness and SHA-256 integrity for MongoDB and private-file archives, and warns when the backup filesystem free space falls below the configured threshold.
- `deploy/systemd/discover-monitor.service` and `discover-monitor.timer` run that check every five minutes after boot. A failed check is recorded in the systemd journal.
- `deploy/systemd/discover-backup.service` uses `OnFailure=discover-alert.service` so a failed backup triggers an alert attempt.
- `deploy/monitoring/discover-alert.sh` sends a small JSON `text` message to a configured HTTPS webhook. No provider-specific URL or credential is committed.

Add these variables to the protected `/etc/discover/backup.env` file:

```bash
DISCOVER_HEALTH_URL=http://127.0.0.1:5000/api/health/ready
DISCOVER_BACKUP_DIR=/var/backups/discover
DISCOVER_MAX_BACKUP_AGE_HOURS=30
DISCOVER_MAX_FILES_BACKUP_AGE_HOURS=30
DISCOVER_MIN_FREE_DISK_PERCENT=10
DISCOVER_UPLOAD_DIR=/srv/acis-data/discover/uploads
DISCOVER_VERIFICATION_DIR=/srv/acis-data/discover/verification-private
DISCOVER_ALERT_WEBHOOK_URL=https://your-alert-provider.example/webhook
```

The default health URL assumes the API listens on port 5000; set it to the actual local API address. Keep the webhook secret in the root-controlled environment file, not in Git. Install the alert and monitor unit files, then run `systemctl daemon-reload` and `systemctl enable --now discover-monitor.timer`. Confirm operation with `systemctl list-timers discover-monitor.timer`, `systemctl start discover-monitor.service` and `journalctl -u discover-monitor.service -u discover-alert.service`. The monitor checks database and private-file backup freshness and checksums, plus free space on the backup filesystem. It does not verify off-host copies, restore success, CPU or RAM. Add those checks before treating this as complete production observability.

If no webhook is configured, the scripts log that alert delivery was skipped; they do not claim that an alert was sent. A webhook failure is recorded in the journal. The timer and units are templates only and are not installed or enabled by repository CI.

Use a dedicated backup account and directory permissions, encrypt backup archives at rest, copy them off-host, monitor failures and disk space, and retain a recovery copy outside the production machine. Never commit database URIs or credentials.

Before a restore, stop writes or put the application into maintenance mode, verify the archive and target database, and take a fresh backup of the target. Restore into an isolated staging database first whenever possible:

```bash
export MONGODB_URI='mongodb://.../discover-restore-test'
export BACKUP_ARCHIVE='/var/backups/discover/discover-db-YYYYMMDDTHHMMSSZ.archive.gz'
export CONFIRM_RESTORE=YES
bash deploy/backup/discover-restore.sh
```

The MongoDB archive does not contain uploaded images or private verification files; restore the matching `discover-files-*.tar.gz` archive to the configured file-store paths as a separate, carefully reviewed operation. Verify ownership and permissions before starting the application.

## Production deployment checklist

- Run behind HTTPS and a reverse proxy with request-size limits and security headers.
- Set `NODE_ENV=production`, a strong session secret and a restricted MongoDB user scoped to the Discover database.
- Keep payout encryption, Binance Pay and LiveKit credentials only in the backend secret store/environment.
- Keep MongoDB and LiveKit private to their required network paths; do not expose database ports publicly.
- Monitor readiness, process restarts, MongoDB availability, disk space, backup age and backup restore tests.
- Configure log collection and alert on repeated API errors, MongoDB disconnects, payment webhook failures and LiveKit termination failures.
- Test camera/microphone permissions, media connectivity and LiveKit UDP/TCP fallback from separate mobile networks.
- Load-test API, WebSocket and LiveKit capacity before opening public registration.

## Current scaling limitations

The API is designed and verified as a single application process. Some ephemeral controls (Guest creation counters, WebSocket connection maps and Binance certificate caches) are process-local. Multiple API replicas require shared rate-limit/session coordination, a distributed WebSocket fan-out layer and shared certificate-cache strategy. Do not horizontally scale the API until those pieces are designed and load-tested.

The backup scripts and health probes are implementation templates. CI checks TypeScript and production builds; it does not run a live MongoDB restore, verify off-host backup delivery, validate a real Binance Pay merchant webhook, or perform a multi-network LiveKit test. Complete those operational acceptance tests before production launch.
