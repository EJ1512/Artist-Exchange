"use strict";

/**
 * Phase 1 live demo — configuration.
 *
 * API keys are OPTIONAL. With zero keys the demo still runs on REAL data via
 * GDELT (news volume + tone, no key required). Add Spotify + Last.fm keys to
 * layer in real popularity / follower / listener levels.
 *
 * Provide keys either as environment variables:
 *   SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, LASTFM_API_KEY
 * or in a gitignored file phase1-live/secrets.json:
 *   { "spotifyClientId": "...", "spotifyClientSecret": "...", "lastfm": "..." }
 */

const fs = require("fs");
const path = require("path");

function loadSecrets() {
  const keys = {
    spotifyClientId: process.env.SPOTIFY_CLIENT_ID || "",
    spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET || "",
    lastfm: process.env.LASTFM_API_KEY || "",
  };
  try {
    const file = path.join(__dirname, "secrets.json");
    if (fs.existsSync(file)) {
      const s = JSON.parse(fs.readFileSync(file, "utf8"));
      if (s.spotifyClientId) keys.spotifyClientId = s.spotifyClientId;
      if (s.spotifyClientSecret) keys.spotifyClientSecret = s.spotifyClientSecret;
      if (s.lastfm) keys.lastfm = s.lastfm;
    }
  } catch (_) {
    /* ignore malformed secrets file */
  }
  return keys;
}

const artists = [
  {
    id: "drake",
    name: "Drake",
    ticker: "DRKE",
    initials: "D",
    tier: "mega",
    volatility: 0.0016, // per-tick wiggle amplitude; smaller = calmer mega-cap
    spotifyId: "3TVXtAsR1Inumwj472S9r4",
    lastfm: "Drake",
    // GDELT query — narrow "Drake" to the musician to cut noise
    gdeltQuery: '"Drake" (rapper OR album OR tour OR single OR OVO OR music)',
    seed: { monthlyListeners: 80500000, popularity: 96 },
    image: "https://i.scdn.co/image/ab6761610000e5eb4293385d324db8558179afd9",
  },
  {
    id: "travis",
    name: "Travis Scott",
    ticker: "TRVS",
    initials: "T",
    tier: "mega",
    volatility: 0.0019,
    spotifyId: "0Y5tJX1MQlPlqiwlOH1tJY",
    lastfm: "Travis Scott",
    gdeltQuery: '"Travis Scott" (rapper OR Astroworld OR Cactus OR album OR tour OR concert)',
    seed: { monthlyListeners: 60000000, popularity: 92 },
    image: "https://i.scdn.co/image/ab6761610000e5eb9e528993a2820267b97f6aae",
  },
];

module.exports = {
  keys: loadSecrets(),
  artists,
  port: Number(process.env.PORT) || 5055,
  // how often we re-fetch real data (ms). GDELT updates ~every 15 min, so 90s
  // is plenty and stays well under any rate limits.
  dataIntervalMs: 90000,
  // how often the live price ticks toward its data-driven target (ms)
  tickIntervalMs: 1200,
};
