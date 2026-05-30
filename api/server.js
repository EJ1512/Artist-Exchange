"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");
const {
  initialPrice,
  calculatePrice,
  calculateCgi,
} = require("../engine/pricing");

const PORT = Number(process.env.PORT || 3000);
const ROOT = path.resolve(__dirname, "..");
const STATE_PATH = process.env.STATE_PATH || path.join(ROOT, "data", "app_state.json");
const DEMO_ARTISTS_PATH = path.join(ROOT, "data", "demo_artists.json");
const WEB_ROOT = path.join(ROOT, "web");
const STARTING_BALANCE = 10000;
const ARTIST_SEED_VERSION = "real-10-v1";
const AUTO_PRICING_INTERVAL_MS = Number(process.env.AUTO_PRICING_INTERVAL_MS || 30000);
const DISABLE_AUTO_PRICING = process.env.DISABLE_AUTO_PRICING === "1";
let stateCache = null;
let lastAutoPricingRun = null;

function id(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

function nowIso() {
  return new Date().toISOString();
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
  return { salt, hash };
}

function verifyPassword(password, user) {
  const result = hashPassword(password, user.password_salt);
  return crypto.timingSafeEqual(Buffer.from(result.hash, "hex"), Buffer.from(user.password_hash, "hex"));
}

function loadJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function saveState(state) {
  stateCache = state;
  fs.writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
}

function makeUser(email, password, role = "user") {
  const passwordParts = hashPassword(password);
  return {
    id: id("user"),
    email: email.toLowerCase(),
    password_salt: passwordParts.salt,
    password_hash: passwordParts.hash,
    role,
    created_at: nowIso(),
  };
}

function buildMetricsForDay(seed, dayIndex, totalDays) {
  const progress = dayIndex / Math.max(1, totalDays - 1);
  const wave = Math.sin(dayIndex / 2.7) * 0.035;
  const current = {};
  const previous = {};
  for (const key of Object.keys(seed.baseline)) {
    const start = seed.baseline[key];
    const end = seed.current[key];
    const prevProgress = Math.max(0, (dayIndex - 1) / Math.max(1, totalDays - 1));
    current[key] = Math.max(1, Math.round(start + (end - start) * progress * (1 + wave)));
    previous[key] = Math.max(1, Math.round(start + (end - start) * prevProgress));
  }
  const releaseBoost = seed.event_impact >= 7 && dayIndex > totalDays - 5 ? seed.event_impact : Math.max(0, seed.event_impact - 3);
  const sentiment = Math.max(-1, Math.min(1, seed.sentiment_polarity + Math.sin(dayIndex / 3) * 0.08));
  const buyVolume = Math.max(5, Math.round((30 + seed.event_impact * 12 + dayIndex * 2) * (sentiment >= 0 ? 1.25 : 0.8)));
  const sellVolume = Math.max(2, Math.round((24 + Math.abs(Math.min(0, sentiment)) * 55 + dayIndex) * (sentiment < 0 ? 1.25 : 0.85)));
  return {
    current,
    previous,
    event_impact: releaseBoost,
    sentiment_polarity: sentiment,
    today_mentions: Math.round(seed.baseline_mentions * (1 + progress + Math.max(0, sentiment))),
    baseline_mentions: seed.baseline_mentions,
    buy_volume: buyVolume,
    sell_volume: sellVolume,
    daily_trades: Math.max(8, Math.round((buyVolume + sellVolume) / 7)),
    unique_traders: Math.max(3, Math.round((buyVolume + sellVolume) / 18)),
  };
}

function seedState() {
  const demoArtists = loadJson(DEMO_ARTISTS_PATH, []);
  const admin = makeUser("admin@example.com", "admin123", "admin");
  const demo = makeUser("demo@example.com", "demo123", "user");
  const state = {
    seed_version: ARTIST_SEED_VERSION,
    created_at: nowIso(),
    users: [admin, demo],
    sessions: [],
    wallets: [
      { user_id: admin.id, balance: STARTING_BALANCE },
      { user_id: demo.id, balance: STARTING_BALANCE },
    ],
    holdings: [],
    trades: [],
    artists: [],
    price_history: [],
    audit_log: [],
    idempotency: {},
  };

  for (const seed of demoArtists) {
    const baselinePrice = initialPrice(seed.baseline.monthly_listeners);
    const artist = {
      id: seed.id,
      name: seed.name,
      genre: seed.genre,
      tier: seed.tier || "mega",
      listing_date: new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      status: "active",
      baseline: seed.baseline,
      baseline_mentions: seed.baseline_mentions,
      baseline_price: baselinePrice,
      current_price: baselinePrice,
      career_floor: baselinePrice,
      cgi: 0,
      latest_metrics: buildMetricsForDay(seed, 20, 21),
    };
    const volumeHistory = [];
    let previousPriceRecord = null;
    for (let day = 0; day < 21; day += 1) {
      const metrics = buildMetricsForDay(seed, day, 21);
      const price = calculatePrice({ artist, metrics, volumeHistory, previousPriceRecord });
      const date = new Date(Date.now() - (20 - day) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const record = {
        id: id("price"),
        artist_id: artist.id,
        date,
        metrics,
        ...price,
      };
      state.price_history.push(record);
      volumeHistory.push(metrics.buy_volume + metrics.sell_volume);
      previousPriceRecord = record;
      artist.current_price = price.price;
      artist.career_floor = price.career_floor;
      artist.cgi = price.applied_cgi;
    }
    artist.latest_metrics = buildMetricsForDay(seed, 20, 21);
    state.artists.push(artist);
  }

  state.audit_log.push({
    id: id("audit"),
    action: "seed_state",
    created_at: nowIso(),
    message: `Created demo admin/user accounts and ${demoArtists.length} artist histories.`,
  });
  return state;
}

function rebuildMarketData(state) {
  const fresh = seedState();
  const users = state.users?.length ? state.users : fresh.users;
  const wallets = state.wallets?.length ? state.wallets : fresh.wallets;
  const sessions = state.sessions || [];
  const audit = state.audit_log || [];
  return {
    ...fresh,
    users,
    wallets,
    sessions,
    holdings: [],
    trades: [],
    idempotency: {},
    audit_log: [
      ...audit,
      {
        id: id("audit"),
        action: "market_data_migration",
        created_at: nowIso(),
        from_seed_version: state.seed_version || "unknown",
        to_seed_version: ARTIST_SEED_VERSION,
        message: "Rebuilt artist market data from the current 10-artist seed list.",
      },
    ],
  };
}

function getState() {
  if (stateCache) return stateCache;
  const state = loadJson(STATE_PATH, null);
  if (state) {
    if (state.seed_version !== ARTIST_SEED_VERSION) {
      const migrated = rebuildMarketData(state);
      saveState(migrated);
      return migrated;
    }
    stateCache = state;
    return state;
  }
  const seeded = seedState();
  saveState(seeded);
  return seeded;
}

function publicUser(user) {
  return { id: user.id, email: user.email, role: user.role };
}

function makeSession(state, user) {
  const token = crypto.randomBytes(32).toString("hex");
  const session = {
    token,
    user_id: user.id,
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: nowIso(),
  };
  state.sessions.push(session);
  return token;
}

function findSessionUser(state, req) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  const session = state.sessions.find((item) => item.token === token && new Date(item.expires_at) > new Date());
  if (!session) return null;
  return state.users.find((user) => user.id === session.user_id) || null;
}

function latestPriceHistory(state, artistId) {
  return state.price_history.filter((item) => item.artist_id === artistId).slice(-1)[0] || null;
}

function artistSummary(state, artist) {
  const latest = latestPriceHistory(state, artist.id);
  const previous = state.price_history.filter((item) => item.artist_id === artist.id).slice(-2)[0];
  const change = previous ? artist.current_price - previous.price : 0;
  return {
    id: artist.id,
    name: artist.name,
    genre: artist.genre,
    tier: artist.tier || "mega",
    status: artist.status,
    pricing_model: "platform_made_market",
    trade_counterparty: "platform",
    current_price: artist.current_price,
    career_floor: artist.career_floor,
    cgi: artist.cgi,
    change,
    change_pct: previous ? (change / previous.price) * 100 : 0,
    anomaly_flags: latest?.anomaly_flags || [],
    dynamic_weights: latest?.dynamic_weights || {},
    factor_scores: latest?.factor_scores || {},
  };
}

function bucketStart(dateLike, interval) {
  const source = String(dateLike || nowIso());
  const date = new Date(source.length === 10 ? `${source}T00:00:00.000Z` : source);
  if (Number.isNaN(date.getTime())) return source.slice(0, 10);
  if (interval === "1H") {
    date.setUTCMinutes(0, 0, 0);
    return date.toISOString().slice(0, 13) + ":00:00.000Z";
  }
  if (interval === "1W") {
    const day = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() - day + 1);
    date.setUTCHours(0, 0, 0, 0);
    return date.toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

function buildCandles(state, artistId, interval = "1D") {
  const supported = new Set(["1D", "1W", "1H"]);
  const safeInterval = supported.has(interval) ? interval : "1D";
  const records = state.price_history
    .filter((item) => item.artist_id === artistId)
    .map((item) => ({
      ...item,
      bucket: bucketStart(item.created_at || item.date, safeInterval),
      sort_time: new Date(item.created_at || `${item.date}T00:00:00.000Z`).getTime(),
    }))
    .sort((a, b) => a.sort_time - b.sort_time);

  const byBucket = new Map();
  for (const record of records) {
    const price = Number(record.price);
    if (!Number.isFinite(price)) continue;
    if (!byBucket.has(record.bucket)) {
      byBucket.set(record.bucket, {
        time: record.bucket,
        open: price,
        high: price,
        low: price,
        close: price,
        volume: 0,
        career_floor: Number(record.career_floor || price),
      });
    }
    const candle = byBucket.get(record.bucket);
    candle.high = Math.max(candle.high, price);
    candle.low = Math.min(candle.low, price);
    candle.close = price;
    candle.career_floor = Number(record.career_floor || candle.career_floor);
  }

  for (const trade of state.trades.filter((item) => item.artist_id === artistId)) {
    const bucket = bucketStart(trade.created_at, safeInterval);
    if (!byBucket.has(bucket)) {
      const price = Number(trade.price || 0);
      byBucket.set(bucket, {
        time: bucket,
        open: price,
        high: price,
        low: price,
        close: price,
        volume: 0,
        career_floor: price,
      });
    }
    byBucket.get(bucket).volume += Number(trade.shares || 0);
  }

  return Array.from(byBucket.values()).map((candle) => ({
    time: candle.time,
    open: Math.round(candle.open * 100) / 100,
    high: Math.round(candle.high * 100) / 100,
    low: Math.round(candle.low * 100) / 100,
    close: Math.round(candle.close * 100) / 100,
    volume: Math.round(candle.volume * 1000) / 1000,
    career_floor: Math.round(candle.career_floor * 100) / 100,
  }));
}

function getPortfolio(state, userId) {
  const wallet = state.wallets.find((item) => item.user_id === userId) || { balance: 0 };
  const holdings = state.holdings
    .filter((holding) => holding.user_id === userId && holding.shares > 0)
    .map((holding) => {
      const artist = state.artists.find((item) => item.id === holding.artist_id);
      const currentValue = artist.current_price * holding.shares;
      const costBasis = holding.average_cost * holding.shares;
      return {
        ...holding,
        artist_name: artist.name,
        genre: artist.genre,
        current_price: artist.current_price,
        current_value: currentValue,
        cost_basis: costBasis,
        pnl: currentValue - costBasis,
        pnl_pct: costBasis > 0 ? ((currentValue - costBasis) / costBasis) * 100 : 0,
        career_return: artist.cgi - holding.entry_cgi,
      };
    });
  const holdingsValue = holdings.reduce((sum, item) => sum + item.current_value, 0);
  const trades = state.trades.filter((trade) => trade.user_id === userId).slice(-50).reverse();
  return {
    balance: wallet.balance,
    holdings_value: holdingsValue,
    total_value: wallet.balance + holdingsValue,
    holdings,
    trades,
  };
}

function runPricing(state, actor = "system", artistId = null) {
  const artists = artistId ? state.artists.filter((artist) => artist.id === artistId) : state.artists;
  const results = [];
  for (const artist of artists) {
    const history = state.price_history.filter((item) => item.artist_id === artist.id);
    const volumeHistory = history.slice(-30).map((item) => (item.metrics?.buy_volume || 0) + (item.metrics?.sell_volume || 0));
    const previousPriceRecord = history.slice(-1)[0] || null;
    const tradePressure = state.trades.filter((trade) => {
      const sameArtist = trade.artist_id === artist.id;
      const today = trade.created_at.slice(0, 10) === new Date().toISOString().slice(0, 10);
      return sameArtist && today;
    });
    const buyVolume = tradePressure.filter((trade) => trade.type === "buy").reduce((sum, trade) => sum + trade.shares, 0);
    const sellVolume = tradePressure.filter((trade) => trade.type === "sell").reduce((sum, trade) => sum + trade.shares, 0);
    const uniqueTraders = new Set(tradePressure.map((trade) => trade.user_id)).size;
    const metrics = {
      ...artist.latest_metrics,
      buy_volume: (artist.latest_metrics.buy_volume || 0) + buyVolume,
      sell_volume: (artist.latest_metrics.sell_volume || 0) + sellVolume,
      daily_trades: (artist.latest_metrics.daily_trades || 0) + tradePressure.length,
      unique_traders: Math.max(artist.latest_metrics.unique_traders || 0, uniqueTraders),
    };
    const price = calculatePrice({ artist, metrics, volumeHistory, previousPriceRecord });
    const record = {
      id: id("price"),
      artist_id: artist.id,
      date: nowIso().slice(0, 10),
      created_at: nowIso(),
      metrics,
      actor,
      ...price,
    };
    state.price_history.push(record);
    artist.current_price = price.price;
    artist.career_floor = price.career_floor;
    artist.cgi = price.applied_cgi;
    artist.latest_metrics = metrics;
    results.push({ artist: artistSummary(state, artist), price_record: record });
  }
  state.audit_log.push({ id: id("audit"), action: "run_pricing", actor, artist_id: artistId, created_at: nowIso() });
  state.last_pricing_run_at = nowIso();
  return results;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) reject(new Error("Request body too large"));
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function requireAuth(state, req, res) {
  const user = findSessionUser(state, req);
  if (!user) sendJson(res, 401, { error: "Authentication required." });
  return user;
}

function requireAdmin(user, res) {
  if (user.role !== "admin") {
    sendJson(res, 403, { error: "Admin access required." });
    return false;
  }
  return true;
}

function trade(state, user, body, type, req) {
  const artist = state.artists.find((item) => item.id === body.artist_id);
  if (!artist) return { status: 404, body: { error: "Artist not found." } };
  if (artist.status !== "active") return { status: 409, body: { error: "Artist is not open for trading." } };

  const shares = Number(body.shares);
  if (!Number.isFinite(shares) || shares <= 0) return { status: 400, body: { error: "Shares must be a positive number." } };

  const idem = req.headers["idempotency-key"] || body.idempotency_key;
  if (idem && state.idempotency[`${user.id}:${idem}`]) {
    return { status: 200, body: state.idempotency[`${user.id}:${idem}`] };
  }

  const wallet = state.wallets.find((item) => item.user_id === user.id);
  let holding = state.holdings.find((item) => item.user_id === user.id && item.artist_id === artist.id);
  const price = artist.current_price;
  const value = shares * price;

  if (type === "buy") {
    if (wallet.balance < value) return { status: 400, body: { error: "Not enough virtual credits." } };
    wallet.balance -= value;
    if (!holding) {
      holding = {
        user_id: user.id,
        artist_id: artist.id,
        shares: 0,
        average_cost: 0,
        entry_cgi: artist.cgi,
      };
      state.holdings.push(holding);
    }
    const newShares = holding.shares + shares;
    holding.average_cost = (holding.average_cost * holding.shares + value) / newShares;
    holding.entry_cgi = (holding.entry_cgi * holding.shares + artist.cgi * shares) / newShares;
    holding.shares = newShares;
  } else {
    if (!holding || holding.shares < shares) return { status: 400, body: { error: "Not enough shares to sell." } };
    wallet.balance += value;
    holding.shares -= shares;
  }

  const tradeRecord = {
    id: id("trade"),
    user_id: user.id,
    artist_id: artist.id,
    artist_name: artist.name,
    type,
    shares,
    price,
    value,
    cgi_at_trade: artist.cgi,
    created_at: nowIso(),
  };
  state.trades.push(tradeRecord);
  state.audit_log.push({ id: id("audit"), action: `trade_${type}`, user_id: user.id, artist_id: artist.id, created_at: nowIso() });
  const pricingResults = runPricing(state, `post_trade_${type}`, artist.id);
  const response = { trade: tradeRecord, portfolio: getPortfolio(state, user.id), artist: artistSummary(state, artist) };
  response.price_record = pricingResults[0]?.price_record || null;
  if (idem) state.idempotency[`${user.id}:${idem}`] = response;
  return { status: 200, body: response };
}

async function handleApi(req, res, state, pathname) {
  try {
    const body = ["POST", "PUT", "PATCH"].includes(req.method) ? await parseBody(req) : {};

    if (req.method === "POST" && pathname === "/api/auth/register") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!email.includes("@") || password.length < 6) return sendJson(res, 400, { error: "Use a valid email and 6+ character password." });
      if (state.users.some((user) => user.email === email)) return sendJson(res, 409, { error: "Email already registered." });
      const user = makeUser(email, password);
      state.users.push(user);
      state.wallets.push({ user_id: user.id, balance: STARTING_BALANCE });
      const token = makeSession(state, user);
      saveState(state);
      return sendJson(res, 201, { token, user: publicUser(user), portfolio: getPortfolio(state, user.id) });
    }

    if (req.method === "POST" && pathname === "/api/auth/login") {
      const email = String(body.email || "").trim().toLowerCase();
      const user = state.users.find((item) => item.email === email);
      if (!user || !verifyPassword(String(body.password || ""), user)) return sendJson(res, 401, { error: "Invalid credentials." });
      const token = makeSession(state, user);
      saveState(state);
      return sendJson(res, 200, { token, user: publicUser(user), portfolio: getPortfolio(state, user.id) });
    }

    if (req.method === "POST" && pathname === "/api/auth/logout") {
      const auth = req.headers.authorization || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      state.sessions = state.sessions.filter((session) => session.token !== token);
      saveState(state);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "GET" && pathname === "/api/artists") {
      return sendJson(res, 200, {
        artists: state.artists.map((artist) => artistSummary(state, artist)),
        pricing: {
          mode: "live_dynamic",
          auto_pricing_interval_ms: DISABLE_AUTO_PRICING ? null : AUTO_PRICING_INTERVAL_MS,
          last_pricing_run_at: state.last_pricing_run_at || lastAutoPricingRun,
        },
      });
    }

    const artistMatch = pathname.match(/^\/api\/artists\/([^/]+)$/);
    if (req.method === "GET" && artistMatch) {
      const artist = state.artists.find((item) => item.id === artistMatch[1]);
      if (!artist) return sendJson(res, 404, { error: "Artist not found." });
      const history = state.price_history.filter((item) => item.artist_id === artist.id);
      return sendJson(res, 200, { artist: artistSummary(state, artist), baseline: artist.baseline, history });
    }

    const candleMatch = pathname.match(/^\/api\/artists\/([^/]+)\/candles$/);
    if (req.method === "GET" && candleMatch) {
      const artist = state.artists.find((item) => item.id === candleMatch[1]);
      if (!artist) return sendJson(res, 404, { error: "Artist not found." });
      const interval = new URL(req.url, `http://${req.headers.host}`).searchParams.get("interval") || "1D";
      return sendJson(res, 200, {
        artist_id: artist.id,
        interval: ["1D", "1W", "1H"].includes(interval) ? interval : "1D",
        candles: buildCandles(state, artist.id, interval),
      });
    }

    const user = requireAuth(state, req, res);
    if (!user) return;

    if (req.method === "GET" && pathname === "/api/me") {
      return sendJson(res, 200, { user: publicUser(user), portfolio: getPortfolio(state, user.id) });
    }

    if (req.method === "GET" && pathname === "/api/portfolio") {
      return sendJson(res, 200, getPortfolio(state, user.id));
    }

    if (req.method === "POST" && pathname === "/api/trades/buy") {
      const result = trade(state, user, body, "buy", req);
      saveState(state);
      return sendJson(res, result.status, result.body);
    }

    if (req.method === "POST" && pathname === "/api/trades/sell") {
      const result = trade(state, user, body, "sell", req);
      saveState(state);
      return sendJson(res, result.status, result.body);
    }

    if (req.method === "GET" && pathname === "/api/leaderboard") {
      const rows = state.users
        .filter((item) => item.role !== "admin")
        .map((item) => {
          const portfolio = getPortfolio(state, item.id);
          const invested = portfolio.holdings.reduce((sum, holding) => sum + holding.cost_basis, 0);
          const pnl = portfolio.holdings.reduce((sum, holding) => sum + holding.pnl, 0);
          const careerReturn = portfolio.holdings.reduce((sum, holding) => sum + holding.career_return * holding.shares, 0);
          return {
            user_id: item.id,
            email: item.email,
            total_value: portfolio.total_value,
            pnl,
            pnl_pct: invested > 0 ? (pnl / invested) * 100 : 0,
            career_return: careerReturn,
          };
        })
        .sort((a, b) => b.total_value - a.total_value);
      return sendJson(res, 200, { leaderboard: rows });
    }

    if (pathname.startsWith("/api/admin/")) {
      if (!requireAdmin(user, res)) return;

      if (req.method === "POST" && pathname === "/api/admin/pricing/run") {
        const results = runPricing(state, user.email, body.artist_id || null);
        saveState(state);
        return sendJson(res, 200, { results });
      }

      if (req.method === "POST" && pathname === "/api/admin/artists") {
        const baseline = body.baseline || {};
        const artist = {
          id: id("artist"),
          name: String(body.name || "Untitled Artist"),
          genre: String(body.genre || "Unknown"),
          listing_date: nowIso().slice(0, 10),
          status: "active",
          baseline,
          baseline_mentions: Number(body.baseline_mentions || 1),
          baseline_price: initialPrice(Number(baseline.monthly_listeners || 1)),
          current_price: initialPrice(Number(baseline.monthly_listeners || 1)),
          career_floor: initialPrice(Number(baseline.monthly_listeners || 1)),
          cgi: 0,
          latest_metrics: { current: baseline, previous: baseline, sentiment_polarity: 0, event_impact: 0, buy_volume: 0, sell_volume: 0, daily_trades: 0, unique_traders: 0 },
        };
        state.artists.push(artist);
        runPricing(state, user.email, artist.id);
        saveState(state);
        return sendJson(res, 201, { artist: artistSummary(state, artist) });
      }

      if (req.method === "POST" && pathname === "/api/admin/import/manual-metrics") {
        const artist = state.artists.find((item) => item.id === body.artist_id);
        if (!artist) return sendJson(res, 404, { error: "Artist not found." });
        const current = body.current || {};
        const required = ["monthly_listeners", "monthly_streams", "youtube_subscribers", "instagram_followers", "tiktok_sounds"];
        for (const key of required) {
          if (!Number.isFinite(Number(current[key])) || Number(current[key]) < 0) {
            return sendJson(res, 400, { error: `Invalid metric: ${key}` });
          }
        }
        artist.latest_metrics = {
          ...artist.latest_metrics,
          previous: artist.latest_metrics.current || artist.baseline,
          current,
          sentiment_polarity: Number(body.sentiment_polarity ?? artist.latest_metrics.sentiment_polarity ?? 0),
          event_impact: Number(body.event_impact ?? artist.latest_metrics.event_impact ?? 0),
          today_mentions: Number(body.today_mentions ?? artist.latest_metrics.today_mentions ?? artist.baseline_mentions),
        };
        const results = runPricing(state, user.email, artist.id);
        saveState(state);
        return sendJson(res, 200, { imported: true, results });
      }

      const freezeMatch = pathname.match(/^\/api\/admin\/artists\/([^/]+)\/freeze$/);
      if (req.method === "POST" && freezeMatch) {
        const artist = state.artists.find((item) => item.id === freezeMatch[1]);
        if (!artist) return sendJson(res, 404, { error: "Artist not found." });
        artist.status = body.status || "frozen";
        state.audit_log.push({ id: id("audit"), action: "artist_status", artist_id: artist.id, status: artist.status, created_at: nowIso() });
        saveState(state);
        return sendJson(res, 200, { artist: artistSummary(state, artist) });
      }
    }

    return sendJson(res, 404, { error: "Not found." });
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(WEB_ROOT, safePath));
  if (!filePath.startsWith(WEB_ROOT)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    return res.end("Not found");
  }
  const ext = path.extname(filePath);
  const type = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json",
  }[ext] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": type });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const state = getState();
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith("/api/")) {
    return handleApi(req, res, state, url.pathname);
  }
  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`Artist Stock Phase 1 MVP running at http://localhost:${PORT}`);
  console.log("Demo user: demo@example.com / demo123");
  console.log("Admin user: admin@example.com / admin123");
  if (!DISABLE_AUTO_PRICING && AUTO_PRICING_INTERVAL_MS > 0) {
    console.log(`Live dynamic pricing runs every ${AUTO_PRICING_INTERVAL_MS} ms`);
  }
});

if (!DISABLE_AUTO_PRICING && AUTO_PRICING_INTERVAL_MS > 0) {
  setInterval(() => {
    try {
      const state = getState();
      runPricing(state, "auto_timer");
      lastAutoPricingRun = state.last_pricing_run_at;
      saveState(state);
    } catch (error) {
      console.error("Auto pricing failed:", error.message);
    }
  }, AUTO_PRICING_INTERVAL_MS).unref?.();
}
