# Live streaming control plane

## User API

All routes are mounted under `/api/features` and require the normal Discover bearer session.

- `GET /live/rooms` — list active rooms with host information and current viewer-presence count.
- `POST /live/rooms` — create a room using `{ "title": "...", "category": "General" }`; requires the Admin-controlled Guest `liveHosting` permission where applicable and the global Live platform toggle.
- `POST /live/rooms/:id/join` — join as a viewer; rejects blocked host/viewer pairs.
- `POST /live/rooms/:id/heartbeat` — refresh viewer presence.
- `POST /live/rooms/:id/leave` — leave viewer presence.
- `POST /live/rooms/:id/end` — host ends their room.
- `POST /live/rooms/:id/report` — submit a moderation report.

## Admin moderation

The Admin Panel Live Moderation section lists active rooms and pending reports. Staff/Admin with `reports:review` can terminate a room, mark reports reviewed, or dismiss reports. Admin actions are recorded by the existing Admin audit middleware.

## Storage and safeguards

Room, participant presence, and report records are persisted in MongoDB. A host can have only one active room according to the application check. Presence heartbeats refresh every 20 seconds from the client; stale viewer presence is expired during room-list refresh after 90 seconds without a heartbeat. Distributed concurrency locking remains a follow-up hardening task. Viewer access checks the platform Live toggle and block relationships.

## Media provider is not configured

The current module is a room and moderation control plane only. It does not provide live video/audio ingest, encoding, transcoding, playback, recording, chat overlay, or media moderation. API responses deliberately set `mediaAvailable: false`. A production provider or self-hosted media stack must be selected and configured before real broadcasts can start. Provider-specific credentials must stay server-side; never expose ingest secrets or signing keys to browser clients.
