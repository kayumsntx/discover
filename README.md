# discover

A discovery and communication platform for apps, websites, tools, communities and people.

## Modules
- Discover: browse apps, websites, tools and categories.
- Randoms: random discovery and interest-based matching.
- Chat: private messaging and authenticated real-time call signalling; call UI and production media infrastructure are in progress.
- Wallet: rewards, coins and transaction history (planned).
- Me: profile and settings.
- Live, Admin and Creator Studio are reserved for future phases.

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

See [Calling protocol](docs/CALLING.md) for event payloads and current limitations. This backend work does not yet provide the user-facing call screen, microphone/camera controls, TURN relay, or production-grade media delivery. Do not enable calling for production until those parts and billing/recovery tests are complete.
