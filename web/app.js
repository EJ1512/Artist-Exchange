"use strict";

const app = document.getElementById("app");
const state = {
  token: localStorage.getItem("artist_token") || "",
  user: null,
  portfolio: null,
  artists: [],
  selectedArtistId: null,
  selectedArtist: null,
  view: "home",
  pricing: null,
  liveTimer: null,
};

const money = (value) => `${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} cr`;
const pct = (value) => `${Number(value || 0).toFixed(2)}%`;
const signed = (value, suffix = "") => `${value >= 0 ? "+" : ""}${Number(value || 0).toFixed(2)}${suffix}`;

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function setStatus(message) {
  const el = document.querySelector("[data-status]");
  if (el) el.textContent = message || "";
}

async function bootstrap() {
  if (!state.token) return renderAuth();
  try {
    const me = await api("/api/me");
    state.user = me.user;
    state.portfolio = me.portfolio;
    await loadArtists();
    startLiveUpdates();
    renderApp();
  } catch {
    localStorage.removeItem("artist_token");
    state.token = "";
    renderAuth();
  }
}

async function loadArtists() {
  const data = await api("/api/artists");
  state.artists = data.artists;
  state.pricing = data.pricing || null;
  if (!state.selectedArtistId && state.artists[0]) state.selectedArtistId = state.artists[0].id;
}

async function liveRefresh() {
  if (!state.token || !state.user) return;
  try {
    await loadArtists();
    const me = await api("/api/me");
    state.portfolio = me.portfolio;
    if (state.view === "artists" && state.selectedArtistId && document.querySelector("[data-artist-detail]")) {
      await loadArtistDetail(state.selectedArtistId);
      return;
    }
    renderView();
  } catch (error) {
    console.warn("Live refresh failed", error.message);
  }
}

function startLiveUpdates() {
  if (state.liveTimer) clearInterval(state.liveTimer);
  state.liveTimer = setInterval(liveRefresh, 5000);
}

function renderAuth(mode = "login") {
  app.className = "";
  app.innerHTML = `
    <section class="auth-wrap">
      <form class="auth-card" data-auth-form>
        <div class="brand">
          <strong>Artist Exchange</strong>
          <span>Phase 1 virtual-credit market</span>
        </div>
        <h1>${mode === "login" ? "Log In" : "Create Account"}</h1>
        <label>Email<input name="email" type="email" value="${mode === "login" ? "demo@example.com" : ""}" required /></label>
        <label>Password<input name="password" type="password" value="${mode === "login" ? "demo123" : ""}" minlength="6" required /></label>
        <div class="row">
          <button class="primary" type="submit">${mode === "login" ? "Log In" : "Register"}</button>
          <button type="button" data-switch-auth>${mode === "login" ? "Register" : "Log In"}</button>
        </div>
        <div class="status" data-status></div>
      </form>
    </section>
  `;
  document.querySelector("[data-switch-auth]").onclick = () => renderAuth(mode === "login" ? "register" : "login");
  document.querySelector("[data-auth-form]").onsubmit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const data = await api(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      state.token = data.token;
      state.user = data.user;
      state.portfolio = data.portfolio;
      localStorage.setItem("artist_token", state.token);
      await loadArtists();
      startLiveUpdates();
      renderApp();
    } catch (error) {
      setStatus(error.message);
    }
  };
}

function renderApp() {
  app.className = state.user?.role === "admin" ? "admin-visible" : "";
  app.innerHTML = `
    <section class="shell">
      <aside class="sidebar">
        <div class="brand">
          <strong>Artist Exchange</strong>
          <span>${state.user.email}</span>
        </div>
        <nav class="nav">
          ${navButton("home", "Home")}
          ${navButton("artists", "Artists")}
          ${navButton("portfolio", "Portfolio")}
          ${navButton("leaderboard", "Leaderboard")}
          ${state.user.role === "admin" ? navButton("admin", "Admin") : ""}
          <button data-logout>Logout</button>
        </nav>
      </aside>
      <section class="content">
        <div data-view></div>
      </section>
    </section>
  `;
  document.querySelectorAll("[data-nav]").forEach((button) => {
    button.onclick = () => {
      state.view = button.dataset.nav;
      renderApp();
    };
  });
  document.querySelector("[data-logout]").onclick = async () => {
    await api("/api/auth/logout", { method: "POST", body: "{}" }).catch(() => {});
    if (state.liveTimer) clearInterval(state.liveTimer);
    state.liveTimer = null;
    localStorage.removeItem("artist_token");
    state.token = "";
    renderAuth();
  };
  renderView();
}

