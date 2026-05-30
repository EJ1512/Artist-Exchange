"use strict";

const FACTORS = ["market_pressure", "listener", "sentiment", "momentum", "event"];

const BASE_WEIGHTS = {
  market_pressure: 0.35,
  listener: 0.25,
  sentiment: 0.18,
  momentum: 0.12,
  event: 0.10,
};

const LOW_LIQUIDITY_MARKET_WEIGHT = 0.15;

const MAX_SINGLE_WEIGHT = {
  market_pressure: 0.60,
  listener: 0.45,
  sentiment: 0.40,
  momentum: 0.30,
  event: 0.25,
};

const CGI_WEIGHTS = {
  monthly_listeners: 0.35,
  monthly_streams: 0.25,
  youtube_subscribers: 0.15,
  instagram_followers: 0.15,
  tiktok_sounds: 0.10,
};

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function normalizeTo100(value, expectedMin, expectedMax) {
  if (expectedMax === expectedMin) return 50;
  const clipped = clamp(value, expectedMin, expectedMax);
  return clamp((100 * (clipped - expectedMin)) / (expectedMax - expectedMin), 0, 100);
}

function round(value, places = 4) {
  const m = 10 ** places;
  return Math.round(value * m) / m;
}

function initialPrice(monthlyListeners, basePrice = 1) {
  return round(basePrice * Math.max(1, monthlyListeners) ** 0.3, 2);
}

function calculateCgi(baseline, current) {
  let cgi = 0;
  for (const [metric, weight] of Object.entries(CGI_WEIGHTS)) {
    const base = Number(baseline[metric] || 0);
    const now = Number(current[metric] || 0);
    const ratio = base > 0 && now > 0 ? Math.log(now / base) : 0;
    cgi += ratio * weight;
  }
  return cgi;
}

function calculateSensitivity(listeners) {
  const safeListeners = Math.max(1, listeners || 1);
  return 0.08 + 0.17 / (1 + Math.exp(2 * (Math.log10(safeListeners) - 6)));
}

function volumeMultiplier(todayVolume, history = []) {
  const usable = history.filter(Number.isFinite);
  if (usable.length < 2) return 1;
  const avg = usable.reduce((sum, v) => sum + v, 0) / usable.length;
  const variance = usable.reduce((sum, v) => sum + (v - avg) ** 2, 0) / usable.length;
  const std = Math.sqrt(variance);
  if (std === 0) return 1;
  const zScore = (todayVolume - avg) / std;
  return 1 + 0.8 / (1 + Math.exp(-zScore));
}

function sentimentMultiplier(todayMentions, baselineMentions, sentimentPolarity) {
  const mentionMult = baselineMentions > 0 ? Math.log(1 + todayMentions / baselineMentions) : 1;
  const polarityConfidence = Math.abs(clamp(sentimentPolarity, -1, 1));
  return Math.min(mentionMult * polarityConfidence, 2.5);
}

function freshnessMultiplier(hoursOld, halfLifeHours) {
  if (!Number.isFinite(hoursOld) || hoursOld < 0) return 1;
  if (!Number.isFinite(halfLifeHours) || halfLifeHours <= 0) return 1;
  return Math.exp(-hoursOld / halfLifeHours);
}

function neutralFactor(reason = "missing data") {
  return {
    score: 50,
    confidence: 0,
    freshness_hours: 0,
    source_reliability: 1,
    manipulation_risk: 0,
    explanation: reason,
  };
}

function sanitizeFactor(factor) {
  if (!factor) return neutralFactor();
  return {
    score: clamp(Number(factor.score), 0, 100),
    confidence: clamp(factor.confidence ?? 1, 0, 1),
    freshness_hours: Math.max(0, Number(factor.freshness_hours ?? 0)),
    source_reliability: clamp(factor.source_reliability ?? 1, 0, 1),
    manipulation_risk: clamp(factor.manipulation_risk ?? 0, 0, 1),
    explanation: factor.explanation || "",
  };
}

function calculateMarketPressure(metrics, volumeHistory) {
  const buyVolume = Number(metrics.buy_volume || 0);
  const sellVolume = Number(metrics.sell_volume || 0);
  const totalVolume = Math.max(0, buyVolume + sellVolume);
  const dailyTrades = Number(metrics.daily_trades || 0);
  const uniqueTraders = Number(metrics.unique_traders || 0);

  const imbalance = totalVolume > 0 ? (buyVolume - sellVolume) / totalVolume : 0;
  const buySellImbalanceScore = 50 + imbalance * 50;
  const zScoreLike = normalizeTo100(volumeMultiplier(totalVolume, volumeHistory), 1, 1.8);
  const uniqueTraderScore = normalizeTo100(uniqueTraders, 0, 50);
  const tradeCountScore = normalizeTo100(dailyTrades, 0, 100);

  const lowUniqueTraderPenalty = dailyTrades >= 10 && uniqueTraders <= 3 ? 0.35 : 0;
  const score =
    0.40 * buySellImbalanceScore +
    0.25 * zScoreLike +
    0.20 * uniqueTraderScore +
    0.15 * tradeCountScore;

  return {
    score: clamp(score * (1 - lowUniqueTraderPenalty), 0, 100),
    confidence: dailyTrades > 0 ? clamp(uniqueTraders / Math.max(5, dailyTrades / 2), 0.15, 1) : 0,
    freshness_hours: 0,
    source_reliability: 1,
    manipulation_risk: lowUniqueTraderPenalty,
    explanation: "Buy/sell imbalance, volume abnormality, unique traders, and liquidity.",
  };
}

