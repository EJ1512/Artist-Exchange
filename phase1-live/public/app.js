"use strict";

const $ = (sel, root = document) => root.querySelector(sel);

const store = { artists: {}, order: [], selected: null, keysActive: {} };

const el = {
  avatar: $("[data-avatar]"),
  name: $("[data-name]"),
  ticker: $("[data-ticker]"),
  price: $("[data-price]"),
  change: $("[data-change]"),
  base: $("[data-base]"),
  target: $("[data-target]"),
  fairreturn: $("[data-fairreturn]"),
  line: $("[data-line]"),
  area: $("[data-area]"),
  dot: $("[data-dot]"),
  chart: $("[data-chart]"),
  switch: $("[data-switch]"),
  signals: $("[data-signals]"),
  news: $("[data-news]"),
  sources: $("[data-sources]"),
  why: $("[data-why]"),
  whyDir: $("[data-why-dir]"),
  whyText: $("[data-why-text]"),
  whyFactors: $("[data-why-factors]"),
  feed: $("[data-feed]"),
  feedStatus: $("[data-feed-status]"),
};

const W = 760;
const H = 320;
const PAD = 24;

function fmt(n, d = 2) {
  return Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}
function compact(n) {
  if (!Number.isFinite(n)) return "—";
  if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return String(n);
}
function fmtSigned(n) {
  return (n >= 0 ? "+" : "") + fmt(n);
}

function avatarStyle(a) {
  return a.image ? `background-image:url('${a.image}')` : "";
}
function avatarText(a) {
  return a.image ? "" : a.initials;
}

/* ---- chart ---------------------------------------------------------------- */
function buildPath(history) {
  if (!history || history.length < 2) return { line: "", area: "", dot: [0, 0], up: true };
  const lo = Math.min(...history);
  const hi = Math.max(...history);
  const span = hi - lo || 1;
  const n = history.length;
  const xAt = (i) => (i / (n - 1)) * W;
  const yAt = (v) => H - PAD - ((v - lo) / span) * (H - PAD * 2);

  let line = `M ${xAt(0).toFixed(1)} ${yAt(history[0]).toFixed(1)}`;
  for (let i = 1; i < n; i++) line += ` L ${xAt(i).toFixed(1)} ${yAt(history[i]).toFixed(1)}`;
  const area = `${line} L ${W} ${H} L 0 ${H} Z`;
  const up = history[n - 1] >= history[0];
  return { line, area, dot: [xAt(n - 1), yAt(history[n - 1])], up };
}

function renderChart(a) {
  const { line, area, dot, up } = buildPath(a.history);
  el.line.setAttribute("d", line);
  el.area.setAttribute("d", area);
  el.line.setAttribute("stroke", up ? "url(#stroke-up)" : "url(#stroke-down)");
  el.area.setAttribute("fill", up ? "url(#fill-up)" : "url(#fill-down)");
  el.dot.setAttribute("cx", dot[0].toFixed(1));
  el.dot.setAttribute("cy", dot[1].toFixed(1));
  el.dot.style.color = up ? "#ddffe8" : "#ff8b77";
  el.dot.setAttribute("fill", up ? "#ddffe8" : "#ffd9cf");
}

/* ---- header / metric ------------------------------------------------------ */
function renderMetric(a) {
  el.avatar.setAttribute("style", avatarStyle(a));
  el.avatar.textContent = avatarText(a);
  el.name.textContent = a.name;
  el.ticker.textContent = a.ticker;
  el.price.textContent = fmt(a.price);
  const up = a.change >= 0;
  el.change.className = "graph-change " + (up ? "up" : "down");
  el.change.innerHTML = `<i>${up ? "▲" : "▼"}</i><b>${fmt(Math.abs(a.change))}%</b>`;
  el.base.textContent = a.basePrice != null ? fmt(a.basePrice) + " pts" : "—";
  el.target.textContent = a.target != null ? fmt(a.target) + " pts" : "—";
  if (a.signals && a.signals.fairReturn != null) {
    const r = a.signals.fairReturn * 100;
    el.fairreturn.textContent = (r >= 0 ? "+" : "") + fmt(r) + "%";
    el.fairreturn.style.color = r >= 0 ? "var(--profit)" : "var(--danger)";
  }
}