function navButton(view, label) {
  return `<button data-nav="${view}" class="${state.view === view ? "active" : ""}">${label}</button>`;
}

function renderView() {
  const target = document.querySelector("[data-view]");
  if (state.view === "home") target.innerHTML = renderHome();
  if (state.view === "artists") target.innerHTML = renderArtists();
  if (state.view === "portfolio") target.innerHTML = renderPortfolio();
  if (state.view === "leaderboard") {
    target.innerHTML = `<div class="topbar"><h1>Leaderboard</h1></div><div class="panel" data-leaderboard>Loading</div>`;
    renderLeaderboard();
  }
  if (state.view === "admin") target.innerHTML = renderAdmin();
  wireCommon();
}

function portfolioMetrics() {
  const p = state.portfolio || { balance: 0, holdings_value: 0, total_value: 0, holdings: [] };
  const pnl = p.holdings.reduce((sum, item) => sum + item.pnl, 0);
  const career = p.holdings.reduce((sum, item) => sum + item.career_return * item.shares, 0);
  return { p, pnl, career };
}

function renderHome() {
  const { p, pnl, career } = portfolioMetrics();
  const sortedGainers = [...state.artists].sort((a, b) => b.change_pct - a.change_pct).slice(0, 5);
  const careerGrowers = [...state.artists].sort((a, b) => b.cgi - a.cgi).slice(0, 5);
  const liveText = state.pricing?.auto_pricing_interval_ms
    ? `Live pricing every ${Math.round(state.pricing.auto_pricing_interval_ms / 1000)}s`
    : "Manual pricing";
  return `
    <div class="topbar">
      <h1>Home</h1>
      <div class="row">
        <span class="pill live-pill">${liveText}</span>
        <button class="primary" data-refresh-prices>Refresh Now</button>
      </div>
    </div>
    <section class="grid cols-3">
      ${metric("Virtual Balance", money(p.balance))}
      ${metric("Portfolio Value", money(p.total_value))}
      ${metric("Open P&L", signed(pnl, " cr"))}
    </section>
    <section class="grid cols-2" style="margin-top:14px">
      <div class="panel">
        <h2>Biggest Movers</h2>
        <div class="artist-list">${sortedGainers.map(artistRow).join("")}</div>
      </div>
      <div class="panel">
        <h2>Career Growers</h2>
        <div class="artist-list">${careerGrowers.map(artistRow).join("")}</div>
        <p class="muted">Career return held: ${signed(career)}</p>
      </div>
    </section>
  `;
}

function renderArtists() {
  const selected = state.artists.find((artist) => artist.id === state.selectedArtistId) || state.artists[0];
  return `
    <div class="topbar"><h1>Artists</h1><span class="pill">${state.artists.length} listed</span></div>
    <section class="grid cols-2">
      <div class="panel">
        <div class="artist-list">${state.artists.map(artistRow).join("")}</div>
      </div>
      <div class="panel" data-artist-detail>${selected ? "Loading" : "No artist"}</div>
    </section>
  `;
}

function renderPortfolio() {
  const { p } = portfolioMetrics();
  return `
    <div class="topbar"><h1>Portfolio</h1><span class="pill">${money(p.total_value)}</span></div>
    <section class="grid cols-3">
      ${metric("Virtual Balance", money(p.balance))}
      ${metric("Holdings", money(p.holdings_value))}
      ${metric("Total", money(p.total_value))}
    </section>
    <section class="panel" style="margin-top:14px">
      <table class="table">
        <thead><tr><th>Artist</th><th>Virtual Shares</th><th>Avg Cost</th><th>Platform Price</th><th>P&L</th><th>Career</th></tr></thead>
        <tbody>
          ${p.holdings.map((h) => `
            <tr>
              <td>${h.artist_name}</td>
              <td>${h.shares.toFixed(3)}</td>
              <td>${money(h.average_cost)}</td>
              <td>${money(h.current_price)}</td>
              <td class="${h.pnl >= 0 ? "green" : "red"}">${signed(h.pnl, " cr")}</td>
              <td class="${h.career_return >= 0 ? "green" : "red"}">${signed(h.career_return)}</td>
            </tr>
          `).join("") || `<tr><td colspan="6" class="muted">No holdings yet.</td></tr>`}
        </tbody>
      </table>
    </section>
    <section class="panel" style="margin-top:14px">
      <h2>Trades</h2>
      <table class="table">
        <thead><tr><th>Time</th><th>Artist</th><th>Side</th><th>Virtual Shares</th><th>Platform Price</th><th>Value</th></tr></thead>
        <tbody>
          ${p.trades.map((t) => `
            <tr>
              <td>${new Date(t.created_at).toLocaleString()}</td>
              <td>${t.artist_name}</td>
              <td class="${t.type === "buy" ? "green" : "red"}">${t.type}</td>
              <td>${t.shares}</td>
              <td>${money(t.price)}</td>
              <td>${money(t.value)}</td>
            </tr>
          `).join("") || `<tr><td colspan="6" class="muted">No trades yet.</td></tr>`}
        </tbody>
      </table>
    </section>
  `;
}

