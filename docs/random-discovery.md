# Discover Random Discovery

## Current behavior

- The Randoms page can request a random, complete, active normal-user profile.
- Optional filters are supported for gender, country code, and language.
- The backend always excludes the signed-in account and can exclude previously viewed profile IDs supplied by the client.
- Profile selection uses MongoDB aggregation sampling, rather than selecting from only the newest 100 profiles.
- The client remembers up to 50 profile IDs viewed during the current browser session and asks the server to skip them on later requests.
- Guest access is checked against the Super Admin's Randoms and Profile Viewing permissions.
- Guest profile-view daily limits are enforced server-side.
- Guest accounts are never returned as random public profiles.

## API

- `GET /api/randoms/profile`
- Optional query parameters:
  - `gender=male|female|other`
  - `country=BD` (two- or three-character country code)
  - `language=English`
  - `exclude=id1,id2` (up to 50 MongoDB user IDs)
- A successful response contains one public profile.
- If no eligible profile matches, the API returns 404 and suggests changing filters.

## Not included yet

This is filtered random profile discovery, not a real-time mutual matchmaking queue. Live presence, queue coordination, skip/like mutual matching, matching timeouts, WebSocket pairing, and moderation safeguards require a separate real-time matching module.
