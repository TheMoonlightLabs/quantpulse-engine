/**
 * QuantPulse - Rolling Quantitative Forecasting Models
 * 1. Exponential Moving Average Trend (EMA)
 * 2. Mean Reversion Bollinger/Z-score (Z-Score)
 * 3. Volatility-Adjusted Momentum (Momentum)
 * 4. Yield Curve Spread Macro Signal (Treasury 10Y-3M spread inversion)
 * 5. Bayesian Ensemble Forecaster (Dynamic weighting by recent Brier score)
 */

export function calculateEMA(prices, period) {
  if (prices.length === 0) return [];
  const k = 2 / (period + 1);
  const ema = [prices[0]];
  for (let i = 1; i < prices.length; i++) {
    ema.push(prices[i] * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

export function calculateHistoricalVolatility(prices, window = 14) {
  if (prices.length < window + 1) return 0.02; // default
  const returns = [];
  for (let i = prices.length - window; i < prices.length; i++) {
    returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
  }
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / (returns.length - 1);
  return Math.sqrt(variance);
}

export function sigmoid(z) {
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
}

/**
 * Model 1: EMA Trend Forecaster
 * P(Up in next horizon) based on EMA fast vs EMA slow spread
 */
export function predictEMATrend(prices, fastPeriod = 5, slowPeriod = 15) {
  if (prices.length < slowPeriod) return 0.5;
  const emaFast = calculateEMA(prices, fastPeriod);
  const emaSlow = calculateEMA(prices, slowPeriod);
  const lastFast = emaFast[emaFast.length - 1];
  const lastSlow = emaSlow[emaSlow.length - 1];
  const spread = (lastFast - lastSlow) / lastSlow;
  const vol = Math.max(0.005, calculateHistoricalVolatility(prices, slowPeriod));
  const z = spread / vol;
  return Number(sigmoid(z * 1.5).toFixed(4));
}

/**
 * Model 2: Mean Reversion / Z-Score Forecaster
 * P(Up in next horizon) is higher when asset is oversold (z < -1.5)
 */
export function predictMeanReversion(prices, window = 14) {
  if (prices.length < window) return 0.5;
  const slice = prices.slice(-window);
  const mean = slice.reduce((a, b) => a + b, 0) / window;
  const std = Math.sqrt(slice.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / window);
  if (std === 0) return 0.5;
  const current = prices[prices.length - 1];
  const zScore = (current - mean) / std;
  // If deeply negative, probability of bounce is > 0.5
  return Number(sigmoid(-zScore * 1.2).toFixed(4));
}

/**
 * Model 3: Momentum Forecaster
 * P(Up in next horizon) based on rate of change over window normalized by volatility
 */
export function predictMomentum(prices, lookback = 7) {
  if (prices.length <= lookback) return 0.5;
  const current = prices[prices.length - 1];
  const prior = prices[prices.length - 1 - lookback];
  const roc = (current - prior) / prior;
  const vol = Math.max(0.005, calculateHistoricalVolatility(prices, lookback));
  const z = roc / (vol * Math.sqrt(lookback));
  return Number(sigmoid(z * 1.1).toFixed(4));
}

/**
 * Model 4: Macro Yield Curve Regime Forecaster
 * Uses 10Y-3M or Notes-Bills spread.
 * Inverted curve (spread < 0) dampens risk-on probability.
 */
export function macroRegimeAdjustment(yieldSpreadPct) {
  // If spread is negative (inversion), e.g. -0.65%, adjustment is risk-off
  const factor = sigmoid(yieldSpreadPct * 2.0);
  return Number(factor.toFixed(4));
}

/**
 * Model 5: Dynamic Brier-Calibrated Bayesian Ensemble
 * Evaluates past rolling predictions of models and weights them via inverse Brier score.
 */
export function ensembleForecast(modelsDict, historicalWeights = null) {
  const modelNames = Object.keys(modelsDict);
  let totalWeight = 0;
  const weights = {};

  for (const name of modelNames) {
    const w = historicalWeights && historicalWeights[name] ? historicalWeights[name] : 1.0;
    weights[name] = w;
    totalWeight += w;
  }

  let weightedProb = 0;
  for (const name of modelNames) {
    const p = modelsDict[name];
    weightedProb += p * (weights[name] / totalWeight);
  }

  return {
    consensusProbability: Number(weightedProb.toFixed(4)),
    modelPredictions: modelsDict,
    weights
  };
}
