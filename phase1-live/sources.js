"use strict";

/**
 * Real data fetchers — all free.
 *   GDELT   : news article volume + average tone. NO KEY. Always on.
 *   Spotify : popularity (0-100) + followers. Needs free client id/secret.
 *   Last.fm : listeners + playcount. Needs free api key.
 *
 * Everything degrades gracefully: a failed/absent source just contributes a
 * neutral signal so the engine keeps running.
 */

const { clamp } = require("./engine");

// remembers last fetch per artist so we can compute deltas (momentum)
const prev = {};

async function fetchJson(url, opts = {}, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GDELT asks for ≤ 1 request / 5s and sometimes replies with a plain-text rate
 * notice instead of JSON. Retry a few times (with spacing) when that happens.
 */
async function gdeltGet(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    const text = await fetchText(url).catch(() => "");
    if (text && text.includes("limit requests")) {
      await sleep(7000);
      continue;
    }
    try {
      return JSON.parse(text);
    } catch (_) {
      await sleep(1500);
    }
  }
  throw new Error("gdelt unavailable");
}

/**
 * Serialize every GDELT call through a single chain that enforces a 5.5s gap,
 * regardless of how many artists fetch at once.
 */
let gdeltChain = Promise.resolve();
function gdeltFetch(url) {
  const result = gdeltChain.then(() => gdeltGet(url));
  gdeltChain = result.then(() => sleep(5500), () => sleep(5500));
  return result;
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch (_) {
    return "";
  }
}

/**
 * GDELT DOC 2.0 — a single `tonechart` call returns the tone distribution
 * (bins), article counts per bin, and top articles per bin. From one request we
 * derive: total attention (article count), weighted average tone, and headlines.
 */
async function fetchGdelt(artist) {
  const q = encodeURIComponent(artist.gdeltQuery);
  const base = "https://api.gdeltproject.org/api/v2/doc/doc";
  const out = { articles: 0, avgTone: 0, headlines: [] };

  try {
    const j = await gdeltFetch(`${base}?query=${q}&mode=tonechart&timespan=3d&format=json`);
    const bins = j.tonechart || [];
    let n = 0;
    let sum = 0;
    const titles = [];
    for (const b of bins) {
      const c = Number(b.count) || 0;
      n += c;
      sum += c * Number(b.bin);
      for (const t of b.toparts || []) {
        if (t.title) titles.push({ title: t.title, url: t.url || "", domain: domainOf(t.url) });
      }
    }
    out.articles = n;
    out.avgTone = n ? sum / n : 0;
    const seen = new Set();
    out.headlines = titles
      .filter((h) => {
        const k = h.title.trim();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 4);
  } catch (_) {}

  return out;
}

// cache the Spotify app token across calls
let spotifyToken = { value: "", exp: 0 };
async function getSpotifyToken(keys) {
  if (!keys.spotifyClientId || !keys.spotifyClientSecret) return "";
  if (spotifyToken.value && Date.now() < spotifyToken.exp) return spotifyToken.value;
  const basic = Buffer.from(`${keys.spotifyClientId}:${keys.spotifyClientSecret}`).toString("base64");
  const data = await fetchJson("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  spotifyToken = { value: data.access_token, exp: Date.now() + (data.expires_in - 60) * 1000 };
  return spotifyToken.value;
}

async function fetchSpotify(artist, keys) {
  const token = await getSpotifyToken(keys).catch(() => "");
  if (!token) return null;
  try {
    const a = await fetchJson(`https://api.spotify.com/v1/artists/${artist.spotifyId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    // NOTE: Spotify trims popularity/followers/genres for standard apps (2025
    // metadata restriction). We still reliably get the artist image; level +
    // momentum come from Last.fm instead. popularity/followers stay null when absent.
    return {
      popularity: Number.isFinite(a.popularity) ? a.popularity : null,
      followers: a.followers && Number.isFinite(a.followers.total) ? a.followers.total : null,
      image: (a.images && a.images[0] && a.images[0].url) || null,
    };
  } catch (_) {
    return null;
  }
}

async function fetchLastfm(artist, keys) {
  if (!keys.lastfm) return null;
  try {
    const url =
      `https://ws.audioscrobbler.com/2.0/?method=artist.getinfo` +
      `&artist=${encodeURIComponent(artist.lastfm)}&api_key=${keys.lastfm}&format=json`;
    const d = await fetchJson(url);
    const stats = (d.artist && d.artist.stats) || {};
    return { listeners: Number(stats.listeners) || 0, playcount: Number(stats.playcount) || 0 };
  } catch (_) {
    return null;
  }
}

/** Fetch every source for one artist and derive normalized [-1,1] signals. */
async function refreshAllSignals(artist, keys) {
  const [gdelt, spotify, lastfm] = await Promise.all([
    fetchGdelt(artist),
    fetchSpotify(artist, keys),
    fetchLastfm(artist, keys),
  ]);

  // tone: GDELT tone runs roughly -10..+10 → map to [-1,1]
  const toneScore = clamp((gdelt.avgTone || 0) / 6, -1, 1);

  const p = prev[artist.id] || {};

  // attention spike: change in 3-day article count vs the previous fetch
  let volSpike = 0;
  if (Number.isFinite(p.articles) && p.articles > 0) {
    volSpike = clamp((gdelt.articles - p.articles) / Math.max(8, p.articles), -1, 1);
  }

  // deltas vs previous fetch (momentum from levels)
  let popDelta = 0;
  let listenerDelta = 0;
  if (spotify && Number.isFinite(p.popularity)) {
    popDelta = clamp((spotify.popularity - p.popularity) / 5, -1, 1); // ±5 popularity = full
  }
  if (lastfm && Number.isFinite(p.listeners) && p.listeners > 0) {
    listenerDelta = clamp(((lastfm.listeners - p.listeners) / p.listeners) * 200, -1, 1);
  }

  prev[artist.id] = {
    articles: gdelt.articles,
    popularity: spotify ? spotify.popularity : p.popularity,
    listeners: lastfm ? lastfm.listeners : p.listeners,
  };

  return {
    gdelt,
    spotify,
    lastfm,
    derived: { toneScore, volSpike, popDelta, listenerDelta },
    fetchedAt: Date.now(),
  };
}

module.exports = { refreshAllSignals };
