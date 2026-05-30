# Delivery Quality Gate

This project should be treated like a production-bound MVP. Do not deliver a change after only checking the happy path.

## Required Mindset

Act like a full product team is accountable for the handoff:

- product checks for misleading financial language
- backend checks persistence, auth, race conditions, and API contracts
- frontend checks visible states and stale UI behavior
- QA tries invalid inputs, permissions, and edge cases
- security checks secrets, sessions, and role boundaries
- release checks startup, tests, and local reproducibility

## Required Verification Before Delivery

Run:

```powershell
node tests/run-tests.js
cmd /c npm test
```

Both must pass before delivery.

## Required Breakage Tests

The automated suite must keep covering:

- anonymous users cannot access protected endpoints
- normal users cannot access admin endpoints
- registration and login persistence
- platform-counterparty buy/sell behavior
- fractional virtual shares
- overspend rejection
- oversell rejection
- negative/invalid share rejection
- duplicate idempotency keys do not duplicate trades
- frozen artists cannot trade
- invalid admin imports fail
- post-trade repricing happens immediately
- auto-pricing timer appends new price records
- dynamic pricing metadata is exposed
- candle OHLC data is valid
- candle volume includes in-app virtual-share trades
- stale seed migration removes old market data
- API/UI do not expose market cap, ownership percentage, issued shares, equity, dividends, or cash value
- static app assets serve correctly
- frontend JavaScript parses successfully

## Manual Smoke Test

After tests pass:

1. Start the app.
2. Log in as `demo@example.com / demo123`.
3. Confirm the app shows 10 artists.
4. Open an artist page.
5. Buy a fractional amount.
6. Confirm the platform price and chart update.
7. Sell part of the holding.
8. Confirm the portfolio and candle volume update.
9. Log in as admin.
10. Freeze an artist and confirm trading is blocked.
11. Reactivate the artist.

## Delivery Rule

If any test or smoke check fails, fix the defect first, then rerun the full verification. Do not hand off with known broken behavior.
