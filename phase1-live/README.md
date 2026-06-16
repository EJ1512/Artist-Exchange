# ArtEx — Phase 1 live pricing demo

A standalone, dependency-free demo of the pricing engine for **Drake** and **Travis Scott**.
Prices are anchored to **real data** and update live in the browser, styled to match the
ArtEx waitlist page.

## What's real vs. presentational

- **Real:** the price *target* each artist moves toward. It's computed from:
  - **GDELT** — live news article volume + average tone/sentiment (no API key needed)
  - **Spotify** — popularity (0–100) + follower count (optional key)
  - **Last.fm** — listeners + total plays (optional key)
- **Presentational:** the second-by-second wiggle of the line. No free API gives per-second
  artist data, so the price eases toward the real target with a small bounded random walk —
  exactly like the animated chart on the waitlist page, but driven by real signals.

## The model (two layers)

1. **Level** — `engine.levelPrice()` turns absolute size (monthly listeners, Spotify
   popularity) into a listing price. Bigger artists list higher. Same formula for everyone.
2. **Momentum** — `engine.computeFairValue()` blends normalized signals (news tone + volume,
   popularity/listener deltas) into a fair-value return that pushes the price above/below the
   listing level. News attention amplifies the direction set by sentiment.

## Run it

```powershell
node phase1-live/server.js
```

Then open <http://localhost:5055>. It works immediately on GDELT data alone.

## Add free keys for full signals (optional)

Create `phase1-live/secrets.json` (gitignored):

```json
{
  "spotifyClientId": "your_id",
  "spotifyClientSecret": "your_secret",
  "lastfm": "your_lastfm_key"
}
```

- **Spotify** (2 min, free): <https://developer.spotify.com/dashboard> → Create app → copy
  Client ID + Client Secret. No redirect URI needed (we use client-credentials).
- **Last.fm** (2 min, free): <https://www.last.fm/api/account/create> → copy the API key.

Or set env vars instead: `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `LASTFM_API_KEY`.

## Validation goal

Let it run. When Drake or Travis gets real news (a drop, a feature, a controversy), the news
tone/volume shifts and the price target should move with it. That's the whole point of Phase 1:
**does the price move in the right direction when the artist's real-world signal moves?**
