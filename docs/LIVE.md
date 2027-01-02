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
- `POST /live/rooms/:id/token` — receive a short-lived LiveKit token after platform, Guest permission, room membership and block checks.

## Creator Studio and scheduled events

Full accounts and Guest accounts permitted by the Admin-controlled `liveHosting` permission can schedule up to five upcoming Live events. An event includes a title, category, optional description and scheduled start time.

- `GET /live/events` — list scheduled and currently live events.
- `GET /live/events/mine` — list the signed-in host's event history and upcoming schedule.
- `POST /live/events` — schedule an event with `{ "title": "...", "category": "Music", "description": "...", "scheduledAt": "ISO-8601" }`.
- `POST /live/events/:id/start` — start a scheduled event as a Live room. The host can start 15 minutes before the scheduled time and up to two hours after it.
- `POST /live/events/:id/cancel` — cancel an upcoming event owned by the signed-in host.

Events must be scheduled at least five minutes and no more than 30 days ahead. Events more than two hours past their scheduled start are marked expired when the public event list is refreshed. Ending a room or Admin termination marks its linked event ended. The Admin Live Moderation panel can review upcoming events and cancel scheduled events.

The Creator Studio page shows the host's schedule, upcoming community events and the active room. Hosts can turn their LiveKit camera and microphone on or off while broadcasting. Scheduled-event reminders, calendar integrations, co-host invitations, event chat and attendance analytics are not included yet.

## Admin moderation

The Admin Panel Live Moderation section lists active rooms, pending reports and joined viewers. Staff/Admin with `reports:view` can inspect active viewer presence. Staff/Admin with `reports:review` can remove an active viewer from the LiveKit room, terminate a room, mark reports reviewed, or dismiss reports. Admin actions are recorded by the existing Admin audit middleware.

## Storage and safeguards

Room, participant presence, and report records are persisted in MongoDB. A host can have only one active room according to the application check. Presence heartbeats refresh every 20 seconds from the client; stale viewer presence is expired during room-list refresh after 90 seconds without a heartbeat. Distributed concurrency locking remains a follow-up hardening task. Viewer access checks the platform Live toggle and block relationships.

## Live media availability

Discover now has a LiveKit media integration path. Real audio/video is available only when the backend is configured with valid LiveKit credentials and a reachable self-hosted LiveKit server. Without those settings, Discover continues to provide room and viewer-presence controls but reports `mediaAvailable: false`. Recording, transcoding, chat overlays, automated content moderation and production observability are not included. Provider credentials stay server-side; never expose API secrets or signing keys to browser clients.

## LiveKit media integration

Discover can connect live rooms to a self-hosted LiveKit server when all three backend environment variables are configured:

- `LIVEKIT_URL`: public WebSocket URL, normally `wss://...`.
- `LIVEKIT_API_KEY`: LiveKit API key.
- `LIVEKIT_API_SECRET`: matching secret. Keep this only in the backend environment; never put it in frontend variables or Git.

After configuration, newly created rooms are assigned a LiveKit room name. The authenticated `POST /api/features/live/rooms/:id/token` endpoint issues a 10-minute participant token only to the host or a viewer who has joined the Discover room. Host tokens can publish; viewer tokens can subscribe but cannot publish. Tokens are signed server-side with HS256. Ending a host room requests LiveKit room deletion.

The web client loads the official LiveKit JavaScript UMD SDK from jsDelivr and connects to the configured self-hosted server. The host publishes camera and microphone; viewers subscribe to host tracks. This external SDK script is a browser dependency, while media transport remains between browsers and the configured LiveKit server.

### Repository deployment template

A separate Compose project is provided under `deploy/livekit`; it does not attach to the Discover API or PackBang containers and does not use MongoDB.

1. Copy `deploy/livekit/.env.example` to `deploy/livekit/.env` and replace both credential placeholders with a strong random API key and secret.
2. From `deploy/livekit`, start only this project with `docker compose -p discover-livekit up -d`.
3. Configure the Discover backend with the same `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`, and set `LIVEKIT_URL=wss://live.your-domain.example`.
4. Put a TLS-enabled reverse proxy/load balancer in front of the LiveKit signaling port (7880). Point the DNS name to that endpoint. Forward the media TCP/UDP ports directly to the LiveKit host and allow UDP 50000–60000 plus TCP 7881 through the host firewall.
5. Test from a separate mobile network, not only localhost/LAN.

The template publishes only LiveKit's own signaling and WebRTC media ports. It does not modify existing Compose projects, Nginx configuration, MongoDB, or PackBang services. Do not expose port 7880 publicly without TLS; use the secure `wss://` endpoint in Discover.

### Self-hosted deployment requirements

Run LiveKit as an isolated service with its own configuration, API key/secret and public DNS/TLS. Configure its advertised public IP, UDP media port range, TCP/TLS fallback and firewall/NAT rules according to the official [LiveKit deployment guide](https://docs.livekit.io/transport/self-hosting/deployment/). Do not reuse PackBang's MongoDB, Docker compose project, ports or credentials. Validate UDP reachability and TURN/TLS fallback from mobile networks before public launch.

### Current safeguards and limitations

- Existing Discover room membership, Guest permissions, block checks and Live platform toggle are enforced before issuing a token.
- The Admin Panel can remove a selected viewer from a LiveKit room; the viewer's Discover presence is marked left only after the LiveKit removal succeeds.
- Client UI reports reconnecting/reconnected/disconnected states. The LiveKit SDK manages its normal reconnect attempts; users must rejoin after a terminal disconnect.
- Tokens expire after 10 minutes; request a fresh token after rejoining rather than persisting tokens.
- Ending a room triggers LiveKit room deletion; if the media server is unreachable, Discover reports the termination failure for operator follow-up.
- This is an initial media integration pass. It still needs end-to-end tests on separate devices/networks, mobile browser camera/microphone permission testing, expired-token recovery, moderation verification, capacity/load testing and monitoring before production rollout.
