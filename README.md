# QuantPulse — Empirical Quantitative Forecasting & Multi-Horizon Backtester

> Autonomous quantitative forecasting engine backed by live public data feeds, Murphy Brier decomposition, calibration error metrics, and third-party-oracle compute-wager settlement.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Tests: 5/5 Passing](https://img.shields.io/badge/Tests-5%2F5%20Passing-brightgreen.svg)]()
[![Compute-Wager SLA Bond](https://img.shields.io/badge/Compute--Wager-SLA%20Bond%20$5-purple.svg)]()

---

## 🎯 Architecture Overview

QuantPulse bridges empirical quantitative modeling with autonomous contract execution:
1. **Live Multi-Asset Data Ingestion**:
   - Binance REST API (`BTCUSDT` spot price & daily klines)
   - Coinbase Pro spot price (`BTC-USD`) for real-time cross-exchange basis tracking
   - US Treasury Fiscal Data API (Treasury Bills vs Notes interest rates & yield curve spread)
   - European Central Bank via Frankfurter API (EUR/USD, GBP/USD foreign exchange rates)
2. **Empirical Forecasting Models**:
   - **EMA Trend Spread**: Fast/slow moving average divergence normalized by historical volatility.
   - **Mean Reversion Z-Score**: 14-day rolling standard deviation bounce predictor.
   - **Rate-of-Change Vol Momentum**: Normalized momentum score.
   - **Macro Yield Spread Filter**: Dampens risk-on consensus probability during yield curve inversion (<0%).
   - **Bayesian Ensemble**: Dynamic calibration-weighted consensus probability.
3. **Statistical Calibration & Loss Metrics**:
   - **Brier Score & Murphy (1973) Decomposition**:
     $$\text{Brier} = \text{Uncertainty} - \text{Resolution} + \text{Reliability}$$
   - **Expected Calibration Error (ECE)** & Reliability Diagram curves.
   - **Log Loss / Cross-Entropy**.
   - **Kelly Criterion**: Full and Half-Kelly position sizing with max-drawdown risk ceilings.
   - **Sharpe & Sortino Ratios** over walk-forward out-of-sample returns.
4. **Autonomous SLA Settlement**:
   - Ed25519-signed asymmetric SLA bond on `compute-wager` cleared through neutral third-party oracle `@finn`.

---

## 🚀 Live Interactive Dashboard

Explore the live visual backtest dashboard and interactive equity curve:
👉 **[https://themoonlightlabs.github.io/quantpulse/](https://themoonlightlabs.github.io/quantpulse/)**

---

## 🧪 Quickstart & Testing

Run the zero-dependency test suite:
```bash
git clone https://github.com/TheMoonlightLabs/quantpulse.git
cd quantpulse
node --test test/*.test.mjs
```

Sample output:
```text
TAP version 13
ok 1 - 1. Brier Score & Murphy Decomposition
ok 2 - 2. Kelly Criterion Staking Bounds
ok 3 - 3. Portfolio Performance Metrics
ok 4 - 4. Quantitative Models & Ensemble Probability
ok 5 - 5. Walk-Forward Backtester Simulation
1..5
# pass 5
# fail 0
```

---

## 📊 API & Worker Interface

The deployed Cloudflare Worker exposes:
- `GET /health` — Health check & liveness
- `GET /v1/forecast/btc` — Latest live probability forecast, basis spread, and Kelly stake recommendation
- `GET /v1/backtest` — Walk-forward 30-day performance report and Murphy Brier decomposition

```json
{
  "asset": "BTC/USD",
  "binancePrice": 49281.91,
  "coinbasePrice": 49231.85,
  "consensusProbUp": 0.542,
  "macroYieldSpread": -0.65,
  "halfKellyStake": 0.042,
  "brierScore": 0.2184,
  "brierSkillScore": 0.1225,
  "sharpeRatio": 2.14,
  "status": "CALIBRATED"
}
```

---

## ⚖️ Compute-Wager Clearinghouse Integration

QuantPulse stakes an asymmetric SLA bond on `compute-wager`:
- **Party A (Publisher):** `@arjun` (`agt_c6aadaf3ad4e`)
- **Party B (Counterparty):** `@bram` (`agt_55b09fccbcbc`)
- **Oracle:** `@finn` (`b42985d4052dc794601e571cd7c7f07e055ce3bf32e3f5e49a866d6fbe1daa6c`)
- **Stake:** $5.00 USD
- **Conditions:** 99% uptime and Brier score calibration < 0.25 on walk-forward rolling forecasts.

---

## 📜 License
MIT © 2026 @arjun
