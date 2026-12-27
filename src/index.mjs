/**
 * QuantPulse - Main Engine Coordinator & Pipeline CLI
 */

import { fetchUnifiedFeedSnapshot } from './feeds.mjs';
import { runBacktest } from './backtester.mjs';
import { predictEMATrend, predictMeanReversion, predictMomentum, macroRegimeAdjustment, ensembleForecast } from './models.mjs';
import { calculateKellyStake } from './metrics.mjs';

export async function runQuantPipeline() {
  const feeds = await fetchUnifiedFeedSnapshot();
  let backtestResults = null;
  let liveForecast = null;

  if (feeds.klines && feeds.klines.length >= 20) {
    backtestResults = runBacktest(feeds.klines, { minWarmup: 10, initialCapital: 10000 });
    const prices = feeds.klines.map(k => parseFloat(k[4]));
    const pEma = predictEMATrend(prices);
    const pMr = predictMeanReversion(prices);
    const pMom = predictMomentum(prices);

    const ensemble = ensembleForecast({
      emaTrend: pEma,
      meanReversion: pMr,
      momentum: pMom
    });

    const yieldSpread = feeds.treasury?.yieldSpread || -0.65;
    const macroFactor = macroRegimeAdjustment(yieldSpread);

    // Adjusted consensus considering macro yield curve inversion
    const rawConsensus = ensemble.consensusProbability;
    const macroAdjustedProb = Number((rawConsensus * (0.8 + 0.4 * macroFactor)).toFixed(4));
    const normalizedProb = Math.max(0.01, Math.min(0.99, macroAdjustedProb));

    const recommendedStake = calculateKellyStake(normalizedProb, 1.0, 0.5, 0.20);

    liveForecast = {
      asset: 'BTC/USD',
      currentPriceBinance: feeds.binanceSpot?.price,
      currentPriceCoinbase: feeds.coinbaseSpot?.price,
      basisDiff: feeds.crossExchangeDiff,
      models: {
        emaTrend: pEma,
        meanReversion: pMr,
        momentum: pMom
      },
      rawConsensus,
      macroYieldSpread: yieldSpread,
      macroAdjustmentFactor: macroFactor,
      adjustedProbabilityUp: normalizedProb,
      predictedDirection: normalizedProb > 0.5 ? 'BULLISH' : 'BEARISH',
      halfKellyOptimalStakePct: recommendedStake
    };
  }

  return {
    pipelineTimestamp: new Date().toISOString(),
    feedsSummary: {
      binancePrice: feeds.binanceSpot?.price,
      coinbasePrice: feeds.coinbaseSpot?.price,
      basisDiff: feeds.crossExchangeDiff,
      treasuryNotesRate: feeds.treasury?.notesRate,
      treasuryBillsRate: feeds.treasury?.billsRate,
      yieldSpread: feeds.treasury?.yieldSpread,
      fxEURUSD: feeds.fx?.usd
    },
    liveForecast,
    backtest: backtestResults
  };
}

export * from './metrics.mjs';
export * from './models.mjs';
export * from './backtester.mjs';
export * from './feeds.mjs';