/* ---- switch cards --------------------------------------------------------- */
function renderSwitch() {
  el.switch.innerHTML = "";
  for (const id of store.order) {
    const a = store.artists[id];
    const up = a.change >= 0;
    const card = document.createElement("button");
    card.className = "switch-card" + (id === store.selected ? " active" : "");
    card.setAttribute("role", "tab");
    card.innerHTML = `
      <div class="switch-top">
        <span class="switch-avatar" style="${avatarStyle(a)}">${avatarText(a)}</span>
        <div>
          <div class="switch-name">${a.name}</div>
          <div class="switch-ticker">${a.ticker}</div>
        </div>
      </div>
      <div class="switch-metric">
        <span class="switch-price">${fmt(a.price)}</span>
        <span class="switch-change ${up ? "up" : "down"}">${up ? "▲" : "▼"} ${fmt(Math.abs(a.change))}%</span>
      </div>`;
    card.addEventListener("click", () => {
      store.selected = id;
      renderAll();
    });
    el.switch.appendChild(card);
  }
}

/* ---- signals + news ------------------------------------------------------- */
function signalRow(name, src, value, sub) {
  return `<li class="signal-row">
    <span class="signal-meta"><span class="signal-name">${name}</span><span class="signal-src">${src}</span></span>
    <span class="signal-val">${value}${sub ? `<small>${sub}</small>` : ""}</span>
  </li>`;
}

function renderSignals(a) {
  const s = a.signals;
  if (!s) {
    el.signals.innerHTML = `<li class="signal-off">Fetching live data…</li>`;
    return;
  }
  const rows = [];
  if (s.gdelt) {
    const tone = s.gdelt.avgTone;
    const toneTxt = (tone >= 0 ? "+" : "") + fmt(tone) + (tone >= 0 ? "  positive" : "  negative");
    rows.push(signalRow("News sentiment", "GDELT", toneTxt));
    rows.push(signalRow("News attention", "GDELT", compact(s.gdelt.articles), "articles · 3d"));
  }
  if (s.lastfm) {
    rows.push(signalRow("Last.fm listeners", "Last.fm", compact(s.lastfm.listeners)));
    rows.push(signalRow("Last.fm plays", "Last.fm", compact(s.lastfm.playcount)));
  } else if (!store.keysActive.lastfm) {
    rows.push(signalRow("Last.fm listeners", "Last.fm", "<span class='signal-off'>add key</span>"));
  }
  // Spotify popularity/followers are trimmed for standard apps in 2025; only
  // show if the API actually returns them. (Spotify still provides the photo.)
  if (s.spotify && s.spotify.popularity != null) {
    rows.push(signalRow("Spotify popularity", "Spotify", s.spotify.popularity + " / 100"));
    rows.push(signalRow("Spotify followers", "Spotify", compact(s.spotify.followers)));
  }
  el.signals.innerHTML = rows.join("");
}

function renderNews(a) {
  const items = (a.signals && a.signals.headlines) || a.headlines || [];
  if (!items.length) {
    el.news.innerHTML = `<li class="news-empty">No recent coverage found.</li>`;
    return;
  }
  el.news.innerHTML = items
    .map(
      (h) => `<li>
        <a href="${h.url}" target="_blank" rel="noopener">${h.title || "(untitled)"}</a>
        <span class="news-domain">${h.domain || ""}</span>
      </li>`
    )
    .join("");
}

