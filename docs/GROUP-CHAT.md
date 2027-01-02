# Group chat

Discover group chat supports persistent group conversations for full user accounts.

## Capabilities

- Create a named group and invite up to 49 additional users using their public Discover User IDs (`DC` followed by the 24-character account ID).
- List groups the signed-in user belongs to.
- Open a group and load its latest 100 messages over the authenticated `/api/chat` WebSocket.
- Persist group messages and group membership in MongoDB.
- Add members through the owner-only `POST /api/chat/groups/:id/members` endpoint.
- Deliver new messages to connected group members in real time.
- Enforce group membership on reads, message sends and membership changes.
- Reject Guest accounts, inactive/incomplete accounts, and invitations affected by block relationships.
- Limit groups to 50 members and messages to 2,000 characters; WebSocket message sending is rate-limited.
- Respect the Admin Chat platform switch for the REST API and WebSocket connection.
- Remove a deleted user from groups, delete their group messages, and delete groups they own when their account is deleted.

## API

All endpoints require a signed-in full user account and the Chat platform feature to be enabled.

- `POST /api/chat/groups` — `{ "name": "Group name", "memberIds": ["DC..."] }`
- `GET /api/chat/groups` — list the current user's groups and recent-message summaries.
- `GET /api/chat/groups/:id/messages?limit=50&before=<message-id>` — fetch a page of messages.
- `POST /api/chat/groups/:id/members` — owner adds members with `{ "memberIds": ["DC..."] }`.

## WebSocket events

After authenticating on `/api/chat`:

- Client sends `{ "type": "group:open", "groupId": "<group-id>" }`; server responds with `group:history`.
- Client sends `{ "type": "group:send", "groupId": "<group-id>", "text": "Hello" }`; server persists the message and broadcasts `group:message` to group members.
- Membership changes are broadcast as `group:updated`.

## Current scope and follow-up

The first UI supports group creation, group listing, opening a conversation and real-time text messaging. Member invitations in the UI use public Discover User IDs, and the owner can add members from an open group. Dedicated member removal, leave/delete controls, read receipts, attachments, push notifications and message search are not included yet. Direct messages are also persisted in MongoDB. A direct message remains available until it has been seen, then expires after 24 hours; Guest account messages are deleted when the Guest account expires. Group messages do not currently have automatic retention expiry. Production behavior still requires end-to-end multi-device testing.
