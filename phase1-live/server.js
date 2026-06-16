"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const config = require("./config");
const engine = require("./engine");
const { refreshAllSignals } = require("./sources");

const PUBLIC = path.join(__dirname, "public");
const clients = new Set();

// ---- state -----------------------------------------------------------------
const state = { artists: {}, startedAt: Date.now(), keysActive: keyStatus() };

function keyStatus() {
  const k = config.keys;
  return {
    gdelt: true, // always on, no key
    spotify: Boolean(k.spotifyClientId && k.spotifyClientSecret),
    lastfm: Boolean(k.lastfm),
  };
}

function initState() {
  for (const a of config.artists) {
    const basePrice = engine.levelPrice(a.seed);
    const history = [];
    const now = Date.now();
    // pre-seed ~60 points so the chart isn't empty on first paint
    let p = basePrice;
    for (let i = 60; i >= 0; i--) {
      p = engine.tick(p, basePrice, a.volatility);
      history.push({ t: now - i * config.tickIntervalMs, price: p });
    }
    state.artists[a.id] = {
      id: a.id,
      name: a.name,
      ticker: a.ticker,
      initials: a.initials,
      image: a.image,
      tier: a.tier,
      basePrice,
      open: basePrice,
      price: p,
      target: basePrice,
      fairReturn: 0,
      history,
      signals: null,
      headlines: [],
    };
  }
}

// ---- live tick loop --------------------------------------------------------
function tickLoop() {
  for (const a of config.artists) {
    const art = state.artists[a.id];
    art.price = engine.tick(art.price, art.target, a.volatility);
    art.history.push({ t: Date.now(), price: art.price });
    if (art.history.length > 160) art.history.shift();
  }
  broadcast("tick", lightTick());
}

// ---- data loop (real fetch) ------------------------------------------------
async function dataLoop() {
  for (const a of config.artists) {
    try {
      const sig = await refreshAllSignals(a, config.keys);
      const art = state.artists[a.id];
      art.signals = sig;
      art.updatedAt = Date.now();
      art.headlines = sig.gdelt.headlines;
      if (sig.spotify && sig.spotify.image) art.image = sig.spotify.image;
      // level is driven by real Last.fm listeners; fall back to the seed level
      let basePrice = art.basePrice;
      if (sig.lastfm && sig.lastfm.listeners > 0) {
        basePrice = engine.levelFromLastfm(sig.lastfm.listeners);
        art.basePrice = basePrice;
        // first time we have a real level, reset the session open to it so the
        // % change reflects real movement, not the seed→real level correction
        if (!art.leveled) {
          art.open = basePrice;
          art.leveled = true;
        }
      }
      const fv = engine.computeFairValue(basePrice, sig.derived);
      art.target = fv.fairValue;
      art.fairReturn = fv.fairReturn;
    } catch (e) {
      console.error(`[data] ${a.name}:`, e.message);
    }
  }
  broadcast("signals", lightSignals());
  const t = Object.values(state.artists)
    .map((a) => `${a.ticker} ${a.price.toFixed(2)} (tgt ${a.target.toFixed(2)})`)
    .join("  |  ");
  console.log(`[data] refreshed  ${t}`);
}

// ---- payloads --------------------------------------------------------------
function pct(a) {
  return a.open > 0 ? ((a.price - a.open) / a.open) * 100 : 0;
}
function lightTick() {
  const out = {};
  for (const a of Object.values(state.artists)) {
    out[a.id] = { price: round(a.price), change: round(pct(a), 2), t: Date.now() };
  }
  return out;
}
function lightSignals() {
  const out = {};
  for (const a of Object.values(state.artists)) {
    const s = a.signals || {};
    out[a.id] = {
      target: round(a.target),
      fairReturn: a.fairReturn,
      basePrice: a.basePrice,
      updatedAt: a.updatedAt || null,
      headlines: a.headlines,
      gdelt: s.gdelt
        ? { articles: s.gdelt.articles, avgTone: round(s.gdelt.avgTone, 2) }
        : null,
      spotify: s.spotify || null,
      lastfm: s.lastfm || null,
      derived: s.derived || null,
      image: a.image,
    };
  }
  return out;
}
function snapshot() {
  return {
    keysActive: state.keysActive,
    tickMs: config.tickIntervalMs,
    artists: Object.values(state.artists).map((a) => ({
      id: a.id,
      name: a.name,
      ticker: a.ticker,
      initials: a.initials,
      image: a.image,
      tier: a.tier,
      price: round(a.price),
      open: a.open,
      change: round(pct(a), 2),
      target: round(a.target),
      basePrice: a.basePrice,
      history: a.history.map((h) => round(h.price, 4)),
      headlines: a.headlines,
      signals: a.signals ? lightSignals()[a.id] : null,
    })),
  };
}
function round(v, p = 2) {
  const m = 10 ** p;
  return Math.round(v * m) / m;
}

// ---- SSE -------------------------------------------------------------------
function broadcast(event, data) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    try {
      res.write(frame);
    } catch (_) {
      clients.delete(res);
    }
  }
}

// ---- static + routes -------------------------------------------------------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

function serveStatic(req, res) {
  let rel = decodeURIComponent(req.url.split("?")[0]);
  if (rel === "/") rel = "/index.html";
  const file = path.join(PUBLIC, path.normalize(rel));
  if (!file.startsWith(PUBLIC)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404).end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];

  if (url === "/api/snapshot") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(snapshot()));
    return;
  }

  if (url === "/api/stream") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot())}\n\n`);
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

  serveStatic(req, res);
});

// ---- boot ------------------------------------------------------------------
initState();
server.listen(config.port, () => {
  const k = state.keysActive;
  console.log("");
  console.log("  ArtEx — Phase 1 live pricing demo");
  console.log(`  →  http://localhost:${config.port}`);
  console.log(
    `  data sources: GDELT ✓   Spotify ${k.spotify ? "✓" : "—"}   Last.fm ${k.lastfm ? "✓" : "—"}`
  );
  if (!k.spotify || !k.lastfm) {
    console.log("  (add free Spotify/Last.fm keys in phase1-live/secrets.json for full levels — see README)");
  }
  console.log("");
  dataLoop(); // first real fetch immediately
  setInterval(dataLoop, config.dataIntervalMs);
  setInterval(tickLoop, config.tickIntervalMs);
});
