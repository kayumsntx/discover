# Discover Registration and Referral System

## Registration

- Registration accepts a display name, either an email address or phone number, a password, and a date of birth.
- The backend validates the name, contact value, password length, and real calendar date.
- Registration is restricted to adults aged 18 or older. The age check is performed on the server.
- Email and phone uniqueness are enforced by the User collection's sparse unique indexes.
- A new account receives a permanent Discover public ID derived from its immutable MongoDB ObjectId.
- A permanent 10-character uppercase referral code is generated for each newly registered account.
- The user is signed in after successful registration and is directed to complete their profile.

## Referral rewards

- A new user may optionally submit an existing active normal user's referral code.
- Referral codes are case-insensitive at registration and are normalized to uppercase.
- Invalid, unavailable, malformed, and unknown codes are rejected; the account is not silently registered without the submitted referral.
- Guest accounts cannot act as referrers.
- When a referral is accepted, the new user receives 5 coins and the referrer receives 5 coins.
- The referrer's successful referral count is incremented.
- Reward ledger records use per-user idempotency keys and the user's applied-operation marker to prevent a repeated reward.
- Referral rewards are written as completed coin transactions and are visible in the normal wallet transaction history.

## User referral tools

- The user's own referral code and successful referral count are shown in the profile area.
- Users can copy the code or a referral URL.
- Registration reads the `ref` query parameter to prefill the referral code.

## Current limitations

- Referral rewards currently support normal user accounts only. Agent referral codes, agent commissions, campaign rules, referral fraud review, and Admin referral management are separate follow-up modules.
- Referral rewards are fixed at 5 coins each in this initial implementation and are not yet configurable in Admin.
- Email/phone OTP verification is not part of this registration step and will be implemented with the verification module.
- Password recovery and contact-change verification are not included in this module.

## API

- `POST /api/auth/register`: create an adult user account.
- Request fields: `name`, `email` or `phone`, `password`, `birthday` (`YYYY-MM-DD`), and optional `referralCode`.
- Successful response: session token, public user profile, and whether a referral reward was applied.