function calculateFactorScores(artist, metrics, volumeHistory = []) {
  const current = metrics.current || metrics;
  const previous = metrics.previous || {};
  const currentListeners = Number(current.monthly_listeners || 0);
  const previousListeners = Number(previous.monthly_listeners || artist.baseline.monthly_listeners || 0);
  const rawGrowth = previousListeners > 0 ? (currentListeners - previousListeners) / previousListeners : 0;
  const listenerConfidence = 1 - 1 / (1 + Math.max(0, currentListeners) / 50000);
  const listenerAdjustedGrowth = rawGrowth * listenerConfidence;
  const sentimentPolarity = clamp(Number(metrics.sentiment_polarity ?? 0), -1, 1);
  const streamGrowth =
    previous.monthly_streams > 0
      ? (Number(current.monthly_streams || 0) - Number(previous.monthly_streams || 0)) / previous.monthly_streams
      : 0;

  return {
    market_pressure: calculateMarketPressure(metrics, volumeHistory),
    listener: {
      score: normalizeTo100(listenerAdjustedGrowth, -0.5, 2.0),
      confidence: listenerConfidence,
      freshness_hours: Number(metrics.listener_freshness_hours ?? 24),
      source_reliability: 0.9,
      manipulation_risk: clamp(metrics.bot_stream_risk ?? 0, 0, 1),
      explanation: "Listener growth adjusted by artist-size confidence.",
    },
    sentiment: {
      score: normalizeTo100(sentimentPolarity, -1, 1),
      confidence: Math.abs(sentimentPolarity),
      freshness_hours: Number(metrics.sentiment_freshness_hours ?? 6),
      source_reliability: 0.75,
      manipulation_risk: clamp(metrics.sentiment_bomb_risk ?? 0, 0, 1),
      explanation: "Public sentiment polarity remapped from -1..1 to 0..100.",
    },
    momentum: {
      score: normalizeTo100((rawGrowth + streamGrowth) / 2, -0.4, 1.4),
      confidence: clamp((listenerConfidence + 0.7) / 2, 0, 1),
      freshness_hours: Number(metrics.momentum_freshness_hours ?? 24),
      source_reliability: 0.85,
      manipulation_risk: clamp(metrics.momentum_risk ?? 0, 0, 1),
      explanation: "Blended listener and stream growth rate.",
    },
    event: {
      score: normalizeTo100(Number(metrics.event_impact || 0), 0, 10),
      confidence: Number(metrics.event_impact || 0) > 0 ? 0.85 : 0.35,
      freshness_hours: Number(metrics.event_freshness_hours ?? 72),
      source_reliability: 0.8,
      manipulation_risk: clamp(metrics.fake_news_risk ?? 0, 0, 1),
      explanation: "Release, tour, collaboration, award, or news event strength.",
    },
  };
}

function calculateDynamicWeights(context) {
  const {
    dailyTrades = 0,
    todayVolume = 0,
    volumeHistory = [],
    todayMentions = 0,
    baselineMentions = 0,
    sentimentPolarity = 0,
    factors = {},
  } = context;

  const volMult = volumeMultiplier(todayVolume, volumeHistory);
  const sentMult = sentimentMultiplier(todayMentions, baselineMentions, sentimentPolarity);
  const signalMultipliers = {
    market_pressure: volMult,
    listener: 1,
    sentiment: sentMult,
    momentum: 1,
    event: 1,
  };

  const halfLives = {
    market_pressure: 6,
    listener: 48,
    sentiment: 12,
    momentum: 24,
    event: 168,
  };

  const raw = {};
  for (const key of FACTORS) {
    const factor = sanitizeFactor(factors[key]);
    const base = key === "market_pressure" && dailyTrades < 50 ? LOW_LIQUIDITY_MARKET_WEIGHT : BASE_WEIGHTS[key];
    const effective =
      base *
      signalMultipliers[key] *
      factor.confidence *
      freshnessMultiplier(factor.freshness_hours, halfLives[key]) *
      factor.source_reliability *
      (1 - factor.manipulation_risk);
    raw[key] = Math.min(effective, MAX_SINGLE_WEIGHT[key]);
  }

  let total = Object.values(raw).reduce((sum, v) => sum + v, 0);
  if (total <= 0) {
    for (const key of FACTORS) raw[key] = BASE_WEIGHTS[key];
    total = Object.values(raw).reduce((sum, v) => sum + v, 0);
  }

  const weights = {};
  for (const key of FACTORS) weights[key] = raw[key] / total;
  return { weights, volume_multiplier: volMult, sentiment_multiplier: sentMult };
}

