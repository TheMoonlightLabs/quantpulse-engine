import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateBrierScore,
  calculateLogLoss,
  decomposeBrierScore,
  calculateKellyStake,
  calculatePerformanceMetrics
} from '../src/metrics.mjs';

import {
  calculateEMA,
  calculateHistoricalVolatility,
  predictEMATrend,
  predictMeanReversion,
  predictMomentum,
  macroRegimeAdjustment,
  ensembleForecast
} from '../src/models.mjs';

import { runBacktest } from '../src/backtester.mjs';

test('1. Brier Score & Murphy Decomposition', () => {
  const preds = [0.9, 0.8, 0.4, 0.1, 0.2];
  const outcomes = [1, 1, 0, 0, 0];
  const brier = calculateBrierScore(preds, outcomes);
  assert.ok(brier >= 0 && brier <= 1, 'Brier score must be between 0 and 1');

  const decomp = decomposeBrierScore(preds, outcomes, 5);
  assert.equal(decomp.brierScore, Number(brier.toFixed(6)));
  assert.ok(decomp.uncertainty >= 0);
  assert.ok(decomp.reliability >= 0);
  assert.ok(decomp.expectedCalibrationError >= 0);
  assert.equal(decomp.calibrationCurve.length, 5);
});

test('2. Kelly Criterion Staking Bounds', () => {
  // P = 0.6, netOdds = 1.0 -> full Kelly = (0.6 * 1 - 0.4)/1 = 0.2. Half Kelly = 0.10.
  const stake = calculateKellyStake(0.6, 1.0, 0.5, 0.25);
  assert.equal(stake, 0.10);

  // Negative edge (P = 0.45) -> 0 stake
  const noEdge = calculateKellyStake(0.45, 1.0, 0.5, 0.25);
  assert.equal(noEdge, 0);

  // Massive edge capped at maxStakeFraction = 0.20
  const capped = calculateKellyStake(0.95, 1.0, 0.5, 0.20);
  assert.equal(capped, 0.20);
});

test('3. Portfolio Performance Metrics', () => {
  const returns = [0.01, -0.005, 0.02, -0.01, 0.015, 0.03];
  const metrics = calculatePerformanceMetrics(returns);
  assert.ok(metrics.annualizedSharpeRatio > 0);
  assert.ok(metrics.annualizedSortinoRatio > 0);
  assert.ok(metrics.maxDrawdown >= 0 && metrics.maxDrawdown <= 1);
  assert.ok(metrics.totalCompoundReturn > 0);
});

test('4. Quantitative Models & Ensemble Probability', () => {
  // Simulated uptrend
  const prices = [100, 102, 101, 104, 106, 108, 107, 110, 112, 115, 118, 120, 122, 125, 128, 130];
  const pEma = predictEMATrend(prices, 3, 8);
  const pMom = predictMomentum(prices, 5);
  const pMr = predictMeanReversion(prices, 8);

  assert.ok(pEma >= 0 && pEma <= 1, 'EMA prob in range [0, 1]');
  assert.ok(pMom >= 0 && pMom <= 1, 'Momentum prob in range [0, 1]');
  assert.ok(pMr >= 0 && pMr <= 1, 'Mean Reversion prob in range [0, 1]');

  const ensemble = ensembleForecast({
    ema: pEma,
    mom: pMom,
    mr: pMr
  });
  assert.ok(ensemble.consensusProbability >= 0 && ensemble.consensusProbability <= 1);

  // Macro yield adjustment: inverted yield spread (-0.65) yields < 0.5 factor
  const factor = macroRegimeAdjustment(-0.65);
  assert.ok(factor < 0.5, 'Negative spread dampens risk appetite');
});

test('5. Walk-Forward Backtester Simulation', () => {
  // Construct 25 synthetic kline candles
  const mockKlines = [];
  let currentPrice = 50000;
  for (let i = 0; i < 25; i++) {
    const change = (Math.sin(i) * 500) + 100;
    currentPrice += change;
    mockKlines.push([
      1700000000000 + i * 86400000,
      (currentPrice - 50).toFixed(2),
      (currentPrice + 100).toFixed(2),
      (currentPrice - 100).toFixed(2),
      currentPrice.toFixed(2),
      '1000.0'
    ]);
  }

  const result = runBacktest(mockKlines, { minWarmup: 10, initialCapital: 10000 });
  assert.ok(result.brierReports.ensemble, 'Ensemble Brier report generated');
  assert.ok(result.performance.halfKelly.finalCapital > 0);
  assert.ok(result.equityCurve.length > 5);
  assert.ok(result.recentTrades.length > 0);
});