/* ---- why is it moving ----------------------------------------------------- */
function buildWhy(a) {
  const s = a.signals;
  if (!s || !s.derived) {
    return { dir: "flat", title: "Warming up", text: "Fetching live signals…", factors: [] };
  }
  const d = s.derived;
  const fr = (s.fairReturn != null ? s.fairReturn : a.fairReturn) || 0;
  const dir = fr > 0.002 ? "up" : fr < -0.002 ? "down" : "flat";
  const tone = d.toneScore || 0;
  const vol = d.volSpike || 0;
  const lis = d.listenerDelta || 0;
  const pop = d.popDelta || 0;
  const toneRaw = s.gdelt ? s.gdelt.avgTone : 0;
  const articles = s.gdelt ? s.gdelt.articles : 0;
  const dsign = tone === 0 ? 1 : Math.sign(tone);

  // each driver's signed contribution to the fair-value return (matches engine weights)
  const factors = [
    {
      key: "News sentiment",
      src: "GDELT",
      c: 0.05 * tone,
      detail:
        articles > 0
          ? `${tone >= 0 ? "positive" : "negative"} press — avg tone ${fmtSigned(toneRaw)} across ${compact(articles)} articles`
          : "no notable coverage right now",
    },
    {
      key: "News attention",
      src: "GDELT",
      c: 0.025 * vol * dsign,
      detail: `${compact(articles)} articles, coverage ${vol >= 0 ? "rising" : "cooling"}`,
    },
  ];
  if (lis) {
    factors.push({
      key: "Listener trend",
      src: "Last.fm",
      c: 0.05 * lis,
      detail: lis >= 0 ? "Last.fm listeners rising" : "Last.fm listeners slipping",
    });
  }
  if (pop) {
    factors.push({
      key: "Popularity",
      src: "Spotify",
      c: 0.04 * pop,
      detail: pop >= 0 ? "Spotify popularity ticking up" : "Spotify popularity dipping",
    });
  }

  const ranked = factors.filter((f) => Math.abs(f.c) > 1e-6).sort((x, y) => Math.abs(y.c) - Math.abs(x.c));

  let title;
  let text;
  if (dir === "flat" || ranked.length === 0) {
    title = "Holding steady";
    text = `${a.name} is trading near its listing level of ${fmt(a.basePrice)} pts — news tone is roughly neutral and the fundamentals are stable.`;
  } else {
    title = dir === "up" ? "Why it's up" : "Why it's down";
    const top = ranked[0];
    const lvl = fr > 0 ? "above" : "below";
    text = `Trading ${fmt(Math.abs(fr * 100))}% ${lvl} its ${fmt(a.basePrice)} pts listing level — driven mainly by ${top.key.toLowerCase()}: ${top.detail}.`;
  }
  return { dir, title, text, factors: ranked.slice(0, 3) };
}

function renderWhy(a) {
  const w = buildWhy(a);
  el.why.className = "why-card " + w.dir;
  const icon = w.dir === "up" ? "▲" : w.dir === "down" ? "▼" : "●";
  el.whyDir.textContent = `${icon} ${w.title}`;
  el.whyText.textContent = w.text;
  el.whyFactors.innerHTML = w.factors
    .map((f) => {
      const pos = f.c >= 0;
      return `<li class="why-factor ${pos ? "pos" : "neg"}">
        <span class="wf-arrow">${pos ? "▲" : "▼"}</span>
        <span><span class="wf-key">${f.key}<em>${f.src}</em></span>
        <span class="wf-detail">${f.detail}</span></span>
      </li>`;
    })
    .join("");
}

/* ---- live data feed (both artists, raw values) ---------------------------- */
function ago(ts) {
  if (!ts) return "no data yet";
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "updated " + s + "s ago";
  return "updated " + Math.round(s / 60) + "m ago";
}

function feedCell(dotClass, src, main, sub) {
  return `<div class="feed-cell">
    <div class="feed-cell-top"><span class="fs-dot ${dotClass}"></span><span class="fs-src">${src}</span></div>
    <div class="fs-main">${main}</div>
    <div class="fs-sub">${sub}</div>
  </div>`;
}

function renderFeed() {
  if (!store.order.length) return;
  el.feed.innerHTML = store.order
    .map((id) => {
      const a = store.artists[id];
      const s = a.signals || {};
      const g = s.gdelt;
      const l = s.lastfm;
      const hasG = g && g.articles > 0;
      const hasL = l && l.listeners > 0;

      const gMain = g ? (g.avgTone >= 0 ? "+" : "") + fmt(g.avgTone) + " tone" : "—";
      const gSub = g ? compact(g.articles) + " articles · 3d" : "no response this cycle";
      const lMain = l ? compact(l.listeners) : "—";
      const lSub = l ? compact(l.playcount) + " plays" : "no response";
      const spImg = a.image ? "ok" : "warn";
      const spMain = a.image ? "photo ✓" : "—";
      const spSub = s.spotify && s.spotify.popularity != null ? "pop " + s.spotify.popularity : "pop n/a (trimmed)";
      const eMain = a.basePrice != null ? fmt(a.basePrice) + " pts" : "—";
      const eSub = `target ${fmt(a.target)} · ${(a.signals && a.signals.fairReturn >= 0 ? "+" : "")}${fmt((a.signals ? a.signals.fairReturn : 0) * 100)}%`;

      return `<div class="feed-row">
        <div class="feed-artist">
          <span class="feed-avatar" style="${avatarStyle(a)}">${avatarText(a)}</span>
          <div><span class="fa-name">${a.name}</span><span class="fa-ago" data-ago="${s.updatedAt || ""}">${ago(s.updatedAt)}</span></div>
        </div>
        <div class="feed-cells">
          ${feedCell(hasG ? "ok" : "warn", "GDELT · news", gMain, gSub)}
          ${feedCell(hasL ? "ok" : "warn", "Last.fm", lMain, lSub)}
          ${feedCell(spImg, "Spotify", spMain, spSub)}
          ${feedCell("ok", "Engine · level", eMain, eSub)}
        </div>
      </div>`;
    })
    .join("");

  const anyData = store.order.some((id) => store.artists[id].signals);
  el.feedStatus.textContent = anyData ? "live · refreshes every 90s" : "waiting for first fetch…";
}

