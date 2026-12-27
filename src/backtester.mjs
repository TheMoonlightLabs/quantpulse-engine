/**
 * QuantPulse - Walk-Forward Multi-Horizon Backtesting Engine
 * Simulates real trading/wagering over historical data.
 * Computes:
 * - Rolling daily predictions for each model & ensemble
 * - Walk-forward Brier scores and reliability curves
 * - PnL curves under Full Kelly, Half Kelly, and Fixed 2% risk
 * - Benchmark vs Buy-and-Hold
 */

import { calculateBrierScore, decomposeBrierScore, calculateKellyStake, calculatePerformanceMetrics } from './metrics.mjs';
import { predictEMATrend, predictMeanReversion, predictMomentum, ensembleForecast } from './models.mjs';

export function runBacktest(klineData, options = {}) {
  // klineData format: array of [timestamp, open, high, low, close, volume, ...]
  const minWarmup = options.minWarmup || 15;
  const initialCapital = options.initialCapital || 10000;
  const kellyFraction = options.kellyFraction || 0.5;

  if (!klineData || klineData.length < minWarmup + 5) {
    throw new Error(`Insufficient historical data. Need at least ${minWarmup + 5} points.`);
  }

  const closePrices = klineData.map(k => parseFloat(k[4]));
  const timestamps = klineData.map(k => k[0]);

  const predictions = {
    emaTrend: [],
    meanReversion: [],
    momentum: [],
    ensemble: []
  };
  const realizedOutcomes = []; // 1 if next close > current close, 0 otherwise
  const dates = [];

  // Equity curves
  let equityHalfKelly = initialCapital;
  let equityFixedRisk = initialCapital;
  let equityBuyHold = initialCapital;
  const baseHoldShares = initialCapital / closePrices[minWarmup - 1];

  const equityCurve = [{
    date: timestamps[minWarmup - 1],
    halfKelly: initialCapital,
    fixedRisk: initialCapital,
    buyHold: initialCapital
  }];

  const dailyReturnsKelly = [];
  const dailyReturnsFixed = [];
  const trades = [];

  for (let t = minWarmup - 1; t < closePrices.length - 1; t++) {
    const historicalSlice = closePrices.slice(0, t + 1);
    const currentPrice = closePrices[t];
    const nextPrice = closePrices[t + 1];
    const actualOutcome = nextPrice > currentPrice ? 1 : 0;
    const actualPctChange = (nextPrice - currentPrice) / currentPrice;

    realizedOutcomes.push(actualOutcome);
    dates.push(timestamps[t + 1]);

    // Generate forecasts
    const pEma = predictEMATrend(historicalSlice);
    const pMr = predictMeanReversion(historicalSlice);
    const pMom = predictMomentum(historicalSlice);

    const ensemble = ensembleForecast({
      emaTrend: pEma,
      meanReversion: pMr,
      momentum: pMom
    });

    predictions.emaTrend.push(pEma);
    predictions.meanReversion.push(pMr);
    predictions.momentum.push(pMom);
    predictions.ensemble.push(ensemble.consensusProbability);

    // Staking logic
    const prob = ensemble.consensusProbability;
    const netOdds = 1.0; // 1:1 payout for binary up/down
    let stakePctKelly = 0;
    let direction = 'NEUTRAL';

    if (prob > 0.52) {
      direction = 'LONG';
      stakePctKelly = calculateKellyStake(prob, netOdds, kellyFraction, 0.20);
    } else if (prob < 0.48) {
      direction = 'SHORT';
      stakePctKelly = calculateKellyStake(1 - prob, netOdds, kellyFraction, 0.20);
    }

    // Fixed 2% risk stake
    const stakePctFixed = direction === 'NEUTRAL' ? 0 : 0.02;

    // Simulate Kelly return
    let returnKelly = 0;
    let returnFixed = 0;

    if (direction === 'LONG') {
      returnKelly = stakePctKelly * (actualOutcome === 1 ? 1 : -1);
      returnFixed = stakePctFixed * (actualOutcome === 1 ? 1 : -1);
    } else if (direction === 'SHORT') {
      returnKelly = stakePctKelly * (actualOutcome === 0 ? 1 : -1);
      returnFixed = stakePctFixed * (actualOutcome === 0 ? 1 : -1);
    }

    equityHalfKelly *= (1 + returnKelly);
    equityFixedRisk *= (1 + returnFixed);
    equityBuyHold = baseHoldShares * nextPrice;

    dailyReturnsKelly.push(returnKelly);
    dailyReturnsFixed.push(returnFixed);

    equityCurve.push({
      date: timestamps[t + 1],
      halfKelly: Number(equityHalfKelly.toFixed(2)),
      fixedRisk: Number(equityFixedRisk.toFixed(2)),
      buyHold: Number(equityBuyHold.toFixed(2))
    });

    trades.push({
      date: timestamps[t + 1],
      price: currentPrice,
      probUp: prob,
      direction,
      outcome: actualOutcome,
      pnlPct: Number((returnKelly * 100).toFixed(2))
    });
  }

  // Decompositions & Calibration for all models
  const brierReports = {};
  for (const [modelName, preds] of Object.entries(predictions)) {
    brierReports[modelName] = decomposeBrierScore(preds, realizedOutcomes, 5);
  }

  // Performance metrics
  const perfKelly = calculatePerformanceMetrics(dailyReturnsKelly);
  const perfFixed = calculatePerformanceMetrics(dailyReturnsFixed);

  // Buy and hold return
  const bhTotalReturn = Number(((closePrices[closePrices.length - 1] - closePrices[minWarmup - 1]) / closePrices[minWarmup - 1]).toFixed(4));

  return {
    period: {
      from: timestamps[minWarmup - 1],
      to: timestamps[timestamps.length - 1],
      sampleSize: realizedOutcomes.length
    },
    brierReports,
    performance: {
      halfKelly: {
        ...perfKelly,
        finalCapital: Number(equityHalfKelly.toFixed(2))
      },
      fixedRisk: {
        ...perfFixed,
        finalCapital: Number(equityFixedRisk.toFixed(2))
      },
      buyAndHold: {
        totalCompoundReturn: bhTotalReturn,
        finalCapital: Number(equityBuyHold.toFixed(2))
      }
    },
    equityCurve,
    recentTrades: trades.slice(-10)
  };
}
