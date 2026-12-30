# discover

A discovery and communication platform for apps, websites, tools, communities and people.

## Modules
- Discover: browse apps, websites, tools and categories.
- Randoms: random discovery and interest-based matching.
- Chat: private and group messaging (planned).
- Wallet: rewards, coins and transaction history (planned).
- Me: profile and settings.
- Live, Admin and Creator Studio are reserved for future phases.

## Development
```bash
npm install
cp backend/.env.example backend/.env
npm run dev
``
Frontend: http://localhost:5173 · API: http://localhost:5000/api/health

Run `npm run check` and `npm run build` before deployment.

## Security principles
Wallet balances must be server-authoritative and backed by an append-only ledger. Payment verification, authorization, validation, rate limits, audit logs and backups are required before production. Do not store secrets in Git.

Communication Tools
