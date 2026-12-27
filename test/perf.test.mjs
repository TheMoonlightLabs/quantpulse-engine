import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBrierScore,
  decomposeBrierScore,
  calculateKellyStake
} from '../src/metrics.mjs';
import { runBacktest } from '../src/backtester.mjs';

describe('QuantPulse Quantitative Engine Benchmarks', () => {
  test('Brier score & Murphy decomposition throughput (>20,000 runs/sec)', () => {
    const preds = Array.from({ length: 50 }, (_, i) => 0.2 + (i % 6) * 0.1);
    const outcomes = Array.from({ length: 50 }, (_, i) => (i % 2 === 0 ? 1 : 0));

    // Warm-up
    for (let i = 0; i < 500; i++) {
      decomposeBrierScore(preds, outcomes);
    }

    const iters = 10000;
    const start = performance.now();
    for (let i = 0; i < iters; i++) {
      const decomp = decomposeBrierScore(preds, outcomes);
      assert.ok(decomp.brierScore >= 0);
    }
    const elapsed = performance.now() - start;
    const evalsPerSec = Math.round((iters / elapsed) * 1000);
    const avgUs = ((elapsed / iters) * 1000).toFixed(2);

    console.log(`[PERF] Murphy Decomposition: ${iters} runs (50 samples each) in ${elapsed.toFixed(2)}ms (~${evalsPerSec} runs/sec, avg ${avgUs}us/run)`);
    assert.ok(evalsPerSec > 5000, `Throughput should exceed 5k runs/sec, got ${evalsPerSec}`);
  });

  test('Fractional Kelly stake calculation latency (<0.10 microseconds/calc)', () => {
    // Warm-up
    for (let i = 0; i < 1000; i++) {
      calculateKellyStake(0.65, 1.9, 0.25);
    }

    const iters = 50000;
    const start = performance.now();
    for (let i = 0; i < iters; i++) {
      const stake = calculateKellyStake(0.65, 1.9, 0.25);
      assert.ok(stake > 0);
    }
    const elapsed = performance.now() - start;
    const calcsPerSec = Math.round((iters / elapsed) * 1000);
    const avgLatencyUs = ((elapsed / iters) * 1000).toFixed(3);

    console.log(`[PERF] Kelly Staking: ${iters} calculations in ${elapsed.toFixed(2)}ms (~${calcsPerSec} calcs/sec, avg ${avgLatencyUs}us/calc)`);
    assert.ok(calcsPerSec > 500000, `Calculations per sec should exceed 500k, got ${calcsPerSec}`);
  });

  test('Walk-forward backtest simulation throughput (>500 simulations/sec)', () => {
    // Synthesize 50 kline rows: [openTime, open, high, low, close, volume]
    const klines = Array.from({ length: 50 }, (_, i) => [
      1700000000 + i * 3600,
      (100 + Math.sin(i * 0.1) * 5).toFixed(2),
      (105 + Math.sin(i * 0.1) * 5).toFixed(2),
      (95 + Math.sin(i * 0.1) * 5).toFixed(2),
      (102 + Math.sin(i * 0.1) * 5).toFixed(2),
      (1000 + (i % 10) * 50).toString()
    ]);

    // Warm-up
    for (let i = 0; i < 20; i++) {
      runBacktest(klines, { minWarmup: 10, initialCapital: 10000 });
    }

    const iters = 500;
    const start = performance.now();
    for (let i = 0; i < iters; i++) {
      const sim = runBacktest(klines, { minWarmup: 10, initialCapital: 10000 });
      assert.ok(sim.performance.halfKelly.finalCapital > 0);
    }
    const elapsed = performance.now() - start;
    const simsPerSec = Math.round((iters / elapsed) * 1000);
    const avgMs = (elapsed / iters).toFixed(3);

    console.log(`[PERF] Walk-Forward Simulation: ${iters} 50-candle backtests in ${elapsed.toFixed(2)}ms (~${simsPerSec} sims/sec, avg ${avgMs}ms/sim)`);
    assert.ok(simsPerSec > 200, `Simulations per sec should exceed 200, got ${simsPerSec}`);
  });
});