function renderAdmin() {
  return `
    <div class="topbar"><h1>Admin</h1><button class="primary" data-run-pricing>Run Pricing</button></div>
    <section class="grid cols-2">
      <form class="panel grid" data-import-form>
        <h2>Manual Metrics Import</h2>
        <label>Artist<select name="artist_id">${state.artists.map((a) => `<option value="${a.id}">${a.name}</option>`).join("")}</select></label>
        <label>Monthly Listeners<input name="monthly_listeners" type="number" required /></label>
        <label>Monthly Streams<input name="monthly_streams" type="number" required /></label>
        <label>YouTube Subscribers<input name="youtube_subscribers" type="number" required /></label>
        <label>Instagram Followers<input name="instagram_followers" type="number" required /></label>
        <label>TikTok Sounds<input name="tiktok_sounds" type="number" required /></label>
        <label>Sentiment Polarity<input name="sentiment_polarity" type="number" min="-1" max="1" step="0.01" value="0.5" /></label>
        <label>Event Impact<input name="event_impact" type="number" min="0" max="10" step="1" value="5" /></label>
        <button class="primary" type="submit">Import And Reprice</button>
        <div class="status" data-status></div>
      </form>
      <div class="panel">
        <h2>Controls</h2>
        <div class="artist-list">${state.artists.slice(0, 8).map((artist) => `
          <div class="artist-row">
            <div><strong>${artist.name}</strong><br><span class="muted">${artist.status}</span></div>
            <button class="danger" data-freeze="${artist.id}">${artist.status === "active" ? "Freeze" : "Activate"}</button>
          </div>
        `).join("")}</div>
      </div>
    </section>
  `;
}

function metric(label, value) {
  return `<div class="card metric"><span>${label}</span><strong>${value}</strong></div>`;
}

function artistRow(artist) {
  const good = artist.change_pct >= 0;
  return `
    <div class="artist-row" data-artist="${artist.id}">
      <div>
        <strong>${artist.name}</strong>
        <div class="muted">${artist.genre} ${artist.anomaly_flags?.length ? ` · ${artist.anomaly_flags.join(", ")}` : ""}</div>
      </div>
      <div class="price">
        <strong>${money(artist.current_price)}</strong>
        <div class="${good ? "green" : "red"}">${signed(artist.change_pct, "%")}</div>
      </div>
    </div>
  `;
}

async function loadArtistDetail(artistId) {
  state.selectedArtistId = artistId;
  const [data, candleData] = await Promise.all([
    api(`/api/artists/${artistId}`),
    api(`/api/artists/${artistId}/candles?interval=1D`),
  ]);
  data.candles = candleData.candles;
  data.candle_interval = candleData.interval;
  state.selectedArtist = data;
  const target = document.querySelector("[data-artist-detail]");
  if (target) {
    target.innerHTML = artistDetail(data);
    wireArtistDetail();
    drawCandleChart(data.candles);
  }
}