function calculateComposite(factors, weights) {
  return FACTORS.reduce((sum, key) => sum + sanitizeFactor(factors[key]).score * weights[key], 0);
}

function detectRegime(metrics, factors, dailyTrades, volumeHistory) {
  const flags = [];
  const todayVolume = Number(metrics.buy_volume || 0) + Number(metrics.sell_volume || 0);
  if (dailyTrades < 50) flags.push("low_liquidity");
  if (volumeMultiplier(todayVolume, volumeHistory) > 1.65) flags.push("unusual_volume");
  if (sanitizeFactor(factors.sentiment).score >= 80 || sanitizeFactor(factors.sentiment).score <= 20) {
    flags.push("strong_sentiment");
  }
  if (Number(metrics.event_impact || 0) >= 7) flags.push("major_event");
  if (Object.values(factors).some((factor) => sanitizeFactor(factor).manipulation_risk >= 0.5)) {
    flags.push("manipulation_risk");
  }
  return flags;
}

function applyWeeklyCareerFloorCap(rawCareerFloor, previousCareerFloor) {
  if (!previousCareerFloor || previousCareerFloor <= 0) return rawCareerFloor;
  const min = previousCareerFloor * 0.95;
  const max = previousCareerFloor * 1.05;
  return clamp(rawCareerFloor, min, max);
}

function calculatePrice({ artist, metrics, volumeHistory = [], previousPriceRecord = null, formulaVersion = "phase1-v1" }) {
  const current = metrics.current || metrics;
  const baselinePrice = Number(artist.baseline_price || initialPrice(artist.baseline.monthly_listeners));
  const rawCgi = calculateCgi(artist.baseline, current);
  const rawCareerFloor = Math.max(baselinePrice * 0.2, baselinePrice * (1 + rawCgi));
  const careerFloor = applyWeeklyCareerFloorCap(rawCareerFloor, previousPriceRecord?.career_floor);
  const appliedCgi = careerFloor / baselinePrice - 1;
  const factors = calculateFactorScores(artist, metrics, volumeHistory);
  const todayVolume = Number(metrics.buy_volume || 0) + Number(metrics.sell_volume || 0);
  const dailyTrades = Number(metrics.daily_trades || 0);
  const dynamic = calculateDynamicWeights({
    dailyTrades,
    todayVolume,
    volumeHistory,
    todayMentions: Number(metrics.today_mentions || 0),
    baselineMentions: Number(metrics.baseline_mentions || artist.baseline_mentions || 1),
    sentimentPolarity: Number(metrics.sentiment_polarity || 0),
    factors,
  });
  const composite = calculateComposite(factors, dynamic.weights);
  const sensitivity = calculateSensitivity(current.monthly_listeners || artist.baseline.monthly_listeners);
  const uncappedAdjustment = careerFloor * (((composite - 50) / 50) * sensitivity);
  const maxDailyMove = careerFloor * 0.1;
  const momentumAdjustment = clamp(uncappedAdjustment, -maxDailyMove, maxDailyMove);
  const price = Math.max(0.01, careerFloor + momentumAdjustment);
  const anomalyFlags = detectRegime(metrics, factors, dailyTrades, volumeHistory);
  const circuitBreakers = [];
  if (momentumAdjustment !== uncappedAdjustment) circuitBreakers.push("daily_momentum_cap");
  if (careerFloor !== rawCareerFloor) circuitBreakers.push("weekly_career_floor_cap");
  if (dailyTrades < 50) circuitBreakers.push("liquidity_floor");

  return {
    formula_version: formulaVersion,
    price: round(price, 2),
    career_floor: round(careerFloor, 2),
    momentum_adjustment: round(momentumAdjustment, 2),
    raw_cgi: round(rawCgi, 6),
    applied_cgi: round(appliedCgi, 6),
    composite_score: round(composite, 4),
    sensitivity: round(sensitivity, 6),
    factor_scores: Object.fromEntries(Object.entries(factors).map(([key, value]) => [key, sanitizeFactor(value)])),
    dynamic_weights: Object.fromEntries(Object.entries(dynamic.weights).map(([key, value]) => [key, round(value, 6)])),
    volume_multiplier: round(dynamic.volume_multiplier, 6),
    sentiment_multiplier: round(dynamic.sentiment_multiplier, 6),
    circuit_breakers_applied: circuitBreakers,
    anomaly_flags: anomalyFlags,
  };
}

module.exports = {
  FACTORS,
  clamp,
  normalizeTo100,
  initialPrice,
  calculateCgi,
  calculateSensitivity,
  volumeMultiplier,
  sentimentMultiplier,
  freshnessMultiplier,
  calculateFactorScores,
  calculateDynamicWeights,
  calculateComposite,
  calculatePrice,
};
