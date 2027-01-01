# Contact OTP verification

Discover supports one-time email and SMS verification for signed-in full user accounts.

## Provider configuration

Set these variables in the backend runtime environment (never commit real credentials):

- `DISCOVER_OTP_SECRET`: long random secret used to hash OTP codes. If omitted, the backend falls back to `SESSION_SECRET`; configure a dedicated value in production.
- Email through Resend: `RESEND_API_KEY` and `DISCOVER_EMAIL_FROM`.
- SMS through Twilio: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER`.

A channel returns HTTP 503 when its provider is not configured or delivery fails. No OTP is returned by the API or written to application logs.

## API

All routes require a normal user Bearer session. Guest accounts are rejected.

- `GET /api/otp/status`: returns the signed-in user's email/phone and verification flags.
- `POST /api/otp/send`: JSON `{"channel":"email"}` or `{"channel":"phone"}`. Codes expire after 10 minutes; resend is limited to once per 60 seconds and five requests per channel per 30 minutes.
- `POST /api/otp/verify`: JSON `{"channel":"email","code":"123456"}`. A code is single-use and allows at most five incorrect attempts.

The first successful verification of either contact grants 20 coins once. Verifying the second contact does not grant another reward. The wallet update uses a per-user idempotency marker and records an `otp_reward` coin transaction.

## Important

The current delivery implementation uses Resend for email and Twilio for SMS. Phone numbers must be supplied in international E.164 format accepted by the configured Twilio account. Provider credentials and sender verification must be completed before live OTP delivery can work. This feature does not yet make OTP mandatory at registration/login; it provides post-registration contact verification.
