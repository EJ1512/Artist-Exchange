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
    // Local preview: Supabase keys not set yet. Show the confirmation UI so the
    // page can be reviewed, but nothing is stored. Real inserts happen once
    // SUPABASE_URL / SUPABASE_ANON_KEY are filled in.
    console.warn("Supabase not configured - running waitlist in preview mode (no data saved).");
    return { preview: true };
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

  return { preview: false };
}

// Real, privacy-safe signup count via the waitlist_count() RPC (see
// supabase-schema.sql). Returns null when unconfigured or unavailable, so the
// UI never shows a fabricated number.
async function fetchWaitlistCount() {
  if (!configured) return null;
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/waitlist_count`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (!response.ok) return null;
    const value = await response.json();
    const count = Number(value);
    return Number.isFinite(count) ? count : null;
  } catch (error) {
    console.warn("Waitlist count unavailable:", error.message);
    return null;
  }
}

async function loadWaitlistProof() {
  const proofEl = document.querySelector("[data-waitlist-proof]");
  if (!proofEl) return;
  const count = await fetchWaitlistCount();
  // Only surface social proof once it is genuinely meaningful.
  if (count !== null && count >= 50) {
    proofEl.innerHTML = `<strong>${count.toLocaleString()}</strong> already in line`;
    proofEl.hidden = false;
  }
}

loadWaitlistProof();

const form = document.querySelector("[data-waitlist-form]");
const status = document.querySelector("[data-form-status]");
const successCard = document.querySelector("[data-waitlist-success]");
const successEmail = document.querySelector("[data-success-email]");
const successPosition = document.querySelector("[data-success-position]");
const successPositionValue = document.querySelector("[data-success-position-value]");

function revealSuccess(email) {
  if (!successCard) return;
  if (successEmail) successEmail.textContent = email;
  if (form) form.classList.add("is-dismissed");
  successCard.hidden = false;
  // Force reflow so the entry animation always plays.
  void successCard.offsetWidth;
  successCard.classList.add("is-shown");

  // Show a real queue position only when we can read a real count.
  fetchWaitlistCount().then((count) => {
    if (count !== null && successPosition && successPositionValue) {
      successPositionValue.textContent = `#${count.toLocaleString()}`;
      successPosition.hidden = false;
    }
  });
}

if (form) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const button = form.querySelector('button[type="submit"]');
    const email = String(formData.get("email") || "").trim().toLowerCase();
    const payload = {
      email,
      name: String(formData.get("name") || "").trim() || null,
      interest: WAITLIST_INTEREST,
      source: WAITLIST_SOURCE,
    };

    status.className = "form-status";
    status.textContent = "";

    if (!email || !email.includes("@") || !email.includes(".")) {
      status.classList.add("error");
      status.textContent = "Enter a valid email address.";
      return;
    }

    button.disabled = true;
    button.querySelector("span").textContent = "Joining...";

    try {
      await joinWaitlist(payload);
      revealSuccess(email);
    } catch (error) {
      console.warn(error.message);
      status.classList.add("error");
      status.textContent = "Something went wrong. Please try again.";
      button.disabled = false;
      button.querySelector("span").textContent = "Join the waitlist";
    }
  });
}

// Share / referral action on the success card.
const shareButton = document.querySelector("[data-share-button]");
const shareLabel = document.querySelector("[data-share-label]");
if (shareButton && shareLabel) {
  shareButton.addEventListener("click", async () => {
    const link = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title: "ArtEx", text: "Trade artists before they blow up.", url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
    } catch (error) {
      const temp = document.createElement("input");
      temp.value = link;
      document.body.appendChild(temp);
      temp.select();
      try { document.execCommand("copy"); } catch (copyError) { /* no-op */ }
      document.body.removeChild(temp);
    }
    shareButton.classList.add("is-copied");
    shareLabel.textContent = "Link copied";
    window.setTimeout(() => {
      shareButton.classList.remove("is-copied");
      shareLabel.textContent = "Copy invite link";
    }, 2400);
  });
}

// ── Waitlist headline cycling ─────────────────────────────
const waitlistPanel = document.querySelector('[data-panel="waitlist"]');
const headlinePhrases = document.querySelectorAll("[data-phrase]");
const waitlistCtaRow = document.querySelector("[data-waitlist-cta]");
const showFormBtn = document.querySelector("[data-show-form]");
const waitlistFormEl = document.querySelector("[data-waitlist-form]");
let headlineCycleStarted = false;

function startHeadlineCycle() {
  if (headlineCycleStarted || !headlinePhrases.length) return;
  headlineCycleStarted = true;

  let current = 0;
  let ctaShown = false;
  headlinePhrases[current].classList.add("is-active");

  function advance() {
    const leaving = current;
    current = (current + 1) % headlinePhrases.length;

    headlinePhrases[leaving].classList.add("is-exiting");
    headlinePhrases[leaving].classList.remove("is-active");

    window.setTimeout(() => {
      headlinePhrases[leaving].classList.remove("is-exiting");
      headlinePhrases[current].classList.add("is-active");

      if (!ctaShown && current === headlinePhrases.length - 1) {
        ctaShown = true;
        window.setTimeout(() => {
          if (waitlistCtaRow) waitlistCtaRow.classList.add("is-visible");
        }, 2000);
      }

      window.setTimeout(advance, 2800);
    }, 480);
  }

  window.setTimeout(advance, 2800);
}

if (waitlistPanel) {
  new MutationObserver(() => {
    if (waitlistPanel.classList.contains("is-active")) {
      window.setTimeout(startHeadlineCycle, 1100);
    }
  }).observe(waitlistPanel, { attributes: true, attributeFilter: ["class"] });

  if (waitlistPanel.classList.contains("is-active")) {
    window.setTimeout(startHeadlineCycle, 1100);
  }
}

if (showFormBtn && waitlistFormEl) {
  showFormBtn.addEventListener("click", () => {
    waitlistFormEl.classList.add("is-revealed");
    window.setTimeout(() => {
      waitlistFormEl.querySelector('input[name="email"]')?.focus({ preventScroll: true });
    }, 700);
  });
}

const formingPriceEl = document.querySelector("[data-forming-price]");
if (formingPriceEl) {
  const priceBase = 42.18;
  let formingTarget = priceBase;
  let formingCurrent = priceBase;

  window.setInterval(() => {
    formingTarget = priceBase + (Math.random() * 4.2 - 0.8);
  }, 3000);

  (function tickForming() {
    const diff = formingTarget - formingCurrent;
    if (Math.abs(diff) > 0.005) {
      formingCurrent += diff * 0.055;
      formingPriceEl.textContent = formingCurrent.toFixed(2);
    }
    window.requestAnimationFrame(tickForming);
  }());
}
