# discover

A discovery and communication platform for apps, websites, tools, communities and people.

## Modules
- Discover: browse apps, websites, tools and categories.
- Randoms: random discovery and interest-based matching.
- Chat: persistent private and group message history in MongoDB, authenticated real-time messaging, and audio/video call controls with WebRTC signalling; production TURN relay and call recovery are still required.
- Wallet: server-authoritative Coin and Diamond ledgers, Daily Rewards, manual BDT recharge review, Binance Pay USDT checkout and verified payment settlement. See [Binance Pay setup](docs/BINANCE-PAY.md).
- Me: profile and settings.
- Live: room lifecycle, viewer presence, Admin moderation, scheduled events and Creator Studio controls are implemented; LiveKit room tokens, browser media connection, reconnect status, camera/microphone controls and Admin viewer removal are implemented; self-hosted server configuration and end-to-end network testing remain required.
- Agents: referral attribution and automatic BDT commission accrual on approved referred-user manual BDT recharges; commission payout is still manual. See [Agent program and commission settlement](docs/AGENTS.md).
- Notifications: persistent in-app notifications for new followers, received gifts and followed creators starting Live events/rooms, with authenticated 15-second refresh and read-state controls; browser push delivery remains future work.
- Admin: platform settings, live moderation and operational controls.

## Development
```bash
npm install
cp backend/.env.example backend/.env
npm run dev
```

Frontend: http://localhost:5173 · API: http://localhost:5000/api/health

Run `npm run check` and `npm run build` before deployment.

## Security principles
Wallet balances must be server-authoritative and backed by an append-only ledger. Payment verification, authorization, validation, rate limits, audit logs and backups are required before production. Do not store secrets in Git.

Communication Tools


## Audio and video calling

The authenticated `/api/chat` WebSocket now supports call lifecycle events and relays WebRTC signalling payloads between the two participants. The caller is charged using the recipient's call rate snapshot when the call ends; the charge is recorded in the coin ledger with a call-specific idempotency key. Guest accounts are not allowed to call.

See [Calling protocol](docs/CALLING.md) for event payloads and current limitations. The call screen and microphone/camera controls are integrated, but production TURN relay, disconnect recovery, billing reconciliation and cross-device testing remain required. Do not enable paid calling in production until those parts are complete.


## Live streaming control plane

Hosts can schedule up to five upcoming events, start a scheduled event within its start window, manage the event schedule from Creator Studio, and toggle their camera/microphone while broadcasting. Admins can review and cancel upcoming events. Scheduled reminders and calendar integrations remain future work.



The Live module supports room creation, active-room discovery, viewer join/leave and heartbeat presence, host room termination, user reports, and Admin/Staff moderation. Room and viewer state is persisted in MongoDB. The current implementation intentionally reports `mediaAvailable: false`: it does not ingest, encode, relay, or play live audio/video. Configure and test a media server/provider (including authenticated ingest/playback credentials, moderation hooks, and network capacity) before enabling actual broadcasting.


## LiveKit self-hosted media

Set `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` in the backend environment to enable actual LiveKit audio/video. See [Live streaming and LiveKit setup](docs/LIVE.md). Never commit the API secret. The frontend uses the official LiveKit browser SDK from jsDelivr.


## Binance Pay crypto recharge\n\nThe Wallet supports server-created Binance Pay USDT orders, signed API requests, verified webhook signatures, server-side order status checks and idempotent Coin credit. Merchant credentials and webhook configuration are required before enabling real payments. See [Binance Pay setup](docs/BINANCE-PAY.md).\n\n## Discover catalog

Browse curated Apps, Websites and Tools, search and filter listings, bookmark favourites and leave reviews. Admin and authorized Staff manage catalog publishing. See [Discover catalog](docs/CATALOG.md).


## Random discovery and matching

Randoms supports optional gender, country and language filters, session-level exclusion of recently viewed profiles, and ranked match suggestions using shared country/language and profile verification signals. Backend matching respects profile visibility, follows, blocks, account eligibility and Guest profile-view limits. Match scores are heuristic suggestions, not compatibility or identity verification claims.


## Production operations

Readiness and liveness probes, graceful API/WebSocket shutdown, Admin runtime diagnostics, and MongoDB/private-file backup and restore scripts are available. See [Production operations](docs/OPERATIONS.md) before deployment; backup scheduling, off-host storage, restore drills and multi-network load tests remain operator responsibilities.