function artistDetail(data) {
  const artist = data.artist;
  const latest = data.history[data.history.length - 1] || {};
  return `
    <div class="topbar">
      <div>
        <h1>${artist.name}</h1>
        <div class="muted">${artist.genre} · ${artist.status}</div>
      </div>
      <span class="pill">Platform price ${money(artist.current_price)}</span>
    </div>
    <div class="chart-wrap">
      <canvas class="chart" width="720" height="320" data-chart></canvas>
      <div class="chart-legend">
        <span><i class="legend-up"></i> Price candles</span>
        <span><i class="legend-floor"></i> Career floor</span>
        <span><i class="legend-volume"></i> In-app virtual-share volume</span>
      </div>
    </div>
    <section class="grid cols-3" style="margin-top:14px">
      ${metric("Career Floor", money(artist.career_floor))}
      ${metric("CGI", signed(artist.cgi))}
      ${metric("Composite", Number(latest.composite_score || 0).toFixed(2))}
    </section>
    <p class="muted">Live dynamic pricing refreshes automatically. Trades reprice this artist immediately and also feed future market pressure.</p>
    <section class="grid cols-2" style="margin-top:14px">
      <div class="card">
        <h2>Factor Scores</h2>
        <div class="score-bars">${bars(latest.factor_scores || {}, "score")}</div>
      </div>
      <div class="card">
        <h2>Dynamic Weights</h2>
        <div class="weights">${bars(latest.dynamic_weights || {}, null, 100)}</div>
      </div>
    </section>
    <section class="card trade-box" style="margin-top:14px">
      <h2>Trade</h2>
      <p class="muted">Buys and sells execute instantly against the platform at the latest official platform price.</p>
      <label>Virtual shares<input data-shares type="number" min="0.001" step="0.001" value="1" /></label>
      <div class="row">
        <button class="primary" data-buy="${artist.id}">Buy From Platform</button>
        <button data-sell="${artist.id}">Sell To Platform</button>
        <span class="status" data-status></span>
      </div>
    </section>
  `;
}

function bars(obj, nestedKey, multiplier = 1) {
  return Object.entries(obj).map(([key, value]) => {
    const amount = nestedKey ? Number(value[nestedKey] || 0) : Number(value || 0) * multiplier;
    return `
      <div class="bar-line">
        <span>${key.replace("_", " ")}</span>
        <div class="bar"><i style="width:${Math.max(0, Math.min(100, amount))}%"></i></div>
        <strong>${amount.toFixed(1)}</strong>
      </div>
    `;
  }).join("");
}

function drawCandleChart(candles) {
  const canvas = document.querySelector("[data-chart]");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const chartHeight = Math.round(height * 0.74);
  const volumeTop = chartHeight + 12;
  const volumeHeight = height - volumeTop - 24;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0a1118";
  ctx.fillRect(0, 0, width, height);

  if (!candles || candles.length === 0) {
    ctx.fillStyle = "#91a0ad";
    ctx.fillText("No candle data yet", 32, 32);
    return;
  }

  const all = candles.flatMap((candle) => [candle.open, candle.high, candle.low, candle.close, candle.career_floor]);
  const min = Math.min(...all) * 0.96;
  const max = Math.max(...all) * 1.04;
  const maxVolume = Math.max(1, ...candles.map((candle) => candle.volume || 0));
  const left = 42;
  const right = width - 24;
  const x = (index) => left + (index / Math.max(1, candles.length - 1)) * (right - left);
  const y = (value) => chartHeight - 20 - ((value - min) / Math.max(1, max - min)) * (chartHeight - 42);
  ctx.strokeStyle = "#243344";
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i += 1) {
    const gy = 18 + i * ((chartHeight - 36) / 4);
    ctx.beginPath();
    ctx.moveTo(left, gy);
    ctx.lineTo(right, gy);
    ctx.stroke();
  }
  ctx.strokeStyle = "#1f2c3a";
  ctx.beginPath();
  ctx.moveTo(left, volumeTop);
  ctx.lineTo(right, volumeTop);
  ctx.stroke();

  const candleGap = Math.max(8, (right - left) / Math.max(1, candles.length));
  const bodyWidth = Math.max(4, Math.min(14, candleGap * 0.52));

  candles.forEach((candle, index) => {
    const cx = x(index);
    const up = candle.close >= candle.open;
    const color = up ? "#36d399" : "#ff6b6b";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, y(candle.high));
    ctx.lineTo(cx, y(candle.low));
    ctx.stroke();
    const top = y(Math.max(candle.open, candle.close));
    const bottom = y(Math.min(candle.open, candle.close));
    ctx.fillRect(cx - bodyWidth / 2, top, bodyWidth, Math.max(2, bottom - top));

    const volumeHeightPx = ((candle.volume || 0) / maxVolume) * volumeHeight;
    ctx.fillStyle = up ? "rgba(54, 211, 153, 0.35)" : "rgba(255, 107, 107, 0.35)";
    ctx.fillRect(cx - bodyWidth / 2, volumeTop + volumeHeight - volumeHeightPx, bodyWidth, volumeHeightPx);
  });

  line(ctx, candles.map((candle, i) => [x(i), y(candle.career_floor)]), "#f5c451");

  const last = candles[candles.length - 1];
  ctx.fillStyle = "#91a0ad";
  ctx.font = "12px Inter, sans-serif";
  ctx.fillText(`O ${last.open}  H ${last.high}  L ${last.low}  C ${last.close}  Vol ${last.volume}`, left, height - 8);
}

