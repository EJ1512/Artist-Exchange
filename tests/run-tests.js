"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const {
  normalizeTo100,
  calculateDynamicWeights,
  calculatePrice,
  initialPrice,
} = require("../engine/pricing");

const ROOT = path.resolve(__dirname, "..");
const RUN_ID = `${process.pid}_${Date.now()}`;
const TEST_STATE = path.join(ROOT, "data", `test_state_${RUN_ID}.json`);
const MIGRATION_STATE = path.join(ROOT, "data", `migration_state_${RUN_ID}.json`);
const AUTO_TIMER_STATE = path.join(ROOT, "data", `auto_timer_state_${RUN_ID}.json`);
const STATIC_STATE = path.join(ROOT, "data", `static_state_${RUN_ID}.json`);
const PORT = Number(process.env.TEST_PORT || 3117 + (process.pid % 1000));

function testEngine() {
  assert.strictEqual(normalizeTo100(-10, 0, 100), 0);
  assert.strictEqual(normalizeTo100(150, 0, 100), 100);
  assert.strictEqual(normalizeTo100(50, 0, 100), 50);

  const dynamic = calculateDynamicWeights({
    dailyTrades: 5,
    todayVolume: 20,
    volumeHistory: [10, 12, 11, 13, 12],
    todayMentions: 100,
    baselineMentions: 20,
    sentimentPolarity: 0.8,
    factors: {
      market_pressure: { score: 70, confidence: 1, freshness_hours: 0, source_reliability: 1, manipulation_risk: 0 },
      listener: { score: 60, confidence: 0.8, freshness_hours: 4, source_reliability: 1, manipulation_risk: 0 },
      sentiment: { score: 90, confidence: 0.8, freshness_hours: 1, source_reliability: 1, manipulation_risk: 0 },
      momentum: { score: 55, confidence: 0.7, freshness_hours: 2, source_reliability: 1, manipulation_risk: 0 },
      event: { score: 80, confidence: 0.9, freshness_hours: 3, source_reliability: 1, manipulation_risk: 0 },
    },
  });
  const sum = Object.values(dynamic.weights).reduce((acc, value) => acc + value, 0);
  assert(Math.abs(sum - 1) < 0.000001, "weights must sum to 1.0");

  const artist = {
    baseline_price: initialPrice(500000),
    baseline_mentions: 50,
    baseline: {
      monthly_listeners: 500000,
      monthly_streams: 2000000,
      youtube_subscribers: 100000,
      instagram_followers: 100000,
      tiktok_sounds: 2000,
    },
  };
  const result = calculatePrice({
    artist,
    metrics: {
      current: {
        monthly_listeners: 700000,
        monthly_streams: 2800000,
        youtube_subscribers: 130000,
        instagram_followers: 150000,
        tiktok_sounds: 4000,
      },
      previous: artist.baseline,
      sentiment_polarity: 0.75,
      today_mentions: 100,
      baseline_mentions: 50,
      event_impact: 8,
      buy_volume: 500,
      sell_volume: 30,
      daily_trades: 80,
      unique_traders: 45,
    },
    volumeHistory: [20, 22, 19, 24, 21, 18],
  });
  assert(result.price > 0, "price must be positive");
  assert(result.composite_score >= 0 && result.composite_score <= 100, "composite must be 0-100");
  Object.values(result.factor_scores).forEach((factor) => {
    assert(factor.score >= 0 && factor.score <= 100, "factor score must be 0-100");
  });
  const weightSum = Object.values(result.dynamic_weights).reduce((acc, value) => acc + value, 0);
  assert(Math.abs(weightSum - 1) < 0.00001, "rounded dynamic weights must sum to 1.0");
  assert(Math.abs(result.momentum_adjustment) <= result.career_floor * 0.1001, "daily cap must apply");
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(pathname, options = {}) {
  const response = await fetch(`http://localhost:${PORT}${pathname}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${data.error || "Request failed"}`);
  return data;
}

async function rawRequest(port, pathname, options = {}) {
  return fetch(`http://localhost:${port}${pathname}`, options);
}

async function waitForServer(child) {
  for (let i = 0; i < 30; i += 1) {
    if (child.exitCode !== null) throw new Error("Server exited before tests could run.");
    try {
      await request("/api/artists");
      return;
    } catch {
      await wait(250);
    }
  }
  throw new Error("Server did not start.");
}

async function testApi() {
  if (fs.existsSync(TEST_STATE)) fs.unlinkSync(TEST_STATE);
  const child = spawn(process.execPath, ["api/server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), STATE_PATH: TEST_STATE, DISABLE_AUTO_PRICING: "1" },
    stdio: "ignore",
  });
  try {
    await waitForServer(child);
    const email = `test_${Date.now()}@example.com`;
    const registered = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password: "secret123" }),
    });
    assert(registered.token, "register should return token");
    assert.strictEqual(registered.portfolio.balance, 10000);

    await assert.rejects(
      () => request("/api/portfolio"),
      /Authentication required/,
      "portfolio should require auth"
    );

    const artists = await request("/api/artists");
    assert.strictEqual(artists.artists.length, 10, "should seed exactly 10 artists");
    assert.strictEqual(artists.pricing.mode, "live_dynamic", "artist feed should advertise live dynamic pricing");
    assert.strictEqual(artists.pricing.auto_pricing_interval_ms, null, "tests disable the background pricing timer");
    assert.strictEqual(artists.artists.filter((artist) => artist.tier === "volatile").length, 3, "should include 3 volatile artists");
    assert(artists.artists.some((artist) => artist.name === "Taylor Swift"), "should include real artist seed data");
    assert(!artists.artists.some((artist) => artist.name === "Nova Rae"), "should not show stale fictional artist data");
    const artist = artists.artists[0];
    assert.strictEqual(artist.pricing_model, "platform_made_market");
    assert.strictEqual(artist.trade_counterparty, "platform");

    await assert.rejects(
      () =>
        request("/api/admin/pricing/run", {
          method: "POST",
          headers: { Authorization: `Bearer ${registered.token}` },
          body: "{}",
        }),
      /Admin access required/,
      "normal users should not access admin pricing"
    );

    await assert.rejects(
      () => request("/api/artists/not-a-real-artist"),
      /Artist not found/,
      "unknown artist detail should 404"
    );

    const invalidInterval = await request(`/api/artists/${artist.id}/candles?interval=BAD`);
    assert.strictEqual(invalidInterval.interval, "1D", "invalid candle interval should fall back to 1D");

    const buy = await request("/api/trades/buy", {
      method: "POST",
      headers: { Authorization: `Bearer ${registered.token}`, "Idempotency-Key": "buy-once" },
      body: JSON.stringify({ artist_id: artist.id, shares: 1 }),
    });
    assert.strictEqual(buy.trade.price, artist.current_price, "trade should use latest official price");
    assert.strictEqual(buy.artist.trade_counterparty, "platform", "trades should execute against the platform");
    assert(buy.price_record, "post-trade repricing should return a fresh price record");
    assert.strictEqual(buy.price_record.actor, "post_trade_buy", "buy should immediately trigger artist repricing");
    assert(buy.portfolio.holdings.length === 1, "buy should create holding");
    assert(buy.portfolio.balance < 10000, "buy should reduce balance");

    const duplicateBuy = await request("/api/trades/buy", {
      method: "POST",
      headers: { Authorization: `Bearer ${registered.token}`, "Idempotency-Key": "buy-once" },
      body: JSON.stringify({ artist_id: artist.id, shares: 999 }),
    });
    assert.strictEqual(duplicateBuy.trade.id, buy.trade.id, "duplicate idempotency key should not double-buy");
    assert.strictEqual(duplicateBuy.portfolio.holdings[0].shares, buy.portfolio.holdings[0].shares, "duplicate buy should preserve holding size");

    const fractionalBuy = await request("/api/trades/buy", {
      method: "POST",
      headers: { Authorization: `Bearer ${registered.token}`, "Idempotency-Key": "fractional-buy" },
      body: JSON.stringify({ artist_id: artist.id, shares: 0.125 }),
    });
    assert(fractionalBuy.portfolio.holdings[0].shares > 1, "fractional buy should increase virtual shares");

    await assert.rejects(
      () =>
        request("/api/trades/buy", {
          method: "POST",
          headers: { Authorization: `Bearer ${registered.token}` },
          body: JSON.stringify({ artist_id: artist.id, shares: 999999 }),
        }),
      /Not enough virtual credits/,
      "overspend should fail"
    );

    await assert.rejects(
      () =>
        request("/api/trades/buy", {
          method: "POST",
          headers: { Authorization: `Bearer ${registered.token}` },
          body: JSON.stringify({ artist_id: artist.id, shares: -1 }),
        }),
      /positive number/,
      "negative shares should fail"
    );

    const candlesAfterBuy = await request(`/api/artists/${artist.id}/candles?interval=1D`);
    assert(candlesAfterBuy.candles.length > 0, "candle endpoint should return data");
    const lastCandle = candlesAfterBuy.candles[candlesAfterBuy.candles.length - 1];
    assert(lastCandle.open > 0 && lastCandle.high >= lastCandle.low && lastCandle.close > 0, "candles should expose valid OHLC");
    assert(lastCandle.volume >= 1.125, "candle volume should include in-app virtual shares traded");

    const publicArtistPayload = JSON.stringify(artists).toLowerCase();
    assert(!publicArtistPayload.includes("market_cap"), "API should not expose market cap");
    assert(!publicArtistPayload.includes("ownership_percentage"), "API should not expose ownership percentage");
    assert(!publicArtistPayload.includes("issued_shares"), "API should not expose issued shares");

    await assert.rejects(
      () =>
        request("/api/trades/sell", {
          method: "POST",
          headers: { Authorization: `Bearer ${registered.token}` },
          body: JSON.stringify({ artist_id: artist.id, shares: 999999 }),
        }),
      /Not enough shares/
    );

    const sell = await request("/api/trades/sell", {
      method: "POST",
      headers: { Authorization: `Bearer ${registered.token}`, "Idempotency-Key": "sell-fraction" },
      body: JSON.stringify({ artist_id: artist.id, shares: 0.25 }),
    });
    assert(sell.price_record, "sell should immediately trigger artist repricing");
    assert.strictEqual(sell.price_record.actor, "post_trade_sell", "sell repricing should be labeled");
    assert(sell.portfolio.balance > fractionalBuy.portfolio.balance, "sell should return virtual credits");

    const stressEmail = `stress_${Date.now()}@example.com`;
    const stressUser = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email: stressEmail, password: "secret123" }),
    });
    const targetSpendPerRequest = 1600;
    const stressShares = targetSpendPerRequest / artist.current_price;
    const stressResults = await Promise.allSettled(
      Array.from({ length: 10 }, (_, index) =>
        request("/api/trades/buy", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${stressUser.token}`,
            "Idempotency-Key": `stress-buy-${index}`,
          },
          body: JSON.stringify({ artist_id: artist.id, shares: stressShares }),
        })
      )
    );
    const stressSuccesses = stressResults.filter((result) => result.status === "fulfilled");
    const stressFailures = stressResults.filter((result) => result.status === "rejected");
    assert(stressSuccesses.length > 0, "parallel stress should allow some buys");
    assert(stressFailures.length > 0, "parallel stress should reject buys after balance is exhausted");
    const stressPortfolio = await request("/api/portfolio", {
      headers: { Authorization: `Bearer ${stressUser.token}` },
    });
    assert(stressPortfolio.balance >= -0.000001, "parallel buys must not create negative balance");
    assert(stressPortfolio.total_value <= 10000 + artist.current_price * stressShares + 1, "parallel buys should not create excess value");

    const login = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password: "secret123" }),
    });
    assert(login.portfolio.holdings.length === 1, "portfolio should persist after login");

    const adminLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@example.com", password: "admin123" }),
    });

    await assert.rejects(
      () =>
        request("/api/admin/import/manual-metrics", {
          method: "POST",
          headers: { Authorization: `Bearer ${adminLogin.token}` },
          body: JSON.stringify({
            artist_id: artist.id,
            current: {
              monthly_listeners: -1,
              monthly_streams: 1,
              youtube_subscribers: 1,
              instagram_followers: 1,
              tiktok_sounds: 1,
            },
          }),
        }),
      /Invalid metric/,
      "admin import should reject invalid metrics"
    );

    const frozen = await request(`/api/admin/artists/${artist.id}/freeze`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.token}` },
      body: JSON.stringify({ status: "frozen" }),
    });
    assert.strictEqual(frozen.artist.status, "frozen", "admin should freeze artist");
    await assert.rejects(
      () =>
        request("/api/trades/buy", {
          method: "POST",
          headers: { Authorization: `Bearer ${registered.token}` },
          body: JSON.stringify({ artist_id: artist.id, shares: 0.01 }),
        }),
      /not open for trading/,
      "frozen artists should not trade"
    );
    await request(`/api/admin/artists/${artist.id}/freeze`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.token}` },
      body: JSON.stringify({ status: "active" }),
    });

    const repriced = await request("/api/admin/pricing/run", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.token}` },
      body: JSON.stringify({ artist_id: artist.id }),
    });
    assert(repriced.results.length === 1, "admin can manually trigger repricing");

    const afterReprice = await request(`/api/artists/${artist.id}`);
    const latest = afterReprice.history[afterReprice.history.length - 1];
    assert(latest.circuit_breakers_applied.includes("liquidity_floor") || Array.isArray(latest.circuit_breakers_applied), "pricing should return circuit breaker metadata");
  } finally {
    child.kill();
    await wait(200);
    if (fs.existsSync(TEST_STATE)) fs.unlinkSync(TEST_STATE);
  }
}

