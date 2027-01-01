# Discover Guest Account System

## Account lifecycle

- Guest accounts are created through `POST /api/auth/guest` only when Super Admin enables Guest access.
- A Guest has `accountType: "guest"`, no email, phone or password, and is excluded from public profile queries and normal Admin user management.
- The Guest session duration is taken from the current Admin setting. Both the session and the Guest account have an expiry.
- Expired Guest accounts are cleaned up by the backend, including sessions, usage counters, chat data, connected sockets and uploaded profile photos.
- Guests can sign out through `POST /api/auth/logout`, which revokes the current session.
- If Super Admin enables account upgrades, a Guest can convert the account to a normal account with an email or phone and a password. Guest sessions and Guest usage counters are removed during conversion.

## Super Admin settings

The Super Admin-only Admin Panel section **Guest Settings** controls:

- Global Guest account enable/disable.
- Independent capability flags: Discover, Randoms, profile viewing, search, follow, chat, audio calls, video calls, live viewing, live hosting, gifts, coins, profile editing and image uploads.
- Session duration (5–10,080 minutes).
- Profiles per day (0–100,000).
- Messages per minute (0–1,000).
- Messages per day (0–100,000).
- Authenticated requests per minute (1–10,000).
- Upgrade-to-full-account availability.

All Guest permissions default to disabled. Settings are checked by the backend, not trusted from client-side UI state. Changes to global access and permissions are rechecked on API requests and Chat WebSocket events.

## Enforcement currently implemented

- `POST /api/auth/guest`: global enable check and per-IP creation throttling using a hash of the source address.
- Authenticated API requests: global Guest enable check and persistent per-Guest request limits.
- `GET /api/discover/profiles`: Discover permission; search permission for query searches; daily profile limit.
- `GET /api/randoms/profile`: Randoms and profile-viewing permissions; daily profile limit.
- `GET /api/profiles/:id`: profile-viewing permission and daily profile limit. Guest profiles are never returned as public profiles; a normal user can see a Guest profile only inside an existing Guest-started chat.
- `PATCH /api/profile`: profile-editing permission.
- `POST /api/profile/avatar`: both profile-editing and image-upload permissions. Guest avatar URLs must refer to uploaded files.
- Chat WebSocket: Chat permission at handshake and on every event; Guest session expiry and global access are rechecked; persistent per-minute and daily message limits apply.
- `GET /api/wallet`: Guest access is denied so a Guest cannot read or spend a normal user's coin balance.
- Normal Admin user lists, overview counts, coin adjustments, ban/unban and delete operations exclude Guest accounts.

Usage counters are stored in MongoDB with expiry and are not reset by restarting the backend. Daily counters use UTC day boundaries.

## Modules not yet available

The permission switches for Follow, audio/video calls, live viewing/hosting, gifts and Guest coins are prepared for their respective modules. Their core platform services are not yet implemented. They must remain unavailable until those services and their own backend permission checks are added. Guest coins specifically require a separate Guest ledger; normal user coins are never shared with Guest accounts.

## API examples

- Create Guest session: `POST /api/auth/guest`
- Read current account and Guest capabilities: `GET /api/auth/me`
- Upgrade Guest account: `POST /api/auth/guest/upgrade`
- Revoke current session: `POST /api/auth/logout`
- Super Admin settings: `GET /api/admin/guest-settings`, `PUT /api/admin/guest-settings`

All authenticated Guest APIs require the normal Bearer session token. Admin Guest Settings require a Super Admin session; Staff sessions cannot read or change these settings.
