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
- `GET /api/features/follows/:userId/status`, `POST /api/features/follows/:userId`, `DELETE /api/features/follows/:userId` and `GET /api/features/follows?type=followers|following`: follow relationships; Guests need the Follow permission and can follow normal accounts only. A newly created follow sends one in-app notification to the followed account; duplicate follow requests do not create duplicate notifications.
- Admin Reward Management: `GET /api/admin/rewards` and `PUT /api/admin/rewards` configure daily base coins, the 7-day streak bonus, referral signup rewards and first OTP verification rewards. Staff access uses `rewards:view` and `rewards:manage` permissions.
- `GET /api/rewards/daily/status` and `POST /api/rewards/daily/claim`: once-per-UTC-day coin rewards for full accounts. Claims are idempotent; the Admin-configured daily base reward and extra 7-day streak bonus are recorded in the combined coin ledger.
- `GET /api/features/profile-visits`: recent normal-user profile visitors, deduplicated by visitor for 90 days of history; self-views and blocked relationships are excluded. Guest accounts do not appear in the visit history.
- `GET /api/features/notifications` and `PATCH /api/features/notifications/read`: authenticated notification inbox and mark-read support. Notifications are scoped to the signed-in user.
- `GET /api/features/blocks`, `POST /api/features/blocks/:userId` and `DELETE /api/features/blocks/:userId`: block list, block and unblock. Blocking removes follow relationships in both directions.
- `POST /api/features/reports`: submit a report with a validated reason and optional details. A reporter can submit one report for the same user per 24 hours; reports are stored for Admin review.
- Admin: `GET /api/admin/reports?status=open` lists reports; `PATCH /api/admin/reports/:id` updates review status (`reviewing`, `resolved`, `dismissed`) and can apply 24-hour, 7-day or permanent bans. Report review is controlled by `reports:view` and `reports:review` Staff permissions.
- Admin Gift Management: `GET /api/admin/gifts` and `PUT /api/admin/gifts` manage the active virtual gift catalog and coin prices. `GET /api/admin/gifts/settings` and `PUT /api/admin/gifts/settings` configure the percentage of normal-user gift coin value credited to recipients as Diamonds. Staff access uses `gifts:view` and `gifts:manage` permissions.
- `GET /api/features/gifts`, `POST /api/features/gifts/send` and `GET /api/features/gifts/received`: virtual gift catalog, sending and a sender-enriched gift inbox in Me. Gift recipient coin settlement is not enabled; gift costs are debited from the sender only. Sending checks both Gifts and Coins permissions. Gift costs are debited from the sender's own wallet.
- `GET /api/features/wallet`: returns a separate Guest wallet and Guest coin ledger when the Coins permission is enabled. It never reads the normal `coinBalance`.
- `GET /api/admin/guest-users` and `POST /api/admin/guest-wallets/:id/coins`: Super Admin-only Guest account overview and idempotency-protected Guest coin credit/debit.
- Normal Admin user lists, overview counts, coin adjustments, ban/unban and delete operations exclude Guest accounts.

Usage counters are stored in MongoDB with expiry and are not reset by restarting the backend. Daily counters use UTC day boundaries.

## Advertisement management

- Admin can create and manage campaigns with title, body, image URL, HTTP(S) target URL, placement, active state, priority and optional schedule through `GET /api/admin/ads`, `POST /api/admin/ads` and `PATCH /api/admin/ads/:id`. Staff permissions are `ads:view` and `ads:manage`.
- Signed-in users can fetch active scheduled campaigns with `GET /api/features/ads?placement=discover|sidebar|wallet`; impression and click counters use `POST /api/features/ads/:id/impression` and `POST /api/features/ads/:id/click`.
- Campaign billing, targeting and automated ad network integrations are not enabled.

## Audio / video call rate preferences

- Full users can set audio and video per-minute coin rates through `PATCH /api/profile/call-rates`. Rates are whole numbers from 0 to 10,000; defaults are 10 audio and 25 video coins per minute.
- The rates are displayed on profiles, but call signaling, media transport and server-side billing are still pending. The UI does not claim calls are available.