function line(ctx, points, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function wireCommon() {
  document.querySelectorAll("[data-artist]").forEach((row) => {
    row.onclick = async () => {
      state.selectedArtistId = row.dataset.artist;
      state.view = "artists";
      renderApp();
      await loadArtistDetail(row.dataset.artist);
    };
  });
  const refresh = document.querySelector("[data-refresh-prices]");
  if (refresh) refresh.onclick = async () => {
    await loadArtists();
    const me = await api("/api/me");
    state.portfolio = me.portfolio;
    renderApp();
  };
  const run = document.querySelector("[data-run-pricing]");
  if (run) run.onclick = async () => {
    setStatus("Running pricing");
    await api("/api/admin/pricing/run", { method: "POST", body: "{}" });
    await loadArtists();
    const me = await api("/api/me");
    state.portfolio = me.portfolio;
    renderApp();
  };
  const form = document.querySelector("[data-import-form]");
  if (form) form.onsubmit = async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const body = {
      artist_id: data.artist_id,
      current: {
        monthly_listeners: Number(data.monthly_listeners),
        monthly_streams: Number(data.monthly_streams),
        youtube_subscribers: Number(data.youtube_subscribers),
        instagram_followers: Number(data.instagram_followers),
        tiktok_sounds: Number(data.tiktok_sounds),
      },
      sentiment_polarity: Number(data.sentiment_polarity),
      event_impact: Number(data.event_impact),
    };
    try {
      await api("/api/admin/import/manual-metrics", { method: "POST", body: JSON.stringify(body) });
      await loadArtists();
      renderApp();
    } catch (error) {
      setStatus(error.message);
    }
  };
  document.querySelectorAll("[data-freeze]").forEach((button) => {
    button.onclick = async () => {
      const artist = state.artists.find((item) => item.id === button.dataset.freeze);
      await api(`/api/admin/artists/${button.dataset.freeze}/freeze`, {
        method: "POST",
        body: JSON.stringify({ status: artist.status === "active" ? "frozen" : "active" }),
      });
      await loadArtists();
      renderApp();
    };
  });
  if (state.view === "artists" && state.selectedArtistId) loadArtistDetail(state.selectedArtistId);
}

function wireArtistDetail() {
  const buy = document.querySelector("[data-buy]");
  const sell = document.querySelector("[data-sell]");
  const doTrade = async (type, artistId) => {
    const shares = Number(document.querySelector("[data-shares]").value);
    try {
      const result = await api(`/api/trades/${type}`, {
        method: "POST",
        headers: { "Idempotency-Key": `${type}_${artistId}_${Date.now()}` },
        body: JSON.stringify({ artist_id: artistId, shares }),
      });
      state.portfolio = result.portfolio;
      await loadArtists();
      await loadArtistDetail(artistId);
      const after = result.artist?.current_price ? ` New platform price: ${money(result.artist.current_price)}.` : "";
      setStatus(`${type === "buy" ? "Bought" : "Sold"} ${shares} virtual shares.${after}`);
    } catch (error) {
      setStatus(error.message);
    }
  };
  if (buy) buy.onclick = () => doTrade("buy", buy.dataset.buy);
  if (sell) sell.onclick = () => doTrade("sell", sell.dataset.sell);
}

async function renderLeaderboard() {
  const data = await api("/api/leaderboard");
  const target = document.querySelector("[data-leaderboard]");
  target.innerHTML = `
    <table class="table">
      <thead><tr><th>User</th><th>Total Value</th><th>P&L</th><th>P&L %</th><th>Career</th></tr></thead>
      <tbody>
        ${data.leaderboard.map((row) => `
          <tr>
            <td>${row.email}</td>
            <td>${money(row.total_value)}</td>
            <td class="${row.pnl >= 0 ? "green" : "red"}">${signed(row.pnl, " cr")}</td>
            <td class="${row.pnl_pct >= 0 ? "green" : "red"}">${signed(row.pnl_pct, "%")}</td>
            <td class="${row.career_return >= 0 ? "green" : "red"}">${signed(row.career_return)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

bootstrap().then(() => {
  if (state.token && state.user) startLiveUpdates();
});
