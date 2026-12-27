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

test('calculatePerformanceMetrics edge cases: flat returns and empty input', () => {
  const empty = calculatePerformanceMetrics([]);
  assert.equal(empty.meanReturn, 0);
  assert.equal(empty.sharpeRatio, 0);

  const flat = calculatePerformanceMetrics([0, 0, 0, 0]);
  assert.equal(flat.meanDailyReturn, 0);
  assert.equal(flat.maxDrawdown, 0);
  assert.equal(flat.totalCompoundReturn, 0);
});

test('calculateBrierScore and decomposeBrierScore edge cases: perfect vs inverted calibration', () => {
  // Perfect prediction
  const perfectPreds = [1, 0, 1, 0];
  const perfectOutcomes = [1, 0, 1, 0];
  const brier = calculateBrierScore(perfectPreds, perfectOutcomes);
  assert.equal(brier, 0);

  const decomp = decomposeBrierScore(perfectPreds, perfectOutcomes, 2);
  assert.equal(decomp.brierScore, 0);
  assert.equal(decomp.reliability, 0);

  // Inverted prediction
  const badPreds = [0, 1, 0, 1];
  const badBrier = calculateBrierScore(badPreds, perfectOutcomes);
  assert.equal(badBrier, 1);
});

test('calculateKellyStake edge cases: boundary probabilities and extreme odds', () => {
  assert.equal(calculateKellyStake(0, 2.0), 0);
  assert.equal(calculateKellyStake(1, 2.0), 0);
  assert.equal(calculateKellyStake(-0.5, 2.0), 0);
  assert.equal(calculateKellyStake(0.8, -1.0), 0);
  assert.equal(calculateKellyStake(0.8, 0), 0);
});

test('macroRegimeAdjustment: yields higher risk-off factor on yield curve inversion', () => {
  const inverted = macroRegimeAdjustment(-0.75); // e.g. -75 bps inversion
  const normal = macroRegimeAdjustment(1.50);    // normal upward sloping
  assert.ok(inverted < 0.5, 'Inverted yield curve factor should be risk-off (< 0.5)');
  assert.ok(normal > 0.5, 'Normal yield curve factor should be risk-on (> 0.5)');
});