## AI / Virtual / Official account designation

- Admin can create disclosed AI, Virtual and Official accounts through `POST /api/admin/virtual-accounts`, or designate an existing full account as `human`, `ai`, `virtual` or `official` through `PATCH /api/admin/users/:id/account-kind`, using the `users:manage` permission. Non-human designations are visibly labelled in user cards and profiles.
- Created accounts receive an inaccessible random password and a public disclosure label; no login credential is exposed. This is an account-management foundation only. AI conversation providers, automated account activity and autonomous live hosting are not enabled by this metadata.

## User session security

- Full accounts can inspect active sessions through `GET /api/sessions`, revoke an individual session with `DELETE /api/sessions/:id`, or revoke all other sessions with `POST /api/sessions/revoke-others`. The current session can be preserved while signing out other devices.
- Session tokens and token hashes are never returned to the client.

## Admin audit logs

- Admin and Staff write actions are recorded with actor type/ID, method and route, target ID, response status and a small allowlist of safe details. Passwords, tokens and payout account details are not copied into the audit record.
- `GET /api/admin/audit-logs?limit=200` is available to Admin or Staff with the `audit:view` permission.

## Platform module controls

- Admin can enable/disable Discover, Randoms, Chat, Wallet, Live and Customer Support, and can enable global maintenance mode with a custom message.
- `GET /api/platform/config` provides the public client configuration; `GET /api/admin/platform-settings` and `PUT /api/admin/platform-settings` are permission-controlled Admin endpoints. Staff permissions are `platform:view` and `platform:manage`.
- Authenticated APIs enforce disabled modules server-side. Chat WebSocket authentication also checks Chat and maintenance settings. Admin Panel remains available during maintenance mode.

## Manual BDT recharge

- Admin can configure manual BDT recharge enablement, coins-per-BDT conversion, minimum/maximum BDT amounts, accepted methods (bKash/Nagad/bank) and payment instructions. Sender account and transaction reference details are encrypted at rest with `DISCOVER_PAYOUT_ENCRYPTION_KEY` through `GET /api/admin/payments/settings` and `PUT /api/admin/payments/settings`.
- Full users submit payment references through `POST /api/payments/recharges`; Admin reviews through `GET /api/admin/payments/recharges` and `PATCH /api/admin/payments/recharges/:id`. Approval credits Coins through the idempotent wallet ledger; rejection does not credit Coins.
- This is manual proof/reference review only. No payment gateway, webhook or automatic transaction verification is connected. Binance/USDT recharge remains disabled pending compliance review.

## Diamond wallet

- Normal users have a separate Diamond balance and Diamond transaction history in the Wallet. Admin/Staff with `diamonds:adjust` can credit or debit Diamonds with a reason and idempotency key through `PATCH /api/admin/users/:id/diamonds`.
- Diamond balances are not interchangeable with Coins. Automatic Diamond earnings from gifts and creator settlement remain pending until the conversion/share policy is finalized.

## Coin withdrawal

- Admin controls withdrawals through `GET /api/admin/withdrawal-settings`, `PUT /api/admin/withdrawal-settings`, `GET /api/admin/withdrawals` and `PATCH /api/admin/withdrawals/:id`.
- Settings include global enable/disable, minimum/maximum coins, fee percentage, minimum account age, minimum referral count and an optional requirement for Admin-approved profile verification. This is the existing manual profile-verification workflow, not automated face/liveness detection.
- Users use `GET /api/withdrawals/eligibility`, `GET /api/withdrawals` and `POST /api/withdrawals`. Request submission reserves coins; Admin rejection refunds them through the coin ledger. Payout account details are AES-256-GCM encrypted at rest; `DISCOVER_PAYOUT_ENCRYPTION_KEY` must be configured as 64 hexadecimal characters before Admin can enable withdrawals. Admin can approve, reject/refund or mark an approved request paid. Marking paid is a manual record only; no payout provider is connected.

## Agent program

