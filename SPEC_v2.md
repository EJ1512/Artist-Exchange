# Artist Stock Trading Platform — Complete Specification

> **Version:** 2.0
> **Date:** May 2026
> **Status:** Pre-funding, ready to build MVP
> **This document is the single source of truth for the entire project.**
> **Changelog from v1.0:** Removed contest/prize pool model (Phase 1). Platform launches directly into continuous buy/sell trading (former Phase 2). All pricing math corrected and extended. Career Growth Index added. Dynamic weight system for sentiment and volume added. Two-layer price model introduced.

---

## Table of Contents

1. [Product Overview](#1-product-overview)
2. [Business Model & Legal Strategy](#2-business-model--legal-strategy)
3. [Pricing Engine — The Core Product](#3-pricing-engine--the-core-product)
4. [Career Growth Index (CGI)](#4-career-growth-index-cgi)
5. [Dynamic Weight System](#5-dynamic-weight-system)
6. [External Data Factors (43 Total)](#6-external-data-factors-43-total)
7. [Mathematics — Normalization & Formulas](#7-mathematics--normalization--formulas)
8. [Manipulation Detection (22 Threats)](#8-manipulation-detection-22-threats)
9. [Circuit Breakers & Safeguards](#9-circuit-breakers--safeguards)
10. [Security Architecture](#10-security-architecture)
11. [API Strategy & Costs](#11-api-strategy--costs)
12. [MVP Scope & Demo Strategy](#12-mvp-scope--demo-strategy)
13. [Tech Stack Recommendations](#13-tech-stack-recommendations)
14. [UI/UX Requirements](#14-uiux-requirements)

---

## 1. Product Overview

### What is this?

A platform where users buy and sell "stocks" of music artists. Stock prices vary based on:

- **Career trajectory (long-term floor)** — the artist's cumulative growth since listing, permanently baked into price
- **Market activity (short-term signal)** — buy/sell pressure on the platform, dynamically weighted
- **External fundamentals (short-term signal)** — streaming growth, sentiment, events, momentum, dynamically weighted

### Core value proposition

People already have convictions about which artists are rising. This platform lets them act on those convictions with real money — and rewards them *permanently* for being early. Someone who discovers an emerging artist and buys early benefits not just from other users buying in, but from the artist's actual career growth over months and years.

### Key differentiators

**Two-layer pricing:** Every stock has a career floor (rises with the artist's real-world growth since listing) and a momentum layer (short-term sentiment and trading signals). Early investors in a genuinely growing artist are always rewarded.

**Dynamic weights:** Sentiment and volume influence on price is not fixed — it scales with how loud and clear the signal actually is. Quiet periods let fundamentals drive the price. Viral moments let sentiment drive it. Unusual volume spikes let market pressure drive it.

**Formula transparency:** The pricing logic is public. Edge comes from interpretation, timing, and music knowledge — not information asymmetry.

---

## 2. Business Model & Legal Strategy

### Legal classification

**Securities-adjacent trading platform** operating under regulatory sandbox. Target: GIFT City, Gujarat (IFSCA regulatory sandbox for fintech). Parallel incorporation in Dubai or Singapore as fallback jurisdiction.

This is continuous real-money buy/sell trading in virtual artist stocks. This requires proper regulatory engagement — do not launch real-money trading without sandbox approval or appropriate jurisdiction.

### Launch sequence

**Phase 1 (MVP / Pre-regulatory approval):** Virtual currency only. Users trade with platform-issued credits, no real money in or out. Validates pricing engine, UX, and engagement. Build the waitlist.

**Phase 2 (Regulatory sandbox approved):** Real-money continuous trading. Users deposit INR, buy/sell artist stocks, withdraw profits. Trading fees are primary revenue.

**Phase 3 (Scale):** Expand jurisdiction by jurisdiction. Explore licensing in UAE, Singapore, EU.

### Phase 1 non-negotiables

Phase 1 is a virtual-credit MVP only. Platform credits are not money, cannot be purchased, cannot be withdrawn, cannot be transferred between users, cannot be redeemed, and cannot be converted into INR or any other currency.

Phase 1 must not include deposits, withdrawals, payment gateways, escrow, real-money balances, real-money KYC, or any promise of monetary return. Real-money trading belongs exclusively to Phase 2 after regulatory approval.

Users must have persistent accounts. A returning login must restore that user's wallet, holdings, portfolio, trade history, and personal Career Return tracking.

Buy and sell orders execute at the latest official dynamic price produced by the pricing engine. Trades update the user's wallet and portfolio immediately, and those trades feed into market pressure for the next pricing run. Phase 1 does not require instant repricing after every trade, although admins may manually trigger repricing for demos.

Phase 1 is a platform-made market. Users buy virtual shares from the platform and sell virtual shares back to the platform. There is no external market cap, no issued share supply, no public float, no bid/ask spread, no order book, no matching engine, no market depth, and no ownership percentage in an artist. The platform does not run out of virtual shares; users may buy any fractional amount they can afford and may sell only the fractional amount they hold.

The platform price is not a real-world artist valuation. It is a platform-defined engine price derived from artist growth signals, market pressure inside the app, dynamic weights, and safeguards. The career floor is a long-term price anchor, not a market-cap floor.

UI and API copy must avoid implying securities ownership. Use "virtual shares", "virtual credits", "platform price", "artist stock", "career floor", and "market pressure". Do not expose market cap, total issued shares, circulating supply, equity, ownership, dividends, or cash value.

### Revenue model

- **Trading fees:** 0.5–1% per trade (both sides)
- **Premium features:** Advanced analytics, real-time alerts, career trajectory reports
- **B2B data product:** Music labels, managers, and A&R teams pay for aggregated artist momentum data — this is an independent revenue line that doesn't depend on user trading volume at all
- **Listing fees (future):** Artist management teams pay for priority listing and analytics dashboards

### Why B2B data is important

The platform accumulates a unique dataset: crowd-sourced conviction signals about artist trajectories, correlated with real streaming and social data. Labels and managers cannot get this anywhere else. This makes the platform viable even if retail trading growth is slow.

---

## 3. Pricing Engine — The Core Product

### Pipeline overview

```
Data Sources → Normalize to 0–100 scores → Dynamic Weight Calculation → 
Weighted Composite → Two-Layer Price Calculation → Safeguards → New Price
```

### The two-layer price model

Every artist's price has two distinct components:

| Layer | Name | What it is | Update frequency |
|-------|------|-----------|-----------------|
| Layer 1 | Career Floor | Baseline price × (1 + CGI). Rises with real career growth since listing. | Weekly |
| Layer 2 | Momentum Adjustment | Short-term composite score moves price around the floor. | Daily (hourly at scale) |

```python
# Layer 1: Career floor (updated weekly)
career_floor = baseline_price * (1 + career_growth_index)

# Layer 2: Momentum signal (updated daily)
# composite is guaranteed 0–100 (see normalization section)
# sensitivity varies by artist size (see sensitivity formula)
momentum_adjustment = career_floor * ((composite - 50) / 50) * sensitivity

# Final price
new_price = career_floor + momentum_adjustment
```

**Why this matters:** Even if an artist's stock gets hammered by a controversy (momentum goes negative), the price snaps back toward the career floor once sentiment normalizes. The floor can only be moved by real career growth. Early believers are structurally protected from short-term noise.

### The five composite scores (momentum layer)

| Score | Base Weight | What it measures |
|-------|------------|-----------------|
| Market pressure | 35% | Buy/sell volume on the platform |
| Listener score | 25% | Streaming growth across platforms |
| Sentiment score | 18% | Social media + news sentiment (NLP) |
| Momentum score | 12% | Rate of change across all metrics |
| Event score | 10% | Releases, tours, awards, collabs |

**These weights are dynamic.** See Section 5 for how they shift based on signal strength.

### Scoring cycle

- **Daily** for MVP (recalculate prices once per day at midnight)
- **Hourly** once liquidity supports it (thousands of daily trades per artist)
- **Real-time** at scale

---

## 4. Career Growth Index (CGI)

### What it is

The CGI is a single number representing how much an artist has grown — across all tracked metrics — since the day they were listed on the platform. It is the foundation of Layer 1 (career floor pricing).

Unlike the momentum composite, which measures week-over-week changes, the CGI measures total cumulative growth from a fixed baseline. It never resets.

### Baseline locking

On listing day, every tracked metric is recorded and locked as the artist's permanent baseline. This baseline never changes.

```python
# Recorded on listing day — immutable
baseline = {
    'monthly_listeners': 480_000,
    'youtube_subscribers': 120_000,
    'instagram_followers': 95_000,
    'monthly_streams':     2_100_000,
    'tiktok_sounds':       3_400,
}
```

**Edge cases:**
- If a data source changes its methodology, a manual rebaseline flag is set, and the CGI delta from that point is calculated from the new methodology's baseline. Historical CGI is preserved.
- If an artist was already very large at listing, their CGI starts high and has less upside — this is correct and intentional, mirroring how blue-chip vs emerging stocks work.
- If an artist declines, CGI goes negative. The career floor drops. Long-term holders lose money. This is honest and correct.

### CGI calculation

```python
import math

def calculate_cgi(baseline, current):
    # Calculate growth ratio for each metric
    # Using log ratio to handle extreme growth symmetrically
    # log(2x) = +0.69, log(0.5x) = -0.69 (equal magnitude for equal proportional change)
    growth_ratios = {}
    for metric in baseline:
        if baseline[metric] > 0:
            growth_ratios[metric] = math.log(current[metric] / baseline[metric])
        else:
            growth_ratios[metric] = 0

    # Weighted average of growth ratios
    cgi_weights = {
        'monthly_listeners':  0.35,
        'monthly_streams':    0.25,
        'youtube_subscribers': 0.15,
        'instagram_followers': 0.15,
        'tiktok_sounds':      0.10,
    }

    cgi = sum(growth_ratios[m] * cgi_weights[m] for m in cgi_weights)
    return cgi

# Example:
# Artist doubles listeners, triples streams, modest social growth
# CGI ≈ 0.35*ln(2) + 0.25*ln(3) + ... ≈ 0.35*0.69 + 0.25*1.10 + ...
# CGI ≈ 0.24 + 0.28 + small amounts ≈ ~0.60
# career_floor = baseline_price * (1 + 0.60) = 1.6x baseline price
```

### Initial price calculation (on listing)

```python
# Power function gives a spread without extreme gaps
# base_price is fixed at ₹1.0 (platform-defined constant)
BASE_PRICE = 1.0
initial_price = BASE_PRICE * (monthly_listeners ** 0.3)

# Examples (base_price = 1.0):
# 50K  listeners → ₹23
# 500K listeners → ₹73
# 5M   listeners → ₹120
# 50M  listeners → ₹365
```

This becomes the baseline_price that the career floor formula uses going forward.

### Discovery bonus: personal CGI tracking

Every user's entry point is recorded. Their personal return is calculated against the CGI at the time of their purchase, not just the current price.

```python
# User buys when CGI = 0.2
# Today CGI = 1.8
# Personal CGI gain = 1.6x career growth captured

user_entry_cgi = 0.20
current_cgi    = 1.80
personal_career_return = current_cgi - user_entry_cgi  # 1.6x
```

This is displayed on portfolio pages as "Career Return" — separate from short-term price P&L. Someone who bought early and held gets credit for the full career arc they rode.

---

## 5. Dynamic Weight System

### Why static weights are wrong

Fixed weights assume sentiment and trading volume are equally informative every day. They are not. On a quiet Wednesday, sentiment data is thin and noisy — it should barely move the price. On the day an artist's album drops and Twitter explodes with clear positive reactions, sentiment should dominate. The dynamic weight system adjusts automatically.

### Volume weight adjustment

Trading volume weight scales with how abnormal today's volume is relative to the artist's own 30-day history.

```python
import math
import numpy as np

def volume_multiplier(today_volume, history_30d):
    avg = np.mean(history_30d)
    std = np.std(history_30d)
    if std == 0:
        return 1.0  # no history yet, no adjustment
    z_score = (today_volume - avg) / std
    # Sigmoid maps z-score to multiplier in range [1.0, 1.8]
    multiplier = 1.0 + (0.8 / (1 + math.exp(-z_score)))
    return multiplier

# Normal day  (z=0)  → multiplier ~1.40
# Quiet day   (z=-2) → multiplier ~1.12
# Spike day   (z=+2) → multiplier ~1.68
```

### Sentiment weight adjustment

Sentiment weight scales with two factors combined: how much people are talking (mention volume) AND how clear/consistent the signal is (polarity confidence). Loud-but-mixed sentiment gets little weight. Clear-and-loud sentiment gets a lot.

```python
def sentiment_multiplier(today_mentions, baseline_mentions, sentiment_polarity):
    # sentiment_polarity: -1.0 to +1.0 from NLP engine
    # mention_multiplier: how relatively loud is today's chatter
    if baseline_mentions == 0:
        mention_mult = 1.0
    else:
        mention_mult = math.log(1 + today_mentions / baseline_mentions)

    # polarity_confidence: how clear is the signal (0 = noise, 1 = clear)
    polarity_confidence = abs(sentiment_polarity)

    multiplier = mention_mult * polarity_confidence
    # Cap at 2.5 to prevent runaway sentiment dominance
    return min(multiplier, 2.5)

# Few mentions + mixed sentiment  → ~0.1 (nearly silent)
# Many mentions + clear sentiment → ~2.0–2.5 (dominant signal)
# Many mentions + split sentiment → ~0.5 (loud but unreliable)
```

### Normalizing all weights to sum to 1.0

After applying multipliers, weights are renormalized. This is mandatory — without it the composite formula loses meaning.

```python
MAX_SINGLE_WEIGHT = {
    'market_pressure': 0.60,
    'sentiment':       0.40,
    'listener':        0.45,
    'momentum':        0.30,
    'event':           0.25,
}

def calculate_dynamic_weights(vol_mult, sent_mult):
    raw = {
        'market_pressure': 0.35 * vol_mult,
        'listener':        0.25 * 1.0,
        'sentiment':       0.18 * sent_mult,
        'momentum':        0.12 * 1.0,
        'event':           0.10 * 1.0,
    }

    # Apply per-factor caps
    for k in MAX_SINGLE_WEIGHT:
        raw[k] = min(raw[k], MAX_SINGLE_WEIGHT[k])

    # Normalize to sum to 1.0
    total = sum(raw.values())
    return {k: v / total for k, v in raw.items()}
```

### Practical examples

| Scenario | Market pressure | Sentiment | Listener | Notes |
|----------|----------------|-----------|----------|-------|
| Normal quiet day | ~33% | ~15% | ~27% | Fundamentals dominate |
| Album drops, streams spike | ~28% | ~30% | ~23% | Sentiment steps up |
| Controversy, Twitter explodes | ~29% | ~33% | ~22% | Clear negative sentiment dominates |
| Huge buy pressure, no news | ~50% | ~10% | ~22% | Volume spike drives price |
| Dead period, nothing happening | ~20% | ~9% | ~35% | Listener data most reliable |

### Liquidity floor interaction

When daily trades for an artist fall below 50, the market pressure base weight drops from 35% to 15% *before* the dynamic multiplier is applied. The multiplier then operates on the reduced base.

```python
base_market_weight = 0.15 if daily_trades < 50 else 0.35
raw['market_pressure'] = base_market_weight * vol_mult
```

This prevents thin-volume manipulation while still allowing genuine volume spikes to have some effect even on low-liquidity artists.

---

## 6. External Data Factors (43 Total)

### Category 1: Streaming & Listener Data (7 factors)

1. **Monthly listeners (absolute count)** — Spotify API, daily
2. **Monthly listener growth rate** — Calculated (week-over-week, month-over-month %), daily
3. **Total streams per track** — Spotify/Apple Music, daily
4. **Cross-platform stream ratio** — Multi-platform comparison, weekly
5. **Listener save-to-stream ratio** — Spotify API, daily (anti-bot metric)
6. **Playlist additions and reach** — Spotify API (editorial vs user playlists), daily
7. **Shazam identifications** — Shazam/Apple, weekly (early discovery signal)

### Category 2: YouTube & Video Performance (5 factors)

8. **Music video view count and velocity** — YouTube Data API, daily for new releases
9. **YouTube subscriber growth** — YouTube Data API, weekly
10. **Like-to-view ratio** — YouTube Data API, daily
11. **YouTube Shorts and TikTok sound usage** — TikTok API/YouTube, daily
12. **TikTok video count using artist's sounds** — TikTok API, daily

### Category 3: Social Media Presence (5 factors)

13. **Instagram followers and engagement rate** — Instagram API, weekly
14. **Twitter/X follower growth and mentions** — X API, daily
15. **Reddit and forum discussion volume** — Reddit API, daily
16. **Google search trends** — Google Trends/pytrends, daily
17. **Wikipedia page views** — Wikimedia API (free, no limits), daily

### Category 4: Sentiment & Public Perception (4 factors)

18. **Social media sentiment score** — NLP engine on tweets/Reddit/YouTube comments, every 6 hours
19. **News sentiment** — News API + NLP, every 6 hours (weighted by publication authority)
20. **Controversy detection** — NLP + keyword flags, hourly during flagged periods
21. **Fan community health score** — Multi-platform NLP on fan communities, daily

### Category 5: Release & Chart Performance (5 factors)

22. **Billboard / chart positions** — Chart APIs/scraping, weekly
23. **First week sales/streams** — Multiple sources, daily during release week
24. **New release detection** — Spotify/Apple Music, every 6 hours
25. **Catalog stream depth** — Spotify API (back catalog vs latest single ratio), weekly
26. **Album/track critic ratings** — Metacritic/AOTY scraping, daily during release window

### Category 6: Live Performance & Touring (5 factors)

27. **Tour announcement and dates** — Bandsintown/Songkick API, daily
28. **Ticket sales velocity and sellout rate** — Ticketmaster/venue APIs, daily during on-sale
29. **Venue size progression** — Songkick/manual, weekly
30. **Festival lineup placements** — Festival scraping, event-driven
31. **Secondary market ticket prices** — StubHub/Viagogo (premium data), daily

### Category 7: Industry & Career Milestones (6 factors)

32. **Record label signing / deal changes** — News API/manual, event-driven
33. **Awards and nominations** — News API/event tracking, event-driven
34. **Collaborations and features** — Spotify/News API, daily
35. **Brand deals and endorsements** — News/social monitoring, event-driven
36. **Sync placements (film/TV/games)** — Tunefind/manual, weekly
37. **Legal and contract issues** — News API/court records, event-driven

### Category 8: Cultural Relevance & Viral Moments (6 factors)

38. **TikTok viral velocity** — TikTok API, every 6 hours
39. **Meme and cultural moment association** — Social monitoring + NLP, daily
40. **Celebrity co-signs and endorsements** — Social monitoring, daily
41. **Spotify Wrapped and year-end list appearances** — Spotify/publications, seasonal (Nov–Jan)
42. **Merch and direct-to-fan sales** — Shopify/artist store APIs, weekly
43. **Genre trend momentum** — Calculated (is the artist's genre rising or falling globally), monthly

---

## 7. Mathematics — Normalization & Formulas

### Critical rule: all sub-scores MUST be 0–100 before the composite

This was a gap in v1.0. Every sub-score pipeline must end with an explicit normalization step that guarantees output in [0, 100]. The composite formula is only valid if this is enforced.

```python
def normalize_to_100(value, expected_min, expected_max):
    """
    Maps any value to [0, 100].
    expected_min and expected_max are empirically calibrated per metric.
    Values outside the range are clipped, not broken.
    """
    clipped = max(expected_min, min(expected_max, value))
    return 100 * (clipped - expected_min) / (expected_max - expected_min)

# Example: listener adjusted_growth typically ranges -0.5 to +2.0
listener_score_0_100 = normalize_to_100(adjusted_growth, -0.5, 2.0)
```

Expected min/max values for each metric must be empirically calibrated using the manual data collection phase and revised quarterly.

### Listener score normalization (corrected from v1.0)

```python
# Step 1: Raw percentage growth
raw_growth = (new_listeners - old_listeners) / old_listeners

# Step 2: Confidence weight (smooth, no tiers)
# Approaches 1.0 as artist gets larger
confidence = 1 - (1 / (1 + listeners / 50_000))

# Step 3: Adjusted growth (still an unbounded real number)
adjusted_growth = raw_growth * confidence

# Step 4: MANDATORY normalization to 0–100
# Calibrated range: typical adjusted_growth spans -0.5 to +2.0
listener_score = normalize_to_100(adjusted_growth, expected_min=-0.5, expected_max=2.0)
```

### Sensitivity multiplier (how volatile the stock is)

```python
# Sigmoid — smooth, no hard tier boundaries
# Emerging artists are volatile, superstars are stable
sensitivity = 0.08 + 0.17 / (1 + math.exp(2 * (math.log10(listeners) - 6)))

# <100K listeners  → sensitivity ~0.22 (volatile)
# ~1M listeners    → sensitivity ~0.15 (moderate)
# >10M listeners   → sensitivity ~0.09 (stable)
```

### Core composite formula (corrected from v1.0)

All inputs are guaranteed 0–100 by the normalization step above.

```python
def calculate_composite(scores, weights):
    """
    scores: dict of {'market_pressure': float, 'listener': float, ...}
            ALL values guaranteed in [0, 100]
    weights: dict from calculate_dynamic_weights() — sum to 1.0
    """
    composite = sum(scores[k] * weights[k] for k in weights)
    # composite is now guaranteed in [0, 100]
    # 50 = neutral, >50 = bullish, <50 = bearish
    return composite

# Price change from momentum layer
# ((composite - 50) / 50) maps composite to [-1, +1]
# sensitivity scales the magnitude
price_change_pct = ((composite - 50) / 50) * sensitivity * 100

# Apply to career floor (not to previous price directly)
momentum_adjustment = career_floor * (price_change_pct / 100)
new_price = career_floor + momentum_adjustment
```

**Why divide by 50, not 100:** This maps composite 0–100 to a [-1, +1] range, making sensitivity directly interpretable as the maximum possible daily move percentage. At sensitivity=0.22, the maximum daily momentum swing is ±22% of the career floor — but the circuit breaker caps this at ±10%.

### Apply same normalization logic to all factors

| Factor | Raw value | Normalization range | Notes |
|--------|-----------|-------------------|-------|
| Listener score | adjusted_growth (real) | [-0.5, 2.0] | Calibrate quarterly |
| YouTube score | % view growth × confidence | [-0.3, 1.5] | Similar to listener |
| Social mentions | log(today/baseline) | [-1.0, 3.0] | Log-compressed |
| Sentiment polarity | NLP score [-1, +1] | [-1.0, 1.0] → remap to [0, 100] | Linear |
| Event score | Binary signals summed | [0, max_possible] | Normalize by max events possible |

### Function choice rationale

| Component | Function | Why |
|-----------|----------|-----|
| Initial price | Power (x^0.3) | Compresses extreme gaps, preserves differentiation |
| CGI | Log ratio | Symmetric for growth/decline, handles order-of-magnitude changes |
| Daily sub-scores | % growth × confidence → normalize | Self-relative, no tier artifacts |
| Sensitivity | Sigmoid | Smooth volatility transition |
| Sentiment volume | Logarithmic | Mention counts follow power law |
| Sentiment polarity | Linear | Already bounded [-1, +1] |
| Dynamic weight multipliers | Sigmoid | Bounded, smooth, interpretable |

---

## 8. Manipulation Detection (22 Threats)

### Category 1: Trading Manipulation

**1. Pump and Dump (CRITICAL — solve before launch)**
- How: Group coordinates to buy together, dumps after spike
- Detect: 10+ accounts buying same stock within 15 min, same cluster selling 24–72h later
- Response: Freeze stock, reverse trades, ban accounts

**2. Wash Trading (CRITICAL — solve before launch)**
- How: One person trades between multiple accounts to fake volume
- Detect: Device fingerprinting, IP clustering, transaction graph loops, KYC (one ID per account)
- Response: Ban all linked accounts, void circular trades

**3. Spoofing / Fake Orders (HIGH)**
- How: Place huge buy order to create false confidence, cancel before execution
- Detect: Cancellation rates >60%, orders cancelled within 30 seconds
- Response: Minimum 60-second order hold time

**4. Front-Running (HIGH)**
- How: Exploit speed advantage to trade before large orders land
- Detect: Accounts consistently buying 1–5 seconds before large orders
- Response: Batch order processing in 10-second windows

**5. Layering (MEDIUM)**
- How: Multiple small orders at increasing prices to fake rising demand
- Detect: 5+ orders on same stock within 2 min at sequential prices
- Response: Rate limit orders (max 3 per stock per 5 min)

### Category 2: Data Source Manipulation

**6. Botted Streams (CRITICAL — solve before launch)**
- How: Buy fake Spotify streams to inflate listener score
- Detect: Cross-reference streams with saves/shares/playlist adds; cross-platform comparison
- Response: Freeze listener score, use rolling averages, flag publicly

**7. Sentiment Bombing (HIGH)**
- How: Flood social media with fake negative comments to crash sentiment score
- Detect: Sentiment velocity anomaly (40-point drop in 2 hours), bot account analysis
- Note: Dynamic weight system provides partial protection — if sentiment is loud but mixed (bot-flooded comments often produce incoherent polarity), polarity_confidence drops, reducing sentiment weight automatically
- Response: Switch to credibility-weighted sentiment, cap sentiment influence

**8. Fake News Injection (HIGH)**
- How: Spread false rumors to move prices
- Detect: Verified source whitelist only, require 3+ independent sources
- Response: 30–60 min delay on unverified news, reverse trades if confirmed fake

**9. Playlist Manipulation (MEDIUM)**
- How: Pay for bot playlist placement to inflate streams
- Detect: Track playlist quality, compare organic vs playlist-driven streams
- Response: Weight organic streams 3× higher than playlist-driven

### Category 3: Account & Identity Fraud

**10. Multi-Accounting / Sybil Attack (CRITICAL — solve before launch)**
- How: Create 50 fake accounts for amplified trading power
- Detect: KYC (one government ID per account), device fingerprinting, behavioral biometrics
- Response: Ban all linked accounts, forfeit balances

**11. Account Takeover (HIGH)**
- How: Hack account, dump portfolio to crash stock, buy from another account
- Detect: New device/location login flags, sudden portfolio liquidation
- Response: Mandatory 2FA, 24h withdrawal lock after password change

**12. Referral / Bonus Abuse (MEDIUM)**
- How: Farm signup bonuses with fake accounts
- Detect: Track bonus-funded trades separately, referral chain analysis
- Response: Bonus profits only (not principal) withdrawable, min trading history for withdrawals

### Category 4: Technical & API Exploits

**13. API Scraping for Speed Advantage (HIGH)**
- How: Bot reads API faster than UI, trades on stale prices
- Detect: Inhuman response times, uniform request timing
- Response: Batch order processing, no fast-feed API, CAPTCHA on rapid actions

**14. Price Oracle Manipulation (CRITICAL — solve before launch)**
- How: Spoof or intercept data feeds to feed fake data to pricing engine
- Detect: Range validation (reject impossible data), cross-validate multiple sources
- Response: Fallback to last known good data, halt affected artists

**15. Race Conditions in Trading Engine (HIGH)**
- How: Exploit timing bugs to double-spend
- Detect: N/A — prevention only
- Response: Atomic transactions, database-level row locking, idempotency keys

### Category 5: Insider & Social Manipulation

**16. Internal Team Trading (CRITICAL — solve before launch)**
- How: Employees trade on insider knowledge of listings/updates
- Detect: Employee accounts flagged, trading blackouts, monthly audits
- Response: Termination + legal action, consider banning employee trading entirely

**17. Influencer Manipulation (HIGH)**
- How: Buy stock, tell 500K followers to buy, sell at spike
- Detect: Monitor social media for stock recommendations, track buy-before-post patterns
- Response: Disclosure requirement, 48h cooling period after public posts

**18. Artist Self-Manipulation (MEDIUM)**
- How: Artist buys own stock, then engineers a viral moment
- Detect: Track artist/management accounts, flag pre-announcement trades
- Response: 7-day holding period, pre-announcement blackouts

**19. Coordinated Community Raiding (HIGH)**
- How: Fan communities (BTS Army, Swifties) mass-buy out of loyalty
- Detect: Buy-side-only volume without fundamental catalyst, 5× volume spike
- Note: Dynamic weight system partially addresses this — a fan-driven volume spike does increase market pressure weight, but the career floor limits how far the price can be pushed above fundamentals
- Response: Daily price cap limits damage, increase fundamentals weight, display warnings

### Category 6: Financial Exploits

**20. Money Laundering (CRITICAL — solve before launch)**
- How: Deposit dirty money, make trades, withdraw "clean" profits
- Detect: KYC/AML, large deposit→immediate withdrawal flags, structuring detection
- Response: Freeze account, file STR with FIU-India, 72h deposit hold

**21. Chargeback Fraud (HIGH)**
- How: Deposit via credit card, withdraw profits, file chargeback on deposit
- Detect: Track chargeback rates, flag cross-account withdrawals
- Response: Withdrawals only to deposit source, 7-day hold for new accounts, prefer UPI

**22. CGI Baseline Manipulation (MEDIUM — new threat in v2.0)**
- How: Artificially inflate metrics at listing to set a high baseline, then let them normalize, creating a false picture of "decline"
- Detect: Flag artists whose metrics drop significantly in the 30 days post-listing; cross-validate listing-day data with 90-day rolling averages
- Response: Use 30-day average (not single-day snapshot) as baseline where possible; flag anomalous listing-day spikes

---

## 9. Circuit Breakers & Safeguards

### Daily price cap: ±10% of career floor

No stock's momentum layer can move the price more than 10% of the career floor in a single day, regardless of composite score. Note: this is now ±10% of the **career floor**, not the previous day's price — this prevents compounding momentum swings from permanently detaching the price from fundamentals.

### Career floor change cap: ±5% per week

The CGI is recalculated weekly, but the career floor can only move by ±5% per weekly update. This prevents a single explosive week of streaming data from creating an unrealistic price spike.

### Intraday damping

Exponential moving average prevents whiplash within a single trading day.

### Liquidity floor

When an artist has <50 daily trades, market pressure base weight drops from 35% to 15%. Prevents thin-volume manipulation.

### New artist cool-down

48-hour observation period after listing before trading opens. Everyone gets equal time to research.

### Anomaly flags

Public warnings displayed on artist stock pages during unusual activity. Users see: "This stock is experiencing unusual trading volume" or "Sentiment signal is unusually strong today."

---

## 10. Security Architecture

### Authentication
- Mandatory 2FA for all accounts from day one
- OAuth 2.0 with short-lived access tokens (15 min) + refresh tokens
- Rate limit: 5 failed login attempts = 30 min lockout
- Invalidate all sessions on password change

### Trading engine security
- Every trade = atomic database transaction
- Database-level row locking on user balances
- Unique idempotency key per trade request
- Single-threaded order queue OR serializable transaction isolation

### Pricing engine isolation
- Runs on separate server from user-facing app
- Accepts only data inputs, outputs only price updates
- No direct API access from outside

### Data encryption
- At rest: AES-256 for all user data
- In transit: TLS 1.3
- Passwords: bcrypt (cost factor 12+)
- KYC data (PAN/Aadhaar): separate encryption key, separate database

### API security
- Trading endpoints: 10 requests/min per user
- Data endpoints: 60 requests/min per user
- JWT tokens with short expiry
- Request signing for tamper protection

### Financial security
- Use Razorpay/Cashfree for escrow — never hold user funds directly
- Withdrawals require re-authentication (password + 2FA)
- 24h cooling period for withdrawals to new bank accounts
- Withdrawals only to same source as deposit
- Manual review for withdrawals >₹50,000
- Immutable audit trail (append-only log of every financial action)

### Infrastructure
- AWS/GCP with VPC isolation
- Database not accessible from public internet
- WAF (Web Application Firewall)
- DDoS protection (Cloudflare free tier for MVP)
- Automated vulnerability scanning in CI/CD

### Compliance (before real-money launch)
- IFSCA regulatory sandbox approval (GIFT City)
- RBI guidelines for payment aggregators
- IT Act data protection
- CERT-IN empaneled security audit

---

## 11. API Strategy & Costs

### Pre-funding: Demo with manual/free data

For the investor demo, no paid APIs needed:

1. **Manually collect data** for 20–30 test artists over 2–3 weeks
   - Spotify pages: note monthly listeners daily
   - YouTube subscriber counts
   - Screenshot social media engagement
2. **Free APIs:**
   - YouTube Data API (10,000 free units/day)
   - Wikipedia pageviews API (completely free)
   - Bandsintown API (free with attribution)
   - Ticketmaster Discovery API (5,000 free calls/day)
   - Google Trends via pytrends (free but fragile)
   - Google News RSS feeds (free)
3. **Free NLP:** VADER sentiment analysis (Python, offline)
4. **Store in Google Sheets or JSON** — pricing engine reads from these

### Post-funding: MVP API stack (~₹24,000/month for 500 artists)

| Source | Cost | What you get |
|--------|------|-------------|
| Spotify Web API | $0 | Listeners, streams, playlists |
| YouTube Data API | $0 | Views, subscribers, likes |
| Wikipedia API | $0 | Page views |
| Bandsintown API | $0 | Tour dates, venues |
| Ticketmaster API | $0 | Events, ticket availability |
| Google Trends (pytrends) | $0 | Search interest |
| NewsMesh | $29/mo | News articles with ML sentiment |
| X/Twitter (third-party) | $49/mo | Mentions, hashtags, followers |
| NLP (VADER + small GPU) | $50/mo | Sentiment scoring |
| Custom scrapers (proxies) | $40/mo | Charts, festivals, Metacritic |
| Infrastructure (AWS/GCP) | $120/mo | Compute, database, storage |
| **TOTAL** | **~$288/mo (~₹24,000)** | |

### Full pipeline (post-revenue: ~₹1,03,000/month)

Add: TikTok data ($300), Instagram ($100), Reddit commercial ($49), SerpApi ($150), upgraded NLP ($150), scaled infra ($200).

---

## 12. MVP Scope & Demo Strategy

### MVP: What to build

1. **Pricing engine** (`/engine/`)
   - Two-layer price model (career floor + momentum)
   - CGI calculation with baseline locking
   - Dynamic weight system (volume + sentiment multipliers)
   - All sub-score normalization to 0–100 (mandatory)
   - Sensitivity sigmoid
   - All circuit breakers (daily cap on momentum, weekly cap on career floor, damping, liquidity floor)
   - Outputs daily price for each artist

2. **Backend API** (`/api/`)
   - User auth (email + password + 2FA)
   - Portfolio management (buy, sell, view holdings)
   - Artist stock pages (price history, factor breakdown, CGI history)
   - Leaderboard (top portfolios by return, with "Career Return" column separate from P&L)
   - Personal CGI tracking per holding (discovery bonus)

3. **Frontend** (`/web/`)
   - Home feed (trending stocks, biggest movers, new listings, biggest career growers)
   - Artist stock page (price chart, career floor overlay, factor scores, dynamic weight display, news feed, trade button)
   - Portfolio view (holdings, P&L, career return, performance chart)
   - Trading interface (buy/sell with quantity)
   - Leaderboard

4. **Data pipeline** (`/pipeline/`)
   - Scripts to pull from each free API
   - Manual data import tool (for demo phase)
   - Normalization and scoring (including 0–100 enforcement)
   - Baseline locking on artist listing
   - Weekly CGI recalculation

### Demo: What to show the investor

- 20–30 artists with 2–4 weeks of real price history
- Live demo: "This artist dropped an album — watch how the listener score spiked, sentiment was strong and clear, so sentiment weight jumped from 18% to 31% automatically, and the price rose 7.4%"
- Show career floor: "This artist has grown 2.3× since we listed them — their price floor has risen 2.3× regardless of short-term noise"
- Show discovery bonus: "This user bought when CGI was 0.1 — they've captured 2.2× of career growth"
- Show dynamic weights changing day to day on the artist page
- Show circuit breakers in action
- Show manipulation detection documentation
- Show B2B data product concept: "Here's what a label would see"

### What to tell the investor

"We've validated the pricing model using manually collected data across 30 artists over 4 weeks. Price movements tracked real-world events accurately. The career floor concept means our platform rewards genuine music knowledge over time — not just trading reflexes. With funding, we automate the data pipeline (~₹24,000/month for MVP) and pursue IFSCA regulatory sandbox approval for real-money trading. The B2B data product is an independent revenue line we can monetize before retail trading is live."

---

## 13. Tech Stack Recommendations

### Frontend
- **Framework:** Next.js (React) or React + Vite
- **Styling:** Tailwind CSS
- **Charts:** Recharts or Chart.js (price charts with career floor overlay)
- **State:** Zustand or React Query
- **Mobile:** Responsive web first, React Native post-MVP

### Backend
- **API:** Python FastAPI (aligns with data science work) or Node.js Express
- **Database:** PostgreSQL (ACID compliance critical for financial transactions)
- **Cache:** Redis (real-time price data, session management)
- **Queue:** Redis Queue or Celery (async data processing)
- **Auth:** JWT + bcrypt + TOTP for 2FA

### Data Pipeline
- **Language:** Python (pandas, numpy, scipy)
- **NLP:** VADER (free, offline) → fine-tuned RoBERTa later
- **Scheduler:** APScheduler or cron jobs
- **Storage:** PostgreSQL for structured data, S3 for raw data dumps

### Infrastructure (MVP)
- **Cloud:** AWS (t3.medium instances) or GCP
- **Database:** AWS RDS PostgreSQL (~$30/mo)
- **Compute:** 2× t3.medium (~$60/mo)
- **Storage:** S3 (~$10/mo)
- **CDN/DDoS:** Cloudflare free tier
- **SSL:** Let's Encrypt (free)
- **CI/CD:** GitHub Actions

### Payments (real-money phase)
- **Gateway:** Razorpay (2% transaction fee, no monthly cost)
- **Escrow:** Razorpay Route (prize pool / balance management)
- **KYC:** Razorpay KYC or Digio

---

## 14. UI/UX Requirements

### Core screens

1. **Home / Discover**
   - Trending stocks (biggest gainers/losers today)
   - Biggest career growers (highest CGI change this week)
   - New listings
   - Genre filters
   - Quick portfolio summary at top

2. **Artist stock page**
   - Price chart with **career floor overlay** (so users can see momentum fluctuating around the long-term floor)
   - Current price + % change (momentum) + CGI change (career)
   - Factor score breakdown with **dynamic weight display** ("Sentiment is driving 31% of the price today — unusually high")
   - Recent news feed
   - Buy/Sell buttons
   - Trading volume with z-score indicator ("2.3× above normal")
   - Anomaly warnings if active

3. **Portfolio**
   - Holdings list with: current value, short-term P&L, **Career Return** (personal CGI captured)
   - Total portfolio value + chart
   - Transaction history
   - Performance vs benchmark (market average)
   - "You discovered [Artist] early — you've captured 1.8× of their career growth"

4. **Trading interface**
   - Simple: Buy X shares at market price
   - Advanced (later): Limit orders, stop-loss
   - Order confirmation with estimated cost
   - Balance display

5. **Leaderboard**
   - Top portfolios by return: two tabs — **Short-term traders** (weekly P&L) and **Long-term believers** (career return)
   - User profiles with public portfolios
   - "Early Believer" badges for users holding artists since low CGI

### Design principles
- Mobile-first
- Dark mode by default
- Minimal, clean UI
- Green for gains, red for losses
- Career floor line on all price charts (distinguishes long-term value from short-term noise)
- Dynamic weight display on artist pages (makes the formula's transparency tangible and educational)

---

## Build Order

Build in this sequence:

1. **Pricing engine** (`/engine/`) — two-layer model, CGI, dynamic weights, normalization, circuit breakers
2. **Data layer** (`/data/`) — manual data import, JSON schema, baseline locking, database models
3. **Backend API** (`/api/`) — auth, portfolio, trading, leaderboard, personal CGI tracking
4. **Frontend** (`/web/`) — artist pages with career floor overlay, portfolio with career return, trading UI
5. **Data pipeline** (`/pipeline/`) — API integrations (free APIs first), normalization enforcement
6. **Admin dashboard** (`/admin/`) — artist management, baseline management, anomaly monitoring

Start with step 1. Get the pricing engine right. Everything else depends on it.

---

*This document should be placed at the root of the project repository as `SPEC.md`. Claude Code can reference it for any implementation question.*