// keep the "updated Xs ago" labels ticking without a full re-render
function refreshAgo() {
  document.querySelectorAll("[data-ago]").forEach((node) => {
    const ts = Number(node.getAttribute("data-ago"));
    node.textContent = ago(ts || 0);
  });
}
setInterval(refreshAgo, 5000);

/* ---- render orchestration ------------------------------------------------- */
function renderAll() {
  const a = store.artists[store.selected];
  if (!a) return;
  renderMetric(a);
  renderChart(a);
  renderSwitch();
  renderWhy(a);
  renderSignals(a);
  renderNews(a);
  renderFeed();
}

/* ---- SSE ------------------------------------------------------------------ */
function ingestSnapshot(snap) {
  store.keysActive = snap.keysActive || {};
  store.order = [];
  for (const a of snap.artists) {
    store.order.push(a.id);
    store.artists[a.id] = {
      ...a,
      history: a.history || [],
      signals: a.signals || null,
    };
  }
  if (!store.selected) store.selected = store.order[0];
  const srcs = ["GDELT"];
  if (store.keysActive.spotify) srcs.push("Spotify");
  if (store.keysActive.lastfm) srcs.push("Last.fm");
  el.sources.textContent = "Sources: " + srcs.join(" · ");
  renderAll();
}

function ingestTick(data) {
  for (const id in data) {
    const a = store.artists[id];
    if (!a) continue;
    a.price = data[id].price;
    a.change = data[id].change;
    a.history.push(a.price);
    if (a.history.length > 160) a.history.shift();
  }
  // update selected chart + header; light update of switch prices
  const a = store.artists[store.selected];
  if (a) {
    renderChart(a);
    el.price.textContent = fmt(a.price);
    const up = a.change >= 0;
    el.change.className = "graph-change " + (up ? "up" : "down");
    el.change.innerHTML = `<i>${up ? "▲" : "▼"}</i><b>${fmt(Math.abs(a.change))}%</b>`;
  }
  updateSwitchPrices();
}

function updateSwitchPrices() {
  const cards = el.switch.querySelectorAll(".switch-card");
  store.order.forEach((id, i) => {
    const a = store.artists[id];
    const card = cards[i];
    if (!card) return;
    const up = a.change >= 0;
    const price = card.querySelector(".switch-price");
    const change = card.querySelector(".switch-change");
    if (price) price.textContent = fmt(a.price);
    if (change) {
      change.className = "switch-change " + (up ? "up" : "down");
      change.textContent = `${up ? "▲" : "▼"} ${fmt(Math.abs(a.change))}%`;
    }
  });
}

function ingestSignals(data) {
  for (const id in data) {
    const a = store.artists[id];
    if (!a) continue;
    a.signals = data[id];
    a.headlines = data[id].headlines || a.headlines;
    a.target = data[id].target;
    a.basePrice = data[id].basePrice;
    if (data[id].image) a.image = data[id].image;
  }
  const a = store.artists[store.selected];
  if (a) {
    renderMetric(a);
    renderWhy(a);
    renderSignals(a);
    renderNews(a);
  }
  renderFeed();
}

function connect() {
  const es = new EventSource("/api/stream");
  es.addEventListener("snapshot", (e) => ingestSnapshot(JSON.parse(e.data)));
  es.addEventListener("tick", (e) => ingestTick(JSON.parse(e.data)));
  es.addEventListener("signals", (e) => ingestSignals(JSON.parse(e.data)));
  es.onerror = () => {
    /* EventSource auto-reconnects */
  };
}

connect();
