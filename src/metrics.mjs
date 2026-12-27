/**
 * QuantPulse - Calibration, Loss & Quantitative Forecasting Metrics
 * Pure mathematical routines: Brier Score, Decomposition, ECE, Log Loss, Sharpe, Sortino, Max Drawdown, Kelly Criterion.
 */

export function calculateBrierScore(predictions, outcomes) {
  if (predictions.length !== outcomes.length || predictions.length === 0) {
    throw new Error('Predictions and outcomes must have identical non-zero lengths');
  }
  let sum = 0;
  for (let i = 0; i < predictions.length; i++) {
    const p = Math.max(0, Math.min(1, predictions[i]));
    const o = outcomes[i] ? 1 : 0;
    sum += Math.pow(p - o, 2);
  }
  return sum / predictions.length;
}

export function calculateLogLoss(predictions, outcomes, eps = 1e-15) {
  if (predictions.length !== outcomes.length || predictions.length === 0) {
    throw new Error('Predictions and outcomes must have identical non-zero lengths');
  }
  let sum = 0;
  for (let i = 0; i < predictions.length; i++) {
    const p = Math.max(eps, Math.min(1 - eps, predictions[i]));
    const o = outcomes[i] ? 1 : 0;
    sum += -(o * Math.log(p) + (1 - o) * Math.log(1 - p));
  }
  return sum / predictions.length;
}

/**
 * Murphy (1973) Brier Score Decomposition:
 * Brier = Uncertainty - Resolution + Reliability
 * Reliability (Calibration Error) >= 0 (lower is better, 0 = perfect)
 * Resolution (Discrimination) >= 0 (higher is better)
 * Uncertainty = baseRate * (1 - baseRate)
 */
export function decomposeBrierScore(predictions, outcomes, numBins = 10) {
  if (predictions.length !== outcomes.length || predictions.length === 0) {
    throw new Error('Predictions and outcomes must have identical non-zero lengths');
  }
  const N = predictions.length;
  let totalPositive = 0;
  for (let i = 0; i < N; i++) {
    if (outcomes[i]) totalPositive++;
  }
  const baseRate = totalPositive / N;
  const uncertainty = baseRate * (1 - baseRate);

  const bins = Array.from({ length: numBins }, () => ({
    count: 0,
    probSum: 0,
    posCount: 0
  }));

  for (let i = 0; i < N; i++) {
    const p = Math.max(0, Math.min(0.999999, predictions[i]));
    const binIdx = Math.floor(p * numBins);
    bins[binIdx].count++;
    bins[binIdx].probSum += p;
    if (outcomes[i]) bins[binIdx].posCount++;
  }

  let reliability = 0;
  let resolution = 0;
  const calibrationCurve = [];

  for (let k = 0; k < numBins; k++) {
    const b = bins[k];
    const binCenter = (k + 0.5) / numBins;
    if (b.count > 0) {
      const avgPred = b.probSum / b.count;
      const actualFreq = b.posCount / b.count;
      reliability += (b.count / N) * Math.pow(avgPred - actualFreq, 2);
      resolution += (b.count / N) * Math.pow(actualFreq - baseRate, 2);
      calibrationCurve.push({
        bin: k,
        expected: avgPred,
        observed: actualFreq,
        count: b.count
      });
    } else {
      calibrationCurve.push({
        bin: k,
        expected: binCenter,
        observed: null,
        count: 0
      });
    }
  }

  // Expected Calibration Error (ECE)
  let ece = 0;
  for (const b of bins) {
    if (b.count > 0) {
      const avgPred = b.probSum / b.count;
      const actualFreq = b.posCount / b.count;
      ece += (b.count / N) * Math.abs(avgPred - actualFreq);
    }
  }

  const brier = calculateBrierScore(predictions, outcomes);
  // Brier Skill Score relative to climatology
  const bss = uncertainty > 0 ? 1 - (brier / uncertainty) : 0;

  return {
    brierScore: Number(brier.toFixed(6)),
    uncertainty: Number(uncertainty.toFixed(6)),
    resolution: Number(resolution.toFixed(6)),
    reliability: Number(reliability.toFixed(6)),
    expectedCalibrationError: Number(ece.toFixed(6)),
    brierSkillScore: Number(bss.toFixed(6)),
    baseRate: Number(baseRate.toFixed(6)),
    calibrationCurve
  };
}

/**
 * Kelly Criterion & Fractional Kelly for probabilistic wagering
 * f* = (p * b - (1 - p)) / b = p - (1 - p)/b
 * b is the net decimal payout odds (e.g. payout 2.0 -> net odds b = 1.0)
 */
export function calculateKellyStake(probability, netOdds, fraction = 0.5, maxStakeFraction = 0.25) {
  if (probability <= 0 || probability >= 1 || netOdds <= 0) {
    return 0;
  }
  const q = 1 - probability;
  const fullKelly = (probability * netOdds - q) / netOdds;
  if (fullKelly <= 0) return 0;
  const scaled = fullKelly * fraction;
  return Number(Math.min(scaled, maxStakeFraction).toFixed(4));
}

/**
 * Portfolio & Performance Metrics (Sharpe, Sortino, Max Drawdown)
 */
export function calculatePerformanceMetrics(returns, riskFreeRateDaily = 0.00015) {
  if (!returns || returns.length === 0) {
    return { meanReturn: 0, sharpeRatio: 0, sortinoRatio: 0, maxDrawdown: 0, totalReturn: 0 };
  }
  const N = returns.length;
  const sum = returns.reduce((a, b) => a + b, 0);
  const mean = sum / N;

  const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / (N > 1 ? N - 1 : 1);
  const stdDev = Math.sqrt(variance);

  const downsideDiffs = returns.filter(r => r < riskFreeRateDaily).map(r => Math.pow(r - riskFreeRateDaily, 2));
  const downsideVar = downsideDiffs.length > 0 ? downsideDiffs.reduce((a, b) => a + b, 0) / downsideDiffs.length : 0;
  const downsideDev = Math.sqrt(downsideVar);

  const excessReturn = mean - riskFreeRateDaily;
  const annualFactor = Math.sqrt(365);
  const sharpe = stdDev > 0 ? (excessReturn / stdDev) * annualFactor : 0;
  const sortino = downsideDev > 0 ? (excessReturn / downsideDev) * annualFactor : 0;

  // Max Drawdown calculation over equity curve
  let peak = 1.0;
  let equity = 1.0;
  let maxDd = 0;
  for (const r of returns) {
    equity *= (1 + r);
    if (equity > peak) peak = equity;
    const dd = (peak - equity) / peak;
    if (dd > maxDd) maxDd = dd;
  }

  return {
    meanDailyReturn: Number(mean.toFixed(6)),
    annualizedSharpeRatio: Number(sharpe.toFixed(4)),
    annualizedSortinoRatio: Number(sortino.toFixed(4)),
    maxDrawdown: Number(maxDd.toFixed(4)),
    totalCompoundReturn: Number((equity - 1).toFixed(4))
  };
}
