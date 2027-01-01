# Discover Profile Verification

## User submission

- Full user accounts can submit profile verification from Me → Verification Center.
- A submission requires two separate images: an ordinary photo and a live photo.
- Accepted image formats are JPG, PNG, and WebP; each file is limited to 5 MB.
- Guest accounts cannot submit verification requests.
- A user with a pending request cannot submit another request.
- A user whose request was rejected may submit a new pair of photos.
- A verified account cannot submit again through the current user endpoint.

## Private photo storage

- Verification images are stored in `DISCOVER_VERIFICATION_DIR`, defaulting to `/srv/acis-data/discover/verification-private`.
- This directory is separate from the publicly served `DISCOVER_UPLOAD_DIR`.
- Verification image URLs are not exposed in public profiles.
- Admin photo access requires an authenticated Admin/Staff session with `verification:view`.
- The API validates that requested paths remain inside the configured private directory.
- When an account is deleted, its verification photos are also deleted.

## Review workflow

- Admin Panel → Profile verification lists pending requests.
- Reviewers can open the ordinary and live photos through authenticated endpoints.
- Approve sets the user's status to `verified`; the public profile then exposes a verified flag and the frontend displays a Verified badge.
- Reject requires a review note of up to 500 characters.
- A review action can only update a request that is still pending.
- Staff permissions are separated into `verification:view` and `verification:review`; Super Admin can do both.

## API

- `GET /api/verification/status`: retrieve the signed-in user's current status and review note.
- `POST /api/verification/submit`: multipart upload with `ordinaryPhoto` and `livePhoto`.
- `GET /api/admin/verification/requests?status=pending`: list requests; requires `verification:view`.
- `GET /api/admin/verification/:id/photo/:kind`: retrieve `ordinary` or `live` photo; requires `verification:view`.
- `PATCH /api/admin/verification/:id/review`: body `{decision: "verified" | "rejected", note?: string}`; requires `verification:review`.

## Important limitations

- This module provides a human-reviewed photo submission workflow. It does not perform automated face matching, liveness detection, government-ID verification, or anti-spoofing.
- The "live photo" is an image upload in this version, not a live camera capture or video.
- File validation currently checks the uploaded MIME type and size. Production hardening should add file-signature inspection, image decoding/re-encoding, malware scanning, reviewer audit logs, and retention/deletion policy controls.
- Admin review currently uses a status and note. Reviewer identity and timestamps are stored, but a full immutable audit trail is a separate security module.
