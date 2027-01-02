# Architecture

- Frontend: React, Vite, TypeScript; responsive and PWA-ready.
- API: Node.js, Express, TypeScript.
- Database: MongoDB with Mongoose.
- Realtime: authenticated WebSocket for persistent direct/group chat and call signalling; LiveKit handles live audio/video transport.
- Deployment: Docker, Nginx and GitHub Actions; readiness probes, graceful shutdown and backup/restore scripts are included.
- Live video: separate media infrastructure and capacity planning; not served by the REST API.

Core collections include users, sessions, profiles, catalog listings, reviews, bookmarks, follows, direct messages, chat groups/messages, Coin and Diamond ledgers, reward claims, payment orders, Binance Pay orders, live rooms/events/participants/reports, gifts, support tickets, notifications and audit logs.
