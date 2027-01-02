# Agent program and commission settlement

## Referral attribution

When a new full account registers with an approved Agent referral code, Discover stores the Agent's immutable database reference in the new user's `referredByAgent` field. Later changes to the Agent's public referral code do not change this attribution.

## Automatic commission

Automatic commission is currently accrued only when an Admin/Staff approves a referred user's manual BDT recharge.

- The referred user must have `referredByAgent` set to the Agent.
- The Agent must be approved when the commission ledger entry is first created.
- Commission is calculated in BDT: `floor(recharge amount BDT × Agent commission rate / 100)`.
- A result below ৳1 is not credited.
- Signup reward coins, gifts, withdrawals, rejected recharges and unrelated coin balance changes do not generate Agent commission.
- The commission rate is read at settlement time and stored in the commission ledger entry.
- A unique idempotency key derived from the recharge ID prevents duplicate accrual. Pending ledger entries can be reconciled on retry, even if the Agent is suspended after the initial settlement attempt.
- Agent balance changes and commission ledger records are separate from user coin balances.

If user coins are credited but commission settlement fails, the recharge approval remains pending and the Admin endpoint returns a retryable error. Retrying the same approval reuses the completed coin ledger and reconciles the same commission entry; it does not credit coins twice.

## Admin and Agent views

- Admin can configure commission rate, approve/suspend Agents, make manual BDT adjustments and inspect the commission ledger.
- Approved Agents can view their BDT commission balance and recent commission transactions in the Me page.
- Agent commission payout is not automated. Admin must settle payouts manually until an approved payout provider and compliance process are integrated.

## Accounting note

Commission balance is a BDT amount, not Discover Coins or Diamonds. Manual adjustments must therefore be entered in BDT. Do not convert the balance into withdrawable Coins without a separate approved conversion and payout policy.


## Manual Agent commission payouts

- Admin/Staff with `agents:manage` can record a payout after completing the BDT transfer outside Discover.
- The Admin must provide the whole-BDT amount and the external transaction/reference ID. An optional note is retained in the commission ledger.
- The amount is deducted from the Agent's BDT commission balance and recorded as a negative `agent_payout` ledger entry. Insufficient balances are rejected.
- The endpoint is idempotent; retries with the same key do not deduct the balance twice. The ledger reference is the reconciliation evidence.
- Discover does not send money, validate the external transfer, or integrate with a bank/MFS payout provider. Staff must verify the transfer before recording it.
