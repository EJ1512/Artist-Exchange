"use strict";

document.documentElement.classList.add("has-js");

const SUPABASE_URL = "https://YOUR_PROJECT.supabase.co";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
const WAITLIST_SOURCE = "artex_landing_page";
const WAITLIST_INTEREST = "General ArtEx waitlist";

const ARTIST_SIGNALS = [
  {
    name: "Drake",
    code: "DRKE",
    subtitle: "Mainstream demand rising",
    priceStart: 38.84,
    priceEnd: 40.52,
    image: "https://i.scdn.co/image/ab6761610000e5eb4293385d324db8558179afd9",
    points: createMarketPoints(13, 292, 136, 84, [
      { at: 0.18, depth: -40, width: 0.035 },
      { at: 0.36, depth: 48, width: 0.055 },
      { at: 0.58, depth: 32, width: 0.045 },
      { at: 0.82, depth: -34, width: 0.05 },
    ]),
  },
  {
    name: "Kanye West",
    code: "KWST",
    subtitle: "Market energy rising",
    priceStart: 31.26,
    priceEnd: 34.18,
    image: "https://i.scdn.co/image/ab6761610000e5eb6e835a500e791bf9c27a422a",
    points: createMarketPoints(27, 304, 142, 96, [
      { at: 0.12, depth: 34, width: 0.035 },
      { at: 0.28, depth: -48, width: 0.04 },
      { at: 0.47, depth: 50, width: 0.06 },
      { at: 0.72, depth: -42, width: 0.045 },
      { at: 0.89, depth: 30, width: 0.035 },
    ]),
  },
  {
    name: "SZA",
    code: "SZA",
    subtitle: "Fan conviction rising",
    priceStart: 27.65,
    priceEnd: 30.24,
    image: "https://i.scdn.co/image/ab6761610000e5ebfd0a9fb6c252a3ba44079acf",
    points: createMarketPoints(41, 286, 128, 72, [
      { at: 0.2, depth: 42, width: 0.045 },
      { at: 0.34, depth: -36, width: 0.04 },
      { at: 0.52, depth: 46, width: 0.05 },
      { at: 0.76, depth: -32, width: 0.05 },
    ]),
  },
];

function seededRandom(seed) {
  let value = seed % 2147483647;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function createMarketPoints(seed, startY, endY, volatility, shocks) {
  const random = seededRandom(seed);
  const count = 92;
  const points = [];
  let price = startY;

  for (let index = 0; index < count; index += 1) {
    const t = index / (count - 1);
    const baseline = startY + (endY - startY) * t;
    const pullToTrend = (baseline - price) * 0.16;
    const noise = (random() - 0.5) * volatility * (0.62 + random() * 0.78);
    const microMove = Math.sin(t * Math.PI * 18 + seed) * volatility * 0.08;
    const shockMove = shocks.reduce((total, shock) => {
      const distance = (t - shock.at) / shock.width;
      return total + shock.depth * Math.exp(-distance * distance);
    }, 0);

    price += pullToTrend + noise * 0.34 + microMove;
    const y = Math.max(72, Math.min(318, price + shockMove));
    points.push({ x: Math.round(t * 724), y: Math.round(y) });
  }

  points[0] = { x: 0, y: startY };
  points[points.length - 1] = { x: 724, y: endY };
  return points;
}

const configured =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR_PROJECT") &&
  SUPABASE_ANON_KEY &&
  !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");

const panels = Array.from(document.querySelectorAll("[data-panel]"));
const panelLinks = Array.from(document.querySelectorAll('a[href^="#"]'));
let activePanelIndex = 0;
let panelLocked = false;
let touchStartY = 0;
let revealTimer = 0;

function revealPanelContent(panel) {
  window.clearTimeout(revealTimer);

  panels.forEach((item) => {
    if (item === panel) return;
    item.querySelectorAll(".reveal").forEach((element) => element.classList.remove("in-view"));
  });

  revealTimer = window.setTimeout(() => {
    panel.querySelectorAll(".reveal").forEach((element) => element.classList.add("in-view"));
  }, 80);
}

function setActivePanel(index) {
  if (!panels.length) return;

  const nextIndex = Math.max(0, Math.min(index, panels.length - 1));
  if (nextIndex === activePanelIndex && panels[nextIndex].classList.contains("is-active")) return;

  const previousIndex = activePanelIndex;
  activePanelIndex = nextIndex;
  document.documentElement.classList.toggle("panel-forward", previousIndex < activePanelIndex);
  document.documentElement.classList.toggle("panel-backward", previousIndex > activePanelIndex);

  panels.forEach((panel, panelIndex) => {
    panel.classList.toggle("is-active", panelIndex === activePanelIndex);
    panel.classList.toggle("is-before", panelIndex < activePanelIndex);
    panel.classList.toggle("is-after", panelIndex > activePanelIndex);
  });

  revealPanelContent(panels[activePanelIndex]);

  const activeId = panels[activePanelIndex].id || "top";
  if (window.location.hash !== `#${activeId}`) {
    history.replaceState(null, "", activeId === "top" ? window.location.pathname : `#${activeId}`);
  }
}

function movePanel(direction) {
  if (panelLocked || !panels.length) return;

  const nextIndex = activePanelIndex + direction;
  if (nextIndex < 0 || nextIndex >= panels.length) return;

  panelLocked = true;
  setActivePanel(nextIndex);
  window.setTimeout(() => {
    panelLocked = false;
  }, 1320);
}

function getPanelIndexFromHash(hash) {
  const id = hash.replace("#", "");
  if (!id || id === "top") return 0;
  const index = panels.findIndex((panel) => panel.id === id);
  return index >= 0 ? index : 0;
}

if (panels.length) {
  const startIndex = getPanelIndexFromHash(window.location.hash);
  activePanelIndex = -1;
  setActivePanel(startIndex);

  window.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (Math.abs(event.deltaY) < 18) return;
      movePanel(event.deltaY > 0 ? 1 : -1);
    },
    { passive: false }
  );

  window.addEventListener("keydown", (event) => {
    if (["ArrowDown", "PageDown", " "].includes(event.key)) {
      event.preventDefault();
      movePanel(1);
    }

    if (["ArrowUp", "PageUp"].includes(event.key)) {
      event.preventDefault();
      movePanel(-1);
    }
  });

  window.addEventListener(
    "touchstart",
    (event) => {
      touchStartY = event.touches[0].clientY;
    },
    { passive: true }
  );

  window.addEventListener(
    "touchmove",
    (event) => {
      event.preventDefault();
      const touchY = event.touches[0].clientY;
      const delta = touchStartY - touchY;
      if (Math.abs(delta) < 46) return;
      movePanel(delta > 0 ? 1 : -1);
      touchStartY = touchY;
    },
    { passive: false }
  );

  panelLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      const targetIndex = getPanelIndexFromHash(link.getAttribute("href"));
      event.preventDefault();
      setActivePanel(targetIndex);
    });
  });
}