- Full accounts can apply for the Agent program through `GET /api/features/agents/me` and `POST /api/features/agents/apply`. Applications are pending until Admin review.
- Admin Agent Management: `GET /api/admin/agents` and `PATCH /api/admin/agents/:id` approve, reject or suspend agents and configure commission percentage. `POST /api/admin/agents/:id/commission` applies idempotency-protected, reason-required manual commission credits/debits with a separate ledger; agents can view the last 50 commission transactions. Approved agents receive a unique `AG` referral code; registrations using that code are attributed to the agent and increment referral count.
- Automatic Agent commissions are not accrued until eligible paid transactions and payment settlement are implemented. Admin can apply manual, reason-required ledger adjustments; no commission or cash payout is fabricated from signups.

## Customer support

- Users can create support tickets with a subject, category and message, view their ticket history and continue the conversation until a ticket is closed.
- Admin and Staff support queue: `GET /api/admin/support/tickets`, `GET /api/admin/support/tickets/:id/messages`, `POST /api/admin/support/tickets/:id/messages` and `PATCH /api/admin/support/tickets/:id` for replies and status changes. Staff permissions are `support:view`, `support:reply` and `support:manage`.
- Ticket messages are persisted in MongoDB with user/admin/staff sender identity and timestamps.

## Profile privacy

- `GET /api/profile/privacy` and `PATCH /api/profile/privacy` let a full account choose public, followers-only or private profile visibility, and opt out of being recorded in other users' profile-visit history.
- Profile detail and public-ID lookup enforce visibility on the backend. Discover and Randoms include public profiles and profiles followed by the signed-in user. Block relationships prevent profile access. Guest accounts cannot change privacy settings.

## Modules still pending

- Audio/video calling: WebRTC media/signaling, incoming-call workflow, user call rates, server-side per-minute billing, settlement and call history.
- Live streaming: ingest/delivery infrastructure, live rooms, comments/reactions, creator tools, moderation and replay controls. The platform toggle exists, but no streaming service is connected.
- Payment provider integration: BDT recharge, provider callbacks/webhooks, refunds and reconciliation. Binance/USDT recharge remains paused pending legal/compliance confirmation in Bangladesh.
- Automatic Agent commission accrual from eligible paid transactions; the current Agent ledger supports Admin adjustments only.
- Gift recipient Diamond earnings are configurable by Admin as a percentage of normal-user gift coin value; Guest gifts do not generate Diamonds. Cash conversion, creator settlement and payout rules are still pending.
- Automated face/liveness verification; current profile verification is manual Admin review of uploaded ordinary and live photos.
- Automated payout execution; withdrawals are manually approved/rejected/marked paid by Admin and no payout provider is connected.
- Ad billing, campaign targeting and third-party ad network integration; campaign management and basic counters are implemented.
- Real-time push delivery for all notification types and production-scale monitoring/load testing.

Guest coin recharge is not available; only Super Admin can credit or debit a Guest wallet. Normal user coins are never shared with Guest accounts.

## API examples

- Create Guest session: `POST /api/auth/guest`
- Read current account and Guest capabilities: `GET /api/auth/me`
- Upgrade Guest account: `POST /api/auth/guest/upgrade`
- Revoke current session: `POST /api/auth/logout`
- Super Admin settings: `GET /api/admin/guest-settings`, `PUT /api/admin/guest-settings`
- Guest wallet: `GET /api/features/wallet`
- Follow: `GET /api/features/follows`, `GET /api/features/follows/:userId/status`, `POST /api/features/follows/:userId`, `DELETE /api/features/follows/:userId`
- Block and report: `GET /api/features/blocks`, `POST /api/features/blocks/:userId`, `DELETE /api/features/blocks/:userId`, `POST /api/features/reports`
- Gifts: `GET /api/features/gifts`, `POST /api/features/gifts/send`, `GET /api/features/gifts/received`
- Super Admin Guest wallet controls: `GET /api/admin/guest-users`, `POST /api/admin/guest-wallets/:id/coins`

All authenticated Guest APIs require the normal Bearer session token. Admin Guest Settings require a Super Admin session; Staff sessions cannot read or change these settings.