async function testStaticAssetsAndSyntax() {
  const port = PORT + 2;
  if (fs.existsSync(STATIC_STATE)) fs.unlinkSync(STATIC_STATE);
  const child = spawn(process.execPath, ["api/server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), STATE_PATH: STATIC_STATE, DISABLE_AUTO_PRICING: "1" },
    stdio: "ignore",
  });
  try {
    for (let i = 0; i < 30; i += 1) {
      try {
        const response = await rawRequest(port, "/");
        if (response.ok) break;
      } catch {
        await wait(250);
      }
    }
    for (const asset of ["/", "/app.js", "/styles.css"]) {
      const response = await rawRequest(port, asset);
      assert.strictEqual(response.status, 200, `${asset} should serve successfully`);
    }
    const missing = await rawRequest(port, "/missing.js");
    assert.strictEqual(missing.status, 404, "missing static asset should 404");

    await new Promise((resolve, reject) => {
      const check = spawn(process.execPath, ["--check", "web/app.js"], { cwd: ROOT, stdio: "ignore" });
      check.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("web/app.js syntax check failed"))));
    });
  } finally {
    child.kill();
    await wait(200);
    if (fs.existsSync(STATIC_STATE)) fs.unlinkSync(STATIC_STATE);
  }
}

async function testAutoPricingTimer() {
  if (fs.existsSync(AUTO_TIMER_STATE)) fs.unlinkSync(AUTO_TIMER_STATE);
  const port = PORT + 3;
  const child = spawn(process.execPath, ["api/server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), STATE_PATH: AUTO_TIMER_STATE, AUTO_PRICING_INTERVAL_MS: "250" },
    stdio: "ignore",
  });

  async function timerRequest(pathname) {
    const response = await fetch(`http://localhost:${port}${pathname}`);
    const data = await response.json();
    if (!response.ok) throw new Error(`${response.status}: ${data.error || "Request failed"}`);
    return data;
  }

  try {
    for (let i = 0; i < 30; i += 1) {
      try {
        await timerRequest("/api/artists");
        break;
      } catch {
        await wait(250);
      }
    }
    const artists = await timerRequest("/api/artists");
    assert.strictEqual(artists.pricing.mode, "live_dynamic", "auto timer server should advertise live pricing");
    assert.strictEqual(artists.pricing.auto_pricing_interval_ms, 250, "auto timer interval should be configurable");
    const artist = artists.artists[0];
    const before = await timerRequest(`/api/artists/${artist.id}`);
    const beforeCount = before.history.length;
    await wait(900);
    const after = await timerRequest(`/api/artists/${artist.id}`);
    assert(after.history.length > beforeCount, "auto pricing timer should append price history records");
    const latest = after.history[after.history.length - 1];
    assert.strictEqual(latest.actor, "auto_timer", "auto timer price record should be labeled");
  } finally {
    child.kill();
    await wait(200);
    if (fs.existsSync(AUTO_TIMER_STATE)) fs.unlinkSync(AUTO_TIMER_STATE);
  }
}

