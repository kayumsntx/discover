# Random discovery and matching

## User experience
- Random profile selection supports optional gender, country and language filters.
- The client excludes up to 50 recently viewed profiles during the current session.
- Ranked suggestions return up to 12 candidates sampled from the eligible pool.
- Match scores are heuristic: shared country contributes 25 points, shared language 35 points, verified profile status 5 points, with a 35-point baseline. Reasons are returned alongside each candidate.
- Selecting a suggestion opens the normal profile view; follow, message, calls and other actions continue to use their existing permission and policy checks.

## Eligibility and privacy
- Both endpoints require authentication and the Admin-controlled Randoms Guest permission.
- Guest users must also have profileViewing enabled and are charged against their configured daily profile-view limit for results returned.
- Candidate selection excludes the viewer, inactive/incomplete accounts, blocked relationships and recently excluded IDs.
- Private profiles are excluded; followers-only profiles are available only to users who follow the profile owner.
- Gender/country/language filters are validated on the server. Language is escaped before regex matching.
- Scores are not a guarantee of compatibility, safety, identity or online availability.

## API
- `GET /api/randoms/profile?gender=&country=&language=&exclude=` selects one random eligible profile.
- `GET /api/randoms/matches?gender=&country=&language=&exclude=&limit=12` returns ranked suggestions and the sampled candidate count.

The current score uses profile fields already collected by Discover; richer interest/preferences matching can be added after users have explicit interest settings.
