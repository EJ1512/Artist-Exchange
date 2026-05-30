# Artist Stock Trading Platform - Phase 1 MVP

Phase 1 is a virtual-credit artist stock trading MVP. Users can create accounts, log back in, keep a persistent wallet and portfolio, and buy or sell virtual artist shares directly against the platform at the latest official platform price.

This build is intentionally not a real-money product. It has no deposits, withdrawals, KYC, payment gateway, market cap, public float, order book, or real ownership in artists.

## Quick Start

Requirements:

- Node.js 20 or newer
- A browser

Run the app:

```powershell
node api/server.js
```

Then open:

```text
http://127.0.0.1:3000
```

Demo accounts:

```text
User:  demo@example.com  / demo123
Admin: admin@example.com / admin123
```

Run tests:

```powershell
node tests/run-tests.js
```

Expected result:

```text
All tests passed.
```

## Run On A New Device Locally

Use this when moving the project to another laptop/desktop.

### 1. Install Node.js

Install Node.js 20 or newer:

```text
https://nodejs.org/
```

Check it:

```powershell
node --version
```

You should see version `20` or higher.

### 2. Get The Project Onto The Device

Option A: clone from GitHub after you push it:

```powershell
git clone https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
cd YOUR_REPO_NAME
```

Option B: copy the folder manually:

```text
C:\Users\eeshj\OneDrive\Desktop\therust3.0
```

Copy it to the new device, then open a terminal in that copied folder.

### 3. Install Dependencies

There are currently no external npm dependencies. The app uses built-in Node.js modules and plain HTML/CSS/JS.

You can run it directly:

```powershell
node api/server.js
```

If you prefer npm scripts, this also works:

```powershell
npm start
```

If PowerShell blocks `npm`, use:

```powershell
cmd /c npm start
```

### 4. Open The Local Website

Open:

```text
http://127.0.0.1:3000
```

Demo login:

```text
demo@example.com / demo123
```

Admin login:

```text
admin@example.com / admin123
```

### 5. Confirm Live Pricing Is Running

Open this URL:

```text
http://127.0.0.1:3000/api/artists
```

You should see:

```json
{
  "pricing": {
    "mode": "live_dynamic",
    "auto_pricing_interval_ms": 30000
  }
}
```

That means the server reprices automatically every 30 seconds. Trades also reprice the traded artist immediately.

### 6. Run The Full QA Gate

Run:

```powershell
node tests/run-tests.js
```

And:

```powershell
cmd /c npm test
```

Both should print:

```text
All tests passed.
```

### 7. Reset Local Runtime State If Needed

The app stores local users, sessions, portfolios, trades, and generated price history in:

```text
data/app_state.json
```

To reset the local device back to seed data:

```powershell
Remove-Item data\app_state.json
node api/server.js
```

The server will recreate:

- the 10 current artists
- demo user
- admin user
- fresh wallets
- fresh price history

### 8. Change The Port If 3000 Is Busy

PowerShell:

```powershell
$env:PORT=4000
node api/server.js
```

Then open:

```text
http://127.0.0.1:4000
```

### 9. Tune Live Pricing Locally

Default:

```text
30 seconds
```

Run pricing every 5 seconds:

```powershell
$env:AUTO_PRICING_INTERVAL_MS=5000
node api/server.js
```

Disable background repricing, useful for deterministic debugging:

```powershell
$env:DISABLE_AUTO_PRICING=1
node api/server.js
```

### 10. Common Troubleshooting

If the browser shows old UI:

```text
Press Ctrl + F5
```

If the old artist list appears:

```powershell
Remove-Item data\app_state.json
node api/server.js
```

If `npm` is blocked in PowerShell:

```powershell
cmd /c npm test
cmd /c npm start
```

If port `3000` is already used:

```powershell
$env:PORT=4000
node api/server.js
```

If tests leave temporary files, they are ignored by git:

```text
data/test_state*.json
data/migration_state*.json
data/static_state*.json
data/auto_timer_state*.json
```

## What Has Been Built

The MVP includes:

- Persistent user accounts with password hashing.
- Login/logout sessions.
- Virtual-credit wallet per user.
- Persistent portfolios and holdings.
- Buy and sell trading with virtual shares.
- Platform-made market rules: users buy from the platform and sell back to the platform.
- Dynamic pricing engine with career floor, CGI, momentum adjustment, factor scores, dynamic weights, and circuit breakers.
- Artist pages with price explanation, factor scores, dynamic weights, career floor, and trading controls.
- Lightweight candlestick chart with career-floor overlay and virtual-share volume bars.
- Portfolio view with holdings, average cost, current platform value, P&L, Career Return, and trade history.
- Leaderboard.
- Admin tools for manual metrics import, repricing, and artist freeze/activate controls.
- Automated tests for core pricing and trading flows.

