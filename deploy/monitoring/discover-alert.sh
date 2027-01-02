#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

WEBHOOK_URL="${DISCOVER_ALERT_WEBHOOK_URL:-}"
MESSAGE="${1:-Discover operational alert}"
if [[ -z "$WEBHOOK_URL" ]]; then
  echo "Alert not delivered: DISCOVER_ALERT_WEBHOOK_URL is not configured." >&2
  exit 0
fi
if [[ "$WEBHOOK_URL" != https://* ]]; then
  echo "DISCOVER_ALERT_WEBHOOK_URL must use HTTPS" >&2
  exit 2
fi
command -v curl >/dev/null 2>&1 || { echo "curl is required to deliver alerts" >&2; exit 127; }
command -v python3 >/dev/null 2>&1 || { echo "python3 is required to encode the alert payload" >&2; exit 127; }

payload="$(python3 -c 'import json,sys; print(json.dumps({"text": sys.argv[1]}))' "$MESSAGE")"
curl --fail --silent --show-error --max-time 10 \
  -H 'Content-Type: application/json' \
  --data-binary "$payload" "$WEBHOOK_URL" >/dev/null
echo "Discover alert delivered."
