# Audio and video calling protocol

## Transport and authentication

Calls use the existing authenticated WebSocket endpoint, `/api/chat`. Send the existing `auth` message first and wait for `ready`. All call events are scoped to the authenticated user and a persisted call ID. Guest accounts are denied.

## Client to server events

- `call:start`: `{ "type":"call:start", "peerId":"<user ObjectId>", "kind":"audio" | "video" }`
- `call:accept`: `{ "type":"call:accept", "callId":"<call ObjectId>" }`
- `call:reject`: `{ "type":"call:reject", "callId":"<call ObjectId>" }`
- `call:cancel`: `{ "type":"call:cancel", "callId":"<call ObjectId>" }`
- `call:signal`: `{ "type":"call:signal", "callId":"<call ObjectId>", "signal": { ...WebRTC description or ICE candidate... } }`
- `call:end`: `{ "type":"call:end", "callId":"<call ObjectId>" }`

## Server to client events

- `call:ringing`: outgoing request created, with `callId`, `peerId`, `kind`, and snapshotted `ratePerMinute`.
- `call:incoming`: incoming request with `callId`, `callerId`, `kind`, and `ratePerMinute`.
- `call:accepted`: call accepted; contains `startedAt` and rate.
- `call:signal`: relayed WebRTC payload, with authenticated `from`.
- `call:finished`: terminal state and settlement summary.
- `call:error`: validation, authorization, or lifecycle error.

## Billing rules currently implemented

- The recipient's audio/video rate is snapshotted when the caller creates the request.
- On end, the server rounds any started minute up to a full minute and charges the caller.
- Charges use a unique `call:<callId>` coin-ledger idempotency key.
- A caller without enough coins cannot complete settlement; the call is marked expired with a settlement error.
- Guest accounts, blocked pairs, self-calls, and concurrent active/ringing calls are rejected.

## Production limitations — not yet complete

This is the backend signalling foundation, not a production-ready calling product. The client still needs a call screen, WebRTC peer connection management, device permission handling, ringing timeout UX, reconnect behaviour, and call history. A STUN/TURN configuration and a reliable TURN relay are required for dependable connectivity across restrictive NATs and mobile networks. Current billing is settled when an end event arrives; disconnect/crash recovery, pre-authorized balance reservation, and automated reconciliation must be implemented and tested before enabling paid calls in production. Do not assume media is encrypted end-to-end by this signalling service.


## Frontend status

The Chat screen now exposes Audio and Video actions for normal accounts, displays incoming-call accept/decline controls, requests microphone/camera permission, relays WebRTC descriptions and ICE candidates, and shows the final billed-minute/coin summary. A public STUN server is currently configured for peer discovery only. No TURN relay is configured, so connections can fail on restrictive NATs, carrier networks, or corporate firewalls. The UI is an initial integration and still requires cross-device browser testing, accessibility review, call recovery, and billing reconciliation before paid production use.