## Important Product Rules

### Phase 1 Is Virtual Credits Only

Phase 1 uses platform-issued virtual credits.

Virtual credits:

- are not money
- cannot be purchased
- cannot be withdrawn
- cannot be transferred between users
- cannot be redeemed
- cannot be converted into INR, USD, or any other currency

There are no deposits, withdrawals, payment gateways, escrow flows, or real-money balances in this MVP.

### The Platform Is The Market Maker

Users do not trade with each other. There is no order book.

When a user buys:

```text
cost = virtual shares * current platform price
```

- the user's virtual-credit balance decreases
- the user's virtual shares increase
- the platform records the trade
- buy pressure affects future price calculations

When a user sells:

```text
proceeds = virtual shares * current platform price
```

- the user's virtual-credit balance increases
- the user's virtual shares decrease
- the platform records the trade
- sell pressure affects future price calculations

The platform does not run out of virtual shares. Users can buy any fractional amount they can afford and sell only the amount they already hold.

### No Real Market Cap

This app intentionally does not use:

- real market cap
- shares outstanding
- public float
- ownership percentage
- bid/ask spread
- external liquidity
- real-world artist valuation
- dividends
- equity

The displayed price is a platform-defined engine price. It is not an external financial market price.

## Pricing Engine

The pricing engine lives in:

```text
engine/pricing.js
```

The basic model is:

```text
final platform price = career floor + momentum adjustment
```

### Career Floor

The career floor is the long-term platform price anchor.

Each artist has baseline metrics recorded at listing time:

- monthly listeners
- monthly streams
- YouTube subscribers
- Instagram followers
- TikTok sounds

The engine compares current metrics against the baseline using CGI, or Career Growth Index.

If an artist grows over time, CGI rises and the career floor rises. If the artist declines, CGI can fall.

The career floor is not a valuation floor or market-cap floor. It is only a long-term platform price anchor.

### Momentum Adjustment

Momentum is the short-term movement around the career floor.

The engine scores five factors:

- `market_pressure`
- `listener`
- `sentiment`
- `momentum`
- `event`

Each factor is normalized to a score between `0` and `100`.

```text
50 = neutral
above 50 = bullish
below 50 = bearish
```

Missing or weak data is treated safely. It should not crash the engine or blindly pump/crash prices.

### Dynamic Weights

The engine adjusts factor weights based on signal strength and trust.

It considers:

- buy/sell volume
- volume abnormality
- sentiment strength
- confidence
- freshness
- source reliability
- manipulation risk
- liquidity level

All dynamic weights are normalized so they sum to `1.0`.

### Circuit Breakers

The engine includes safety brakes:

- daily momentum cap of plus/minus `10%` of career floor
- weekly career floor cap of plus/minus `5%`
- minimum valid price
- low-liquidity market-pressure reduction
- anomaly flags

These are designed to keep the virtual market from moving wildly from thin or suspicious activity.

## Candlestick Chart

The artist page includes a lightweight custom canvas candle chart.

It displays:

- OHLC candles from official platform price history
- career-floor overlay
- in-app virtual-share volume bars

The candle data is generated by the backend endpoint:

```text
GET /api/artists/{artist_id}/candles?interval=1D
```

Response shape:

```json
{
  "artist_id": "artist_001",
  "interval": "1D",
  "candles": [
    {
      "time": "2026-05-29",
      "open": 74.15,
      "high": 74.15,
      "low": 74.15,
      "close": 74.15,
      "volume": 0,
      "career_floor": 72.82
    }
  ]
}
```

The candles are not external financial-market candles. They represent the platform's own official engine price history.

## Backend API

The backend is a dependency-free Node HTTP server:

```text
api/server.js
```

Core endpoints:

```text
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout

GET  /api/me
GET  /api/artists
GET  /api/artists/{artist_id}
GET  /api/artists/{artist_id}/candles?interval=1D
GET  /api/portfolio
GET  /api/leaderboard

POST /api/trades/buy
POST /api/trades/sell

POST /api/admin/pricing/run
POST /api/admin/artists
POST /api/admin/import/manual-metrics
POST /api/admin/artists/{artist_id}/freeze
```

Trading endpoints require authentication.

Admin endpoints require an admin user.

## Data Persistence

The MVP uses JSON persistence so it can run immediately without database setup.

Runtime state is stored in:

```text
data/app_state.json
```

This file contains local demo state such as users, password hashes, session tokens, wallets, holdings, trades, artists, and price history.

Do not commit real runtime state to GitHub.

The seed artist data lives in:

```text
data/demo_artists.json
```

Tests use a temporary state file:

```text
data/test_state.json
```

## Frontend

The frontend is plain HTML, CSS, and JavaScript:

```text
web/index.html
web/styles.css
web/app.js
```

No build step is required.

