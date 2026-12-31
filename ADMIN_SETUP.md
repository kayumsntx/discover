# Discover Super Admin

The admin interface is served at `/admin`. It uses a separate server-side credential pair and a short-lived opaque session. There is no default or hard-coded admin password.

## Required server environment

Set these only in the private backend environment file (not in Git):

- `DISCOVER_ADMIN_EMAIL`: the Super Admin login email.
- `DISCOVER_ADMIN_PASSWORD`: a long, unique password.

Restart only `discover-backend.service` after setting the values. Do not put real credentials in `.env.example`, source files, commits, or chat messages.

## Current foundation

- Separate Super Admin login and 12-hour server-side session.
- Overview counts for total, active, and banned users.
- User search by display name, email, or phone.
- Temporary bans (1 minute to 365 days), permanent bans, and unban.
- Expired temporary bans are automatically lifted on the user's next authenticated request.
- Existing user API and WebSocket authentication reject suspended accounts.

## Next modules

Advertisement campaigns and verified view rewards, combined coin ledger and pricing, agent referral and top-up commissions, user reports, live suspension, and admin audit history are not yet implemented. The dashboard labels these as planned rather than showing fabricated data.
