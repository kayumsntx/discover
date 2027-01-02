# Roadmap

1. Starter and project checks.
2. Authentication, registration and user profiles.
3. Discover listings, categories, search, reviews and bookmarks (curated Admin/Staff publishing, user browse/search, bookmarks and reviews implemented).
4. Random discovery and matching (filtered random profile selection and ranked suggestions using shared country/language and verification signals; backend privacy, block and Guest limits enforced).
5. Realtime private/group chat (persistent MongoDB-backed direct and group messages, read receipts, group membership validation and WebSocket delivery) and near-real-time in-app notifications for follows, received gifts and followed creators going live (15-second authenticated refresh; browser push delivery remains future work).
6. Wallet ledger, rewards and payment integration (Coin/Diamond ledgers, daily rewards, manual BDT recharge review and Binance Pay USDT checkout/verified settlement implemented; merchant onboarding, credentials and live end-to-end validation remain required).
7. Admin and moderation tools.
8. Live streaming infrastructure, Creator Studio and scheduled events (LiveKit room/media integration, creator camera/microphone controls, event scheduling/start/cancel, public upcoming events and Admin event moderation implemented; reminders, co-hosting, event chat and production network validation remain future work).
9. Production hardening, monitoring, backups and scaling (liveness/readiness probes, graceful shutdown, Admin runtime diagnostics, verified MongoDB/private-file backup scripts, daily backup timer template, five-minute readiness/backup-age/checksum monitor and configurable HTTPS webhook alert templates implemented; installation, webhook configuration, encrypted off-host backup delivery, private-file freshness checks, restore drills and multi-instance coordination remain operator tasks/future work).
