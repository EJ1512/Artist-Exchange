"use strict";

/**
 * Pricing engine (Phase 1 demo).
 *
 * Two layers, exactly as designed:
 *   1. LEVEL  — absolute size (monthly listeners, popularity) sets the listing
 *               price. Big artists list high. Computed once at startup.
 *   2. MOMENTUM — real-time signals (news tone + volume from GDELT, and any
 *               Spotify/Last.fm deltas) push a "fair value" target above or
 *               below the listing price. The live price eases toward it.
 *
 * The per-tick wiggle is presentational (no free API gives per-second artist
 * data). The TARGET it moves toward is computed from real data.
 */

function clamp(v, a, b) {
  if (!Number.isFinite(v)) return a;
  return Math.max(a, Math.min(b, v));
}

function round(v, p = 2) {
  const m = 10 ** p;
  return Math.round(v * m) / m;
}

/**
 * LEVEL: log-scaled size → a points price. 10k listeners ≈ floor, 100M ≈ ceiling.
 * Popularity (0-100) nudges within the band. Same formula for every artist.
 */
function levelPrice({ monthlyListeners = 1, popularity = 0 }) {
  const sizeScore = clamp((Math.log10(Math.max(1, monthlyListeners)) - 4) / 4, 0, 1);
  const popMult = 0.85 + 0.15 * (clamp(popularity, 0, 100) / 100);
  return round((5 + sizeScore * 50) * popMult, 2);
}

/**
 * LEVEL from Last.fm listeners. Last.fm has its own (smaller) userbase scale —
 * roughly 10k (small) to 10M (mega) listeners — so it gets its own calibration.
 * Real, fetched data drives the listing price instead of a hardcoded seed.
 */
function levelFromLastfm(listeners) {
  const sizeScore = clamp((Math.log10(Math.max(1, listeners)) - 4) / 3, 0, 1); // 10k..10M -> 0..1
  return round(5 + sizeScore * 55, 2);
}

/**
 * MOMENTUM: blend normalized signals (each in [-1, 1]) into a fair-value return.
 * News attention (volume spike) amplifies the direction set by tone.
 */
function computeFairValue(basePrice, d = {}) {
  const tone = clamp(d.toneScore || 0, -1, 1);
  const vol = clamp(d.volSpike || 0, -1, 1);
  const pop = clamp(d.popDelta || 0, -1, 1);
  const lis = clamp(d.listenerDelta || 0, -1, 1);

  const dir = tone === 0 ? 0 : Math.sign(tone);
  const fairReturn =
    0.05 * tone + // news sentiment
    0.025 * (vol * dir) + // attention amplifies the sentiment direction
    0.04 * pop + // Spotify popularity change
    0.05 * lis; // Last.fm listener change

  const capped = clamp(fairReturn, -0.2, 0.2);
  return { fairValue: round(basePrice * (1 + capped), 4), fairReturn: round(capped, 4) };
}

/**
 * Ease the live price toward the data-driven target with a small bounded random
 * walk so the chart looks alive, kept inside a band around the target.
 */
function tick(price, target, volatility) {
  const ease = (target - price) * 0.06;
  const noise = price * volatility * (Math.random() * 2 - 1);
  let p = price + ease + noise;
  const band = target * 0.045;
  p = clamp(p, target - band, target + band);
  return Math.max(0.01, round(p, 4));
}

module.exports = { clamp, round, levelPrice, levelFromLastfm, computeFairValue, tick };