Screens included:

- login/register
- home dashboard
- artist list
- artist detail page
- trading controls
- portfolio
- leaderboard
- admin controls

The UI uses dark mode by default and avoids real-money or ownership language.

## Tests

Tests live in:

```text
tests/run-tests.js
```

The tests verify:

- score normalization
- dynamic weights sum to `1.0`
- price caps
- user registration
- protected endpoints reject anonymous users
- admin endpoints reject normal users
- unknown artists return `404`
- invalid candle intervals safely fall back to `1D`
- login persistence
- buy flow
- duplicate idempotency keys do not double-buy
- fractional virtual-share buys and sells
- overspend rejection
- sell rejection when user lacks shares
- frozen artists cannot trade
- invalid admin metric imports fail
- platform-counterparty trading
- candle endpoint validity
- candle volume includes virtual shares traded
- admin repricing
- post-trade repricing happens immediately
- auto-pricing timer appends live price records
- API does not expose market-cap-style fields
- stale seeded market data migrates to the current 10-artist market
- parallel buy stress does not create negative balances or excess portfolio value
- static frontend assets serve successfully
- frontend JavaScript parses successfully

## Delivery Quality Gate

Before handing off any product change, run the full test suite and intentionally exercise failure paths, not only the happy path.

Minimum checks for future changes:

- Auth boundary checks: anonymous users cannot access portfolios or trading.
- Role checks: normal users cannot use admin endpoints.
- Trading checks: overspend, oversell, negative shares, fractional shares, duplicate idempotency keys, and parallel buy stress.
- Live pricing checks: post-trade repricing, timer repricing, UI polling, and candle updates.
- Pricing checks: scores stay `0-100`, dynamic weights sum to `1.0`, circuit breakers stay active.
- Market model checks: users buy from and sell to the platform; no order book, market cap, ownership percentage, or issued share supply appears in API/UI.
- Chart checks: candle OHLC is valid and candle volume reflects in-app virtual shares traded.
- Migration checks: stale seeded market data is rebuilt when seed version changes.

Run:

```powershell
node tests/run-tests.js
```

## Project Structure

```text
.
├── api/
│   └── server.js
├── data/
│   ├── demo_artists.json
│   └── app_state.json        # local runtime state, ignored by git
├── engine/
│   └── pricing.js
├── tests/
│   └── run-tests.js
├── web/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── SPEC_v2.md
├── package.json
└── README.md
```

## Current Limitations

This is a Phase 1 MVP, so it intentionally does not include:

- real money
- deposits
- withdrawals
- KYC
- payment gateways
- real-time external streaming APIs
- PostgreSQL
- Redis
- production auth hardening
- production deployment config
- real regulatory compliance workflows

The current artist metrics are seeded/demo metrics. The planned next major upgrade is to replace simulated artist metrics with live public data from no-key sources such as Wikimedia pageviews, MusicBrainz, iTunes Search, and RSS/news feeds.

## How To Push This Project To GitHub

Git is not currently available on PATH in this terminal. Install Git first or use GitHub Desktop.

### Option A: Push With Git CLI

1. Install Git:

```text
https://git-scm.com/downloads
```

2. Open a new terminal in this project folder:

```powershell
cd C:\Users\eeshj\OneDrive\Desktop\therust3.0
```

3. Initialize Git:

```powershell
git init
```

4. Check files:

```powershell
git status
```

5. Add files:

```powershell
git add .
```

6. Commit:

```powershell
git commit -m "Initial Phase 1 artist trading MVP"
```

7. Create an empty GitHub repository in your browser.

Do not initialize it with a README if you already have this README locally.

8. Connect the remote:

```powershell
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
```

9. Rename the branch to `main`:

```powershell
git branch -M main
```

10. Push:

```powershell
git push -u origin main
```

### Option B: Push With GitHub Desktop

1. Install GitHub Desktop.
2. Choose `File -> Add local repository`.
3. Select:

```text
C:\Users\eeshj\OneDrive\Desktop\therust3.0
```

4. If asked, create a Git repository.
5. Review changed files.
6. Commit with a message like:

```text
Initial Phase 1 artist trading MVP
```

7. Click `Publish repository`.
8. Keep the repo private if you do not want others to see the MVP yet.

## Before Publishing Publicly

Before making the repository public:

- Make sure `data/app_state.json` is not committed.
- Make sure there are no real secrets or API keys.
- Replace demo credentials if needed.
- Review `SPEC_v2.md` for business/legal claims.
- Keep Phase 1 language clear: virtual credits only, no real money.

## Useful Commands

Start app:

```powershell
node api/server.js
```

Run tests:

```powershell
node tests/run-tests.js
```

Reset local runtime state:

```powershell
Remove-Item data\app_state.json
node api/server.js
```

After reset, the default demo accounts are recreated.
