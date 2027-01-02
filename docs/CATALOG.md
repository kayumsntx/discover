# Discover catalog

The Discover catalog is a curated directory of Apps, Websites and Tools. In the first release, only the Super Admin and Staff with explicit catalog permissions can create, edit, publish or hide listings. User-submitted listings are intentionally disabled; a moderated submission workflow can be added later.

## User experience
- Authenticated users can browse published listings, search titles/descriptions/tags, and filter by category.
- Users can save and remove bookmarks, view their saved listings, and submit or update one 1–5 star review per listing.
- Reviews are tied to the authenticated account; users can delete their own review. Guest accounts can browse but cannot bookmark or review.
- Listing destinations and optional images must be HTTP(S) URLs. Listing content is validated on the server.

## Admin permissions
- `catalog:view`: view all listings, including hidden listings.
- `catalog:manage`: create listings, edit title/description/destination, edit listing metadata through the API, and hide/publish entries.
- Staff permissions are enforced by the Admin API, not only by hiding UI controls. Hiding a listing preserves its reviews and bookmarks.

## API
- User: `GET /api/features/catalog?category=all|app|website|tool&q=...`
- User: `GET /api/features/catalog/:id/reviews`
- User: `GET /api/features/catalog/bookmarks`
- User: `PUT|DELETE /api/features/catalog/:id/bookmark`
- User: `PUT|DELETE /api/features/catalog/:id/review`
- Admin: `GET|POST /api/admin/catalog`, `PATCH|DELETE /api/admin/catalog/:id`

Search and browse only return active listings. Reviews and bookmarks have unique listing/user indexes to prevent duplicates. Deleting a listing through the Admin API is a soft hide (active=false), preserving historical engagement data.
