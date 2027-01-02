# Binance Pay crypto recharge

Discover supports a Binance Pay merchant checkout for USDT-denominated Coin top-ups. The payment flow is server-authoritative: a browser redirect never credits a wallet.

## Merchant prerequisites

1. Complete Binance Pay Merchant onboarding and obtain an API identity key and secret key.
2. Configure the API identity key and secret only in the backend environment:
   - `BINANCE_PAY_API_KEY`
   - `BINANCE_PAY_SECRET_KEY`
3. Keep the backend clock synchronized with a reliable time source; Binance validates signed request timestamps.
4. Configure the webhook URL in the Binance Pay Merchant Portal as:
   `https://<your-discover-domain>/api/payments/binance/webhook`
   Or set `BINANCE_PAY_WEBHOOK_URL` to that HTTPS URL so it is sent with each order.
5. Ensure the webhook is publicly reachable over HTTPS.

Never put merchant credentials in frontend variables, Git, or browser code.

## Admin configuration

In Admin → Payments, configure:

- Enable Binance Pay (the backend rejects enabling it until both credentials exist).
- Coins per USDT.
- Minimum and maximum USDT order values.
- Allowed payment assets (USDT, USDC, BNB and BTC; actual availability is subject to the merchant account).

The order is denominated in USDT. Binance Pay may accept one of the configured payment assets and handles the conversion according to its merchant checkout. Coin credit is calculated from the USDT order amount and the Admin-configured rate, rounded down to a whole Coin.

## User flow

- A full user account creates a USDT recharge order from Wallet.
- The backend stores an internal order and creates the Binance Pay checkout using the signed v3 Create Order API.
- The user completes payment on Binance's hosted checkout.
- The Wallet page can request a server-side Query Order status refresh.
- A verified Binance Pay webhook or authenticated server-side Query Order result confirms payment and credits the wallet.

## Verification and settlement safeguards

- Outgoing API requests use HMAC-SHA512 signatures over the exact JSON body.
- Incoming webhooks are verified with Binance Pay RSA public certificates. The newer certificate serial/signature headers and Query New Certificate API are preferred; the legacy certificate headers are supported while Binance transitions.
- Certificate lists are cached and refreshed daily; unknown serials are not allowed to trigger unbounded certificate API requests.
- The webhook timestamp is checked and the original raw JSON request body is used for signature verification.
- The merchant trade number, currency and exact USDT amount must match the stored order.
- Coin credit uses a per-order idempotency key and the user's atomic `coinAppliedOps` marker, so duplicate webhook delivery or repeated status checks cannot credit twice.
- Guest accounts cannot create Binance Pay recharge orders.
- Checkout redirect parameters are not proof of payment.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `BINANCE_PAY_API_KEY` | Binance Pay API identity key / certificate serial |
| `BINANCE_PAY_SECRET_KEY` | Binance Pay HMAC secret |
| `BINANCE_PAY_API_HOST` | Optional API host; defaults to `https://bpay.binanceapi.com` |
| `BINANCE_PAY_WEBHOOK_URL` | Optional per-order HTTPS webhook URL |

## Current limitations

This code requires an eligible, approved Binance Pay Merchant account and valid merchant credentials before it can create real orders. CI validates the code but does not make a live payment. Before enabling it in production, configure the webhook, verify Binance certificate retrieval, and complete a low-value end-to-end payment and duplicate-webhook test. Refunds, disputes, chargebacks and fiat settlement reconciliation are not automated by this module.