document.querySelectorAll(".tilt").forEach((card) => {
  card.addEventListener("pointermove", (event) => {
    const bounds = card.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    card.style.transform = `perspective(900px) rotateX(${y * -4}deg) rotateY(${x * 5}deg) translateY(-5px)`;
  });

  card.addEventListener("pointerleave", () => {
    card.style.transform = "";
  });
});

const previewPanel = document.querySelector(".exchange-panel");
const graphAvatar = document.querySelector("[data-graph-avatar]");
const graphName = document.querySelector("[data-graph-name]");
const graphPrice = document.querySelector("[data-graph-price]");
const trendChart = document.querySelector("[data-trend-chart]");
const trendPaths = document.querySelectorAll("[data-trend-line], [data-trend-glow], [data-trend-scan]");
const trendDrawPaths = document.querySelectorAll("[data-trend-line], [data-trend-glow]");
const trendScan = document.querySelector("[data-trend-scan]");
const trendDot = document.querySelector("[data-trend-dot]");
let trendRevealTimer = 0;
let trendFrame = 0;
let priceTickTimer = 0;

function pointsToPath(points) {
  if (!points.length) return "";
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x} ${point.y}`).join(" ");
}

function setTrendPath(points) {
  const d = pointsToPath(points);
  trendPaths.forEach((path) => {
    path.setAttribute("d", d);
  });

  if (trendDot && points.length) {
    const lastPoint = points[points.length - 1];
    trendDot.setAttribute("cx", lastPoint.x);
    trendDot.setAttribute("cy", lastPoint.y);

    if (points.length > 1) {
      trendDot.style.opacity = "0.95";
    }
  }
}

function prepareTrendForDraw(points) {
  window.clearTimeout(trendRevealTimer);
  window.clearTimeout(priceTickTimer);
  window.cancelAnimationFrame(trendFrame);

  trendPaths.forEach((path) => {
    path.style.transition = "none";
    path.style.strokeDasharray = "";
    path.style.strokeDashoffset = "";
  });

  setTrendPath(points.slice(0, 1));

  trendDrawPaths.forEach((path) => {
    path.style.opacity = path.hasAttribute("data-trend-glow") ? "0.22" : "1";
  });

  if (trendScan) {
    trendScan.style.animation = "none";
    trendScan.style.opacity = "0";
    trendScan.setAttribute("d", "");
    trendScan.getBoundingClientRect();
  }

  if (trendDot) {
    trendDot.style.animation = "none";
    trendDot.style.opacity = "0";
    trendDot.getBoundingClientRect();
  }
}

function createPriceTicks(points, priceStart, priceEnd) {
  if (!points.length) return [];

  const ys = points.map((point) => point.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const yRange = Math.max(1, maxY - minY);
  const startLevel = (maxY - points[0].y) / yRange;
  const priceRange = priceEnd - priceStart;

  return points.map((point, index) => {
    if (index === 0) return priceStart;
    if (index === points.length - 1) return priceEnd;

    const progress = index / (points.length - 1);
    const trendValue = priceStart + priceRange * progress;
    const level = (maxY - point.y) / yRange;
    const previousPoint = points[index - 1];
    const localMove = (previousPoint.y - point.y) / yRange;
    const tickValue =
      trendValue +
      (level - startLevel) * priceRange * 0.42 +
      localMove * priceRange * 0.85;

    return Math.max(priceStart * 0.94, Math.min(priceEnd * 1.08, tickValue));
  });
}

function startTrendDraw(points, priceStart, priceEnd) {
  const duration = 4300;
  const start = performance.now();
  const shouldAnimatePrice =
    graphPrice &&
    Number.isFinite(priceStart) &&
    Number.isFinite(priceEnd);
  const priceTicks = shouldAnimatePrice ? createPriceTicks(points, priceStart, priceEnd) : [];
  let lastVisibleCount = 0;
  let lastPriceValue = priceStart;

  if (shouldAnimatePrice) {
    graphPrice.textContent = priceStart.toFixed(2);
    graphPrice.classList.remove("is-rising");
    graphPrice.classList.remove("is-tick-up", "is-tick-down");
    graphPrice.getBoundingClientRect();
    graphPrice.classList.add("is-rising");
  }

  window.requestAnimationFrame(() => {
    function frame(now) {
      const progress = Math.min((now - start) / duration, 1);
      const visibleCount = Math.max(2, Math.ceil(progress * points.length));
      const visiblePoints = points.slice(0, visibleCount);

      setTrendPath(visiblePoints);

      if (shouldAnimatePrice && visibleCount !== lastVisibleCount) {
        const tickIndex = Math.min(priceTicks.length - 1, visibleCount - 1);
        const value = priceTicks[tickIndex];
        graphPrice.textContent = value.toFixed(2);
        graphPrice.classList.remove("is-tick-up", "is-tick-down");
        graphPrice.classList.add(value >= lastPriceValue ? "is-tick-up" : "is-tick-down");
        window.clearTimeout(priceTickTimer);
        priceTickTimer = window.setTimeout(() => {
          graphPrice.classList.remove("is-tick-up", "is-tick-down");
        }, 72);
        lastPriceValue = value;
        lastVisibleCount = visibleCount;
      }

      if (progress < 1) {
        trendFrame = window.requestAnimationFrame(frame);
        return;
      }

      trendRevealTimer = window.setTimeout(() => {
        if (trendScan) {
          trendScan.setAttribute("d", pointsToPath(points));
          trendScan.style.opacity = "";
          trendScan.style.animation = "signalTravel 4.2s ease-in-out infinite";
        }

        if (trendDot) {
          trendDot.style.opacity = "";
          trendDot.style.animation = "";
        }
      }, 120);
    }

    trendFrame = window.requestAnimationFrame(frame);
  });
}

function drawTrendFromStart(points, priceStart, priceEnd) {
  prepareTrendForDraw(points);
  startTrendDraw(points, priceStart, priceEnd);
}

function applyArtistSignal(index) {
  const artist = ARTIST_SIGNALS[index % ARTIST_SIGNALS.length];
  if (!previewPanel || !artist) return;

  previewPanel.classList.add("is-switching");

  window.setTimeout(() => {
    [graphAvatar].forEach((image) => {
      if (!image) return;
      image.src = artist.image;
      image.alt = `${artist.code} Spotify artist profile image`;
    });

    if (graphName) graphName.textContent = artist.code;

    prepareTrendForDraw(artist.points);
    previewPanel.classList.remove("is-switching");
    startTrendDraw(artist.points, artist.priceStart, artist.priceEnd);
  }, 720);
}

if (trendChart) {
  const initialArtist = ARTIST_SIGNALS[0];
  drawTrendFromStart(initialArtist.points, initialArtist.priceStart, initialArtist.priceEnd);
}

if (previewPanel && ARTIST_SIGNALS.length > 1) {
  let artistIndex = 0;
  window.setInterval(() => {
    artistIndex = (artistIndex + 1) % ARTIST_SIGNALS.length;
    applyArtistSignal(artistIndex);
  }, 5200);
}

async function joinWaitlist(payload) {
  if (!configured) {
    throw new Error("Supabase is not configured.");
  }

  const response = await fetch(`${SUPABASE_URL}/rest/v1/waitlist`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok && response.status !== 409) {
    throw new Error("Waitlist insert failed.");
  }
}

const form = document.querySelector("[data-waitlist-form]");
const status = document.querySelector("[data-form-status]");

if (form) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const button = form.querySelector("button");
    const payload = {
      email: String(formData.get("email") || "").trim().toLowerCase(),
      name: String(formData.get("name") || "").trim() || null,
      interest: WAITLIST_INTEREST,
      source: WAITLIST_SOURCE,
    };

    status.className = "form-status";
    status.textContent = "";
    button.disabled = true;
    button.querySelector("span").textContent = "Joining...";

    try {
      await joinWaitlist(payload);
      status.classList.add("success");
      status.textContent = "You're on the waitlist. We'll keep you updated.";
      form.reset();
    } catch (error) {
      console.warn(error.message);
      status.classList.add("error");
      status.textContent = "Something went wrong. Please try again.";
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = "Join the waitlist";
    }
  });
}