async function testStateMigration() {
  if (fs.existsSync(MIGRATION_STATE)) fs.unlinkSync(MIGRATION_STATE);
  const legacyUser = {
    id: "user_legacy",
    email: "legacy@example.com",
    password_salt: "salt",
    password_hash: "hash",
    role: "user",
    created_at: new Date().toISOString(),
  };
  fs.writeFileSync(
    MIGRATION_STATE,
    JSON.stringify(
      {
        seed_version: "old-fictional-20",
        users: [legacyUser],
        sessions: [],
        wallets: [{ user_id: "user_legacy", balance: 4321 }],
        holdings: [{ user_id: "user_legacy", artist_id: "artist_001", shares: 99 }],
        trades: [{ id: "trade_old", user_id: "user_legacy", artist_id: "artist_001", shares: 99 }],
        artists: [{ id: "artist_001", name: "Nova Rae" }],
        price_history: [],
        audit_log: [],
        idempotency: {},
      },
      null,
      2
    )
  );

  const port = PORT + 1;
  const child = spawn(process.execPath, ["api/server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), STATE_PATH: MIGRATION_STATE, DISABLE_AUTO_PRICING: "1" },
    stdio: "ignore",
  });

  async function migrationRequest(pathname) {
    const response = await fetch(`http://localhost:${port}${pathname}`);
    const data = await response.json();
    if (!response.ok) throw new Error(`${response.status}: ${data.error || "Request failed"}`);
    return data;
  }

  try {
    for (let i = 0; i < 30; i += 1) {
      try {
        await migrationRequest("/api/artists");
        break;
      } catch {
        await wait(250);
      }
    }
    const artists = await migrationRequest("/api/artists");
    assert.strictEqual(artists.artists.length, 10, "migration should rebuild to 10 artists");
    assert(!artists.artists.some((artist) => artist.name === "Nova Rae"), "migration should remove old fictional market");
    const migrated = JSON.parse(fs.readFileSync(MIGRATION_STATE, "utf8"));
    assert.strictEqual(migrated.users[0].email, "legacy@example.com", "migration should preserve users");
    assert.strictEqual(migrated.wallets[0].balance, 4321, "migration should preserve wallets");
    assert.strictEqual(migrated.holdings.length, 0, "migration should clear stale holdings");
    assert.strictEqual(migrated.trades.length, 0, "migration should clear stale trades");
  } finally {
    child.kill();
    await wait(200);
    if (fs.existsSync(MIGRATION_STATE)) fs.unlinkSync(MIGRATION_STATE);
  }
}

function testStaticUiLanguage() {
  const webSource = fs.readFileSync(path.join(ROOT, "web", "app.js"), "utf8").toLowerCase();
  for (const forbidden of ["market cap", "ownership percentage", "equity", "dividend", "cash value"]) {
    assert(!webSource.includes(forbidden), `web UI should not include forbidden term: ${forbidden}`);
  }
}

(async () => {
  testEngine();
  testStaticUiLanguage();
  await testApi();
  await testStateMigration();
  await testStaticAssetsAndSyntax();
  await testAutoPricingTimer();
  console.log("All tests passed.");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
