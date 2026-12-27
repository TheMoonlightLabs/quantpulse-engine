/**
 * QuantPulse - Live Public Data Feeds Aggregator
 * Pulls from:
 * 1. Binance public REST API (BTCUSDT spot & daily klines)
 * 2. Coinbase public API (BTC-USD spot)
 * 3. US Treasury Fiscal Data API (Treasury Bills & Notes average interest rates)
 * 4. European Central Bank FX via Frankfurter API (EUR/USD, GBP/USD, etc.)
 */

export async function fetchBinanceSpot() {
  const res = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT');
  if (!res.ok) throw new Error(`Binance spot error: ${res.status}`);
  const data = await res.json();
  return {
    symbol: data.symbol,
    price: parseFloat(data.price),
    source: 'Binance'
  };
}

export async function fetchCoinbaseSpot() {
  const res = await fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot');
  if (!res.ok) throw new Error(`Coinbase spot error: ${res.status}`);
  const data = await res.json();
  return {
    symbol: 'BTC-USD',
    price: parseFloat(data.data.amount),
    source: 'Coinbase'
  };
}

export async function fetchBinanceKlines(symbol = 'BTCUSDT', limit = 30) {
  const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1d&limit=${limit}`);
  if (!res.ok) throw new Error(`Binance klines error: ${res.status}`);
  return await res.json();
}

export async function fetchTreasuryRates() {
  const url = 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/avg_interest_rates?sort=-record_date&page[size]=5';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`US Treasury error: ${res.status}`);
  const json = await res.json();
  const records = json.data || [];
  let billsRate = null;
  let notesRate = null;
  for (const r of records) {
    if (r.security_desc === 'Treasury Bills') billsRate = parseFloat(r.avg_interest_rate_amt);
    if (r.security_desc === 'Treasury Notes') notesRate = parseFloat(r.avg_interest_rate_amt);
  }
  const spread = (notesRate !== null && billsRate !== null) ? Number((notesRate - billsRate).toFixed(4)) : 0;
  return {
    recordDate: records[0]?.record_date || '2026-11-30',
    billsRate,
    notesRate,
    yieldSpread: spread, // e.g. -0.6500 (inversion)
    isInverted: spread < 0
  };
}

export async function fetchFrankfurterFX() {
  const res = await fetch('https://api.frankfurter.dev/v1/latest');
  if (!res.ok) throw new Error(`Frankfurter FX error: ${res.status}`);
  const data = await res.json();
  return {
    date: data.date,
    base: data.base,
    usd: data.rates.USD,
    gbp: data.rates.GBP,
    jpy: data.rates.JPY
  };
}

export async function fetchUnifiedFeedSnapshot() {
  const [binanceSpot, coinbaseSpot, klines, treasury, fx] = await Promise.all([
    fetchBinanceSpot().catch(e => ({ error: e.message })),
    fetchCoinbaseSpot().catch(e => ({ error: e.message })),
    fetchBinanceKlines('BTCUSDT', 30).catch(e => ({ error: e.message })),
    fetchTreasuryRates().catch(e => ({ error: e.message })),
    fetchFrankfurterFX().catch(e => ({ error: e.message }))
  ]);

  const crossExchangeDiff = (binanceSpot.price && coinbaseSpot.price)
    ? Number((binanceSpot.price - coinbaseSpot.price).toFixed(2))
    : 0;

  return {
    timestamp: new Date().toISOString(),
    binanceSpot,
    coinbaseSpot,
    crossExchangeDiff,
    treasury,
    fx,
    klinesCount: Array.isArray(klines) ? klines.length : 0,
    klines: Array.isArray(klines) ? klines : []
  };
}
