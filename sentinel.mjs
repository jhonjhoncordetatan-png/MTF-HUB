// MTF Hub v6.3.6 — 24/7 6-Book Grimes Sentinel + Unified Human-Desk Parity with Minimal Frontend
import fs from 'node:fs';

const SYMBOLS = (process.env.WATCHLIST || 'BTC,ETH,SOL,XRP,DOGE,BNB,ADA,AVAX,LINK,SUI')
  .split(',').map(s => s.trim().toUpperCase()).filter(Boolean);

// LENS_MODE: 'default3' (Intraday+Mid-Day+Swing — zero 5m GitHub cron jitter) | 'all4' | 'multi' | 'scalp' | 'intraday' | 'midday' | 'swing'
const LENS_MODE          = (process.env.LENS_MODE || 'default3').trim().toLowerCase();
const BOT_TOKEN          = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID            = process.env.TELEGRAM_CHAT_ID || '';
const APP_URL            = (process.env.MTF_HUB_URL || '').replace(/\/+$/, '');
const AI_GATE_API_URL    = (process.env.AI_GATE_API_URL || '').trim();
const AI_GATE_API_KEY    = (process.env.AI_GATE_API_KEY || '').trim();
const AI_GATE_MODEL      = (process.env.AI_GATE_MODEL || 'gemini-3.5-flash-lite').trim();
const COOLDOWN_MS        = Number(process.env.ALERT_COOLDOWN_MIN || 45) * 60_000;
const MAX_SAME_DIR_OPEN  = Math.max(1, Number(process.env.MAX_SAME_DIR_OPEN || 2));
const ROUND_TRIP_FEE_PCT = Math.max(0, Number(process.env.ROUND_TRIP_FEE_PCT || 0.15)) / 100;
const TEST_ALERT         = String(process.env.TEST_ALERT || '').toLowerCase() === 'true';
const SEND_IMAGES        = String(process.env.TELEGRAM_IMAGE_CARDS || 'true').toLowerCase() !== 'false';
const SEND_GRADE_A_HEADSUP = String(process.env.SEND_GRADE_A_HEADSUP || 'true').toLowerCase() !== 'false';
const STATE_FILE         = '.sentinel-state.json';
const LEDGER_FILE        = 'sentinel-ledger.json';
const AGENTS_STATUS_FILE = 'agents-status.json';
const AGENT_CADENCE_MIN  = { scalp: 4, intraday: 13, midday: 27, swing: 55, macro: 230 };
const TF_STEP_MS         = { '1m': 60_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '1d': 86_400_000, '1w': 604_800_000 };

const LENS_CONFIG = {
  scalp:    { label: 'SCALP (1H → 15m → 5m)',      shortLens: '1H → 15M → 5M',  biasTf: '1h', zoneTf: '15m', trigTf: '5m',  adxMin: 16 },
  intraday: { label: 'INTRADAY (4H → 1H → 15m)',   shortLens: '4H → 1H → 15M',  biasTf: '4h', zoneTf: '1h',  trigTf: '15m', adxMin: 18 },
  midday:   { label: 'MID-DAY (4H → 1H → 30m)',    shortLens: '4H → 1H → 30M',  biasTf: '4h', zoneTf: '1h',  trigTf: '30m', adxMin: 18 },
  swing:    { label: 'SWING (1D → 4H → 1H)',       shortLens: '1D → 4H → 1H',   biasTf: '1d', zoneTf: '4h',  trigTf: '1h',  adxMin: 18 },
  macro:    { label: 'MACRO SWING (1W → 1D → 4H)', shortLens: '1W → 1D → 4H',   biasTf: '1w', zoneTf: '1d',  trigTf: '4h',  adxMin: 18 }
};

// --- Unified Math Helpers (Wilder RMA ATR/ADX aligned 1:1 with index.html PWA) ---
const sma = (arr, n) => arr.map((_, i) => {
  if (i < n - 1) return null;
  let sum = 0;
  for (let j = i - n + 1; j <= i; j++) sum += arr[j];
  return sum / n;
});

const ema = (arr, n) => {
  const k = 2 / (n + 1);
  const out = [arr[0]];
  for (let i = 1; i < arr.length; i++) out.push(arr[i] * k + out[i - 1] * (1 - k));
  return out;
};

const atr = (candles, n = 14) => {
  if (!candles || candles.length < 2) return [candles?.[0] ? candles[0].c * 0.008 : 1];
  const tr = [candles[0].h - candles[0].l];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    tr.push(Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c)));
  }
  const out = [];
  let sum = 0;
  for (let i = 0; i < tr.length; i++) {
    if (i < n) {
      sum += tr[i];
      out.push(sum / (i + 1));
    } else {
      out.push((out[i - 1] * (n - 1) + tr[i]) / n);
    }
  }
  return out;
};

const adx = (candles, n = 14) => {
  if (!candles || candles.length < n * 2) return 22;
  const trList = [], plusDM = [], minusDM = [];
  for (let i = 1; i < candles.length; i++) {
    const cur = candles[i], prev = candles[i - 1];
    const up = cur.h - prev.h;
    const dn = prev.l - cur.l;
    plusDM.push(up > dn && up > 0 ? up : 0);
    minusDM.push(dn > up && dn > 0 ? dn : 0);
    trList.push(Math.max(cur.h - cur.l, Math.abs(cur.h - prev.c), Math.abs(cur.l - prev.c)));
  }
  let trSum = 0, pSum = 0, mSum = 0;
  for (let i = 0; i < n; i++) {
    trSum += trList[i];
    pSum += plusDM[i];
    mSum += minusDM[i];
  }
  const dxArr = [];
  for (let i = n; i < trList.length; i++) {
    trSum = trSum - (trSum / n) + trList[i];
    pSum  = pSum  - (pSum  / n) + plusDM[i];
    mSum  = mSum  - (mSum  / n) + minusDM[i];
    if (trSum <= 0) continue;
    const pDI = (pSum / trSum) * 100;
    const mDI = (mSum / trSum) * 100;
    const denom = pDI + mDI;
    dxArr.push(denom > 0 ? (Math.abs(pDI - mDI) / denom) * 100 : 0);
  }
  if (!dxArr.length) return 22;
  const tail = dxArr.slice(-n);
  return tail.reduce((a, b) => a + b, 0) / tail.length;
};

const calcVWAP = (candles) => {
  if (!candles || !candles.length) return 0;
  let pv = 0, vSum = 0;
  for (const c of candles) {
    const tp = (c.h + c.l + c.c) / 3;
    const v = Math.max(c.v || 0, 1e-6);
    pv += tp * v;
    vSum += v;
  }
  return vSum > 0 ? pv / vSum : candles.at(-1).c;
};

const modifiedMACD = (closes) => {
  const s3 = sma(closes, 3);
  const s10 = sma(closes, 10);
  const fast = closes.map((_, i) => (s3[i] !== null && s10[i] !== null) ? s3[i] - s10[i] : 0);
  const slow = sma(fast, 16).map(v => v ?? 0);
  return { fast, slow };
};

const kaufmanER = (closes, n = 14) => {
  if (!closes || closes.length <= n) return 0.35;
  const dir = Math.abs(closes.at(-1) - closes[closes.length - 1 - n]);
  let vol = 0;
  for (let i = closes.length - n; i < closes.length; i++) vol += Math.abs(closes[i] - closes[i - 1]);
  return vol > 1e-8 ? Math.max(0, Math.min(1, dir / vol)) : 0;
};

const choppinessIndex = (candles, n = 14) => {
  if (!candles || candles.length <= n + 1) return 50;
  const sl = candles.slice(-(n + 1));
  let trSum = 0, hi = -Infinity, lo = Infinity;
  for (let i = 1; i < sl.length; i++) {
    const c = sl[i], p = sl[i - 1];
    trSum += Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c));
    if (c.h > hi) hi = c.h;
    if (c.l < lo) lo = c.l;
  }
  const span = Math.max(hi - lo, 1e-8);
  return trSum > 0 ? Math.max(0, Math.min(100, 100 * (Math.log10(trSum / span) / Math.log10(n)))) : 50;
};

const swingStructure2Bar = (candles, dir) => {
  const highs = [], lows = [];
  for (let i = 2; i < candles.length - 2; i++) {
    const c = candles[i];
    if (c.h > candles[i - 1].h && c.h > candles[i - 2].h && c.h >= candles[i + 1].h && c.h >= candles[i + 2].h) highs.push(c.h);
    if (c.l < candles[i - 1].l && c.l < candles[i - 2].l && c.l <= candles[i + 1].l && c.l <= candles[i + 2].l) lows.push(c.l);
  }
  const lastC = candles.at(-1).c;
  const isLong = dir === 'LONG';
  const lastH = highs.at(-1) ?? null, prevH = highs.length >= 2 ? highs.at(-2) : null;
  const lastL = lows.at(-1) ?? null, prevL = lows.length >= 2 ? lows.at(-2) : null;
  const hhhl = prevH !== null && prevL !== null && lastH > prevH && lastL > prevL;
  const lhll = prevH !== null && prevL !== null && lastH < prevH && lastL < prevL;
  const bos = isLong ? ((lastH !== null && lastC > lastH) || hhhl) : ((lastL !== null && lastC < lastL) || lhll);
  const aligned = isLong ? (bos || (lastL !== null && prevL !== null && lastL > prevL && !lhll)) : (bos || (lastH !== null && prevH !== null && lastH < prevH && !hhhl));
  return { aligned, bos, lastH, lastL, prevH, prevL };
};

// Book 1 (Murphy): Multi-Timeframe Support / Resistance Zone Engine
function computeProSRZones(tfMap, price, atrRef) {
  const pivots = [];
  const tfWeights = { '15m': 1, '1h': 2, '4h': 3, '1d': 4 };
  for (const tf of ['15m', '1h', '4h', '1d']) {
    const arr = tfMap[tf] || [];
    const w = tfWeights[tf];
    for (let i = 2; i < arr.length - 2; i++) {
      const cur = arr[i];
      if (cur.h > arr[i - 1].h && cur.h > arr[i - 2].h && cur.h >= arr[i + 1].h && cur.h >= arr[i + 2].h) {
        pivots.push({ price: cur.h, type: 'SUPPLY', tf, w });
      }
      if (cur.l < arr[i - 1].l && cur.l < arr[i - 2].l && cur.l <= arr[i + 1].l && cur.l <= arr[i + 2].l) {
        pivots.push({ price: cur.l, type: 'DEMAND', tf, w });
      }
    }
  }
  const tol = Math.max(atrRef * 0.45, price * 0.003);
  const clusters = [];
  for (const p of pivots) {
    const hit = clusters.find(cl => Math.abs(cl.mid - p.price) <= tol);
    if (hit) {
      hit.count++;
      hit.weight += p.w;
      hit.low = Math.min(hit.low, p.price);
      hit.high = Math.max(hit.high, p.price);
      hit.mid = (hit.low + hit.high) / 2;
      if (tfWeights[p.tf] > tfWeights[hit.topTf]) hit.topTf = p.tf;
    } else {
      const half = Math.max(atrRef * 0.22, price * 0.0014);
      clusters.push({ mid: p.price, low: p.price - half, high: p.price + half, count: 1, weight: p.w, topTf: p.tf });
    }
  }
  const supplyZones = clusters.filter(z => z.mid > price * 1.0005).sort((a, b) => (b.weight * 2 + b.count) - (a.weight * 2 + a.count)).slice(0, 2).sort((a, b) => a.mid - b.mid);
  const demandZones = clusters.filter(z => z.mid < price * 0.9995).sort((a, b) => (b.weight * 2 + b.count) - (a.weight * 2 + a.count)).slice(0, 2).sort((a, b) => b.mid - a.mid);
  const htfSupplyZones = clusters.filter(z => z.mid > price * 1.0005 && (z.topTf === '4h' || z.topTf === '1d')).sort((a, b) => a.mid - b.mid);
  const htfDemandZones = clusters.filter(z => z.mid < price * 0.9995 && (z.topTf === '4h' || z.topTf === '1d')).sort((a, b) => b.mid - a.mid);
  return {
    supplyZones,
    demandZones,
    nearestSupply: supplyZones[0] || null,
    nearestDemand: demandZones[0] || null,
    nearestHtfSupply: htfSupplyZones[0] || null,
    nearestHtfDemand: htfDemandZones[0] || null
  };
}

// Book 2 (Nison): Closed-Candle Rejection Wick / Engulfing / Strong Impulse Gate
function detectNisonCandleSignal(closedSlice, dir) {
  if (!closedSlice || closedSlice.length < 3) return { name: 'Developing', aligned: false, strong: false };
  const c = closedSlice.at(-1);
  const p = closedSlice.at(-2);
  const body = Math.abs(c.c - c.o);
  const range = Math.max(c.h - c.l, 1e-8);
  const upperWick = c.h - Math.max(c.o, c.c);
  const lowerWick = Math.min(c.o, c.c) - c.l;
  const pBody = Math.abs(p.c - p.o);
  const isLong = dir === 'LONG';

  if (lowerWick > body * 1.8 && lowerWick > range * 0.48 && c.c >= c.o * 0.998) {
    return { name: 'Hammer / Bull Wick', aligned: isLong, strong: true };
  }
  if (upperWick > body * 1.8 && upperWick > range * 0.48 && c.c <= c.o * 1.002) {
    return { name: 'Shooting Star / Bear Wick', aligned: !isLong, strong: true };
  }
  if (c.c > c.o && p.c < p.o && body > pBody * 1.05 && c.c >= p.o && c.o <= p.c) {
    return { name: 'Bullish Engulfing', aligned: isLong, strong: true };
  }
  if (c.c < c.o && p.c > p.o && body > pBody * 1.05 && c.c <= p.o && c.o >= p.c) {
    return { name: 'Bearish Engulfing', aligned: !isLong, strong: true };
  }
  if (body >= range * 0.55) {
    const bullImp = c.c > c.o;
    return { name: bullImp ? 'Bull Impulse Close' : 'Bear Impulse Close', aligned: isLong ? bullImp : !bullImp, strong: true };
  }
  const clv = (c.c - c.l) / range;
  const softOk = isLong ? (c.c > c.o && clv >= 0.58) : (c.c < c.o && clv <= 0.42);
  return { name: softOk ? 'Clean Directional Close' : 'Indecision Bar', aligned: softOk, strong: false };
}

// UTC-Aligned Candle Aggregation (Fixes broken raw chunk slicing for Coinbase fallback)
function aggregateBarsByStep(bars, stepMs) {
  if (!Array.isArray(bars) || !bars.length) return [];
  const out = [];
  let cur = null;
  for (const b of bars) {
    const bucket = Math.floor(b.t / stepMs) * stepMs;
    if (!cur || cur.t !== bucket) {
      if (cur) out.push(cur);
      cur = { t: bucket, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, bv: typeof b.bv === 'number' ? b.bv : undefined };
    } else {
      if (b.h > cur.h) cur.h = b.h;
      if (b.l < cur.l) cur.l = b.l;
      cur.c = b.c;
      cur.v += b.v;
      if (typeof b.bv === 'number') cur.bv = (cur.bv || 0) + b.bv;
    }
  }
  if (cur) out.push(cur);
  return out.slice(-96);
}

// --- Market Data Fetchers (Binance Vision Primary + Coinbase UTC Fallback) ---
async function fetchCandles(sym, tf) {
  const binMap = { '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': '2h', '4h': '4h', '1d': '1d', '1w': '1w' };
  const cbMap  = { '5m': 300, '15m': 900, '30m': 900, '1h': 3600, '2h': 3600, '4h': 3600, '1d': 86400, '1w': 86400 };

  try {
    const r = await fetch(
      `https://data-api.binance.vision/api/v3/klines?symbol=${sym}USDT&interval=${binMap[tf]}&limit=120`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (r.ok) {
      const rows = await r.json();
      if (Array.isArray(rows) && rows.length >= 40) {
        return rows.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], bv: k[9] !== undefined ? +k[9] : undefined }));
      }
    }
  } catch {}

  const gran = cbMap[tf] || 900;
  const r2 = await fetch(
    `https://api.exchange.coinbase.com/products/${sym}-USD/candles?granularity=${gran}`,
    {
      headers: { 'User-Agent': 'MTF-Hub-Sentinel/6.3.6' },
      signal: AbortSignal.timeout(8000)
    }
  );
  if (!r2.ok) throw new Error(`${sym} ${tf} unavailable`);
  const rows2 = (await r2.json()).slice(0, 280).reverse().map(k => ({ t: k[0] * 1000, l: +k[1], h: +k[2], o: +k[3], c: +k[4], v: +k[5] }));
  if (tf === '30m' || tf === '2h' || tf === '4h' || tf === '1w') {
    return aggregateBarsByStep(rows2, TF_STEP_MS[tf]);
  }
  return rows2.slice(-96);
}

// Book 6 (Graham) + v6.3.6 Order-Flow Basis: Live Funding Rates & Futures-vs-Spot Basis % (Binance + Bybit Fallback)
async function fetchFundingRatesMap() {
  const out = {};
  try {
    const r = await fetch('https://fapi.binance.com/fapi/v1/premiumIndex', { signal: AbortSignal.timeout(6000) });
    if (r.ok) {
      const arr = await r.json();
      if (Array.isArray(arr)) {
        for (const row of arr) {
          if (row.symbol && row.symbol.endsWith('USDT') && row.lastFundingRate !== undefined) {
            const mark = parseFloat(row.markPrice);
            const idx  = parseFloat(row.indexPrice);
            const basisPct = (mark > 0 && idx > 0) ? +(((mark - idx) / idx) * 100).toFixed(4) : null;
            out[row.symbol.slice(0, -4)] = {
              fundingRate: parseFloat(row.lastFundingRate),
              basisPct,
              markPrice: mark || null,
              indexPrice: idx || null
            };
          }
        }
        return out;
      }
    }
  } catch {}
  try {
    const r2 = await fetch('https://api.bybit.com/v5/market/tickers?category=linear&limit=500', { signal: AbortSignal.timeout(6000) });
    if (r2.ok) {
      const j = await r2.json();
      for (const row of (j?.result?.list || [])) {
        if (row.symbol && row.symbol.endsWith('USDT') && row.fundingRate !== undefined) {
          const mark = parseFloat(row.markPrice);
          const idx  = parseFloat(row.indexPrice);
          const basisPct = (mark > 0 && idx > 0) ? +(((mark - idx) / idx) * 100).toFixed(4) : null;
          out[row.symbol.slice(0, -4)] = {
            fundingRate: parseFloat(row.fundingRate),
            basisPct,
            markPrice: mark || null,
            indexPrice: idx || null
          };
        }
      }
    }
  } catch {}
  return out;
}

async function fetchFearGreedIndex() {
  try {
    const r = await fetch('https://api.alternative.me/fng/?limit=1', { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const j = await r.json();
      const row = j?.data?.[0];
      if (row) return { value: Number(row.value), label: String(row.value_classification || '') };
    }
  } catch {}
  return { value: null, label: 'Unavailable' };
}

// v6.3.6 Independent Pre-Alert Visual & Quantitative Auditor Gate (Multimodal Chart PNG + Bull vs Bear Metrics)
async function evaluateWithAiContextGate(sig, marketContext, pngBuf = null) {
  if (!AI_GATE_API_URL || !AI_GATE_API_KEY) return null;
  try {
    const metricsJson = JSON.stringify({
      symbol: sig.sym,
      dir: sig.dir,
      lens: sig.shortLens,
      template: sig.template,
      bullPts: sig.bullPts,
      bearPts: sig.bearPts,
      candle: sig.nisonCandle,
      rvol: sig.rvol,
      adx: +sig.adx14.toFixed(1),
      er14: sig.er14,
      chop14: sig.chop14,
      rsRank: sig.rsRank,
      rsTotal: sig.rsTotal,
      fundingPct: sig.fundingRate !== null ? +(sig.fundingRate * 100).toFixed(4) : null,
      basisPct: sig.basisPct,
      takerBuyPct: sig.buyPct,
      realTakerDelta: sig.hasRealDelta,
      absorption: sig.absorptionType || 'NONE',
      fearGreed: marketContext.fearGreed,
      rr: +sig.rr.toFixed(2)
    });
    const userContent = (pngBuf && pngBuf.length > 0)
      ? [
          { type: 'text', text: metricsJson },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${Buffer.from(pngBuf).toString('base64')}` } }
        ]
      : metricsJson;
    const payload = {
      model: AI_GATE_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'You are an independent Pre-Alert Chart & Order-Flow Auditor applying Douglas, Schwager, Murphy, Nison, O\'Neil, and Graham. Inspect both the chart image (if attached) and metrics to verify the formation matches the direction. Return strict JSON: {"action":"APPROVE"|"REDUCE_HALF"|"VETO","regime":"TREND_EXPANSION"|"CROWDED_TOP"|"CHOP"|"EVENT_RISK","reason":"max 18 words"}.'
        },
        {
          role: 'user',
          content: userContent
        }
      ]
    };
    const res = await fetch(AI_GATE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AI_GATE_API_KEY}`
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(9000)
    });
    if (!res.ok) return null;
    const data = await res.json();
    const raw = String(data?.choices?.[0]?.message?.content || data?.text || '').trim();
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    let parsed = null;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      const m = cleaned.match(/\{[\s\S]*\}/);
      if (m) parsed = JSON.parse(m[0]);
    }
    if (parsed && ['APPROVE', 'REDUCE_HALF', 'VETO'].includes(parsed.action)) return parsed;
  } catch (err) {
    console.warn('AI Context Gate skipped (fail-open):', err.message);
  }
  return null;
}

function tfTrend(candles) {
  const closes = candles.map(c => c.c);
  const e9 = ema(closes, 9).at(-1), e21 = ema(closes, 21).at(-1);
  const diff = ((e9 - e21) / closes.at(-1)) * 100;
  return diff > 0.03 ? 'BULL' : (diff < -0.03 ? 'BEAR' : 'NEUTRAL');
}

function compute24hChange(tfMap, fallbackCandles) {
  const h1 = tfMap['1h'];
  if (h1 && h1.length >= 2) {
    const ref = h1[Math.max(0, h1.length - 25)];
    const last = h1.at(-1);
    if (ref && ref.o > 0) return ((last.c - ref.o) / ref.o) * 100;
  }
  if (fallbackCandles && fallbackCandles.length >= 2) {
    const f = fallbackCandles[0], l = fallbackCandles.at(-1);
    if (f.o > 0) return ((l.c - f.o) / f.o) * 100;
  }
  return 0;
}

function compute7dChange(tfMap) {
  const d1 = tfMap['1d'];
  if (d1 && d1.length >= 8) {
    const ref = d1[d1.length - 8];
    const last = d1.at(-1);
    if (ref && ref.c > 0) return ((last.c - ref.c) / ref.c) * 100;
  }
  return 0;
}

function calcPressureAsymSentinel(candles, dir, sr = null) {
  const closed = candles.length >= 4 ? candles.slice(0, -1) : candles;
  if (closed.length < 10) return { buyPct: 50, sellPct: 50, heavyCounter: false, hasRealDelta: false, cvdBearDiv: false, cvdBullDiv: false, bullAbsorb: false, bearAbsorb: false, delta3Pct: 50 };
  const tail6 = closed.slice(-6);
  const avgV = closed.slice(-20).reduce((s, b) => s + Math.max(b.v || 1, 1), 0) / Math.max(1, closed.slice(-20).length);
  const hasRealDelta = tail6.every(b => typeof b.bv === 'number' && !Number.isNaN(b.bv) && b.v > 0);

  let buyF = 0, sellF = 0;
  for (const b of tail6) {
    if (hasRealDelta) {
      const bVol = Math.max(0, Math.min(b.v, b.bv));
      buyF += bVol;
      sellF += Math.max(0, b.v - bVol);
    } else {
      const rng = Math.max(b.h - b.l, 1e-8);
      const clv = (b.c - b.l) / rng;
      const body = Math.abs(b.c - b.o) / rng;
      const vWt = Math.max(0.5, Math.min(2.2, (b.v || avgV) / Math.max(avgV, 1e-8)));
      const f = (0.45 + 0.55 * body) * vWt;
      buyF += f * clv;
      sellF += f * (1 - clv);
    }
  }
  const buyPct = Math.round((buyF / Math.max(buyF + sellF, 1e-8)) * 100);
  const sellPct = 100 - buyPct;

  const last3 = closed.slice(-3);
  let b3 = 0, v3 = 0;
  for (const b of last3) {
    const bvEst = hasRealDelta ? Math.max(0, Math.min(b.v, b.bv)) : (b.v * ((b.c - b.l) / Math.max(b.h - b.l, 1e-8)));
    b3 += bvEst;
    v3 += Math.max(b.v || 0, 1e-8);
  }
  const delta3Pct = Math.round((b3 / Math.max(v3, 1e-8)) * 100);

  // Cumulative Volume Delta (CVD) divergence over last 24 closed bars
  const win24 = closed.slice(-24);
  let cvdBearDiv = false, cvdBullDiv = false;
  if (hasRealDelta && win24.length >= 16) {
    const cvdArr = [];
    let cum = 0;
    for (const b of win24) {
      const bVol = Math.max(0, Math.min(b.v, b.bv));
      cum += (2 * bVol - b.v);
      cvdArr.push(cum);
    }
    const half = Math.floor(win24.length / 2);
    const p1Hi = Math.max(...win24.slice(0, half).map(b => b.h));
    const p2Hi = Math.max(...win24.slice(half).map(b => b.h));
    const c1Hi = Math.max(...cvdArr.slice(0, half));
    const c2Hi = Math.max(...cvdArr.slice(half));
    cvdBearDiv = (p2Hi > p1Hi * 1.0015) && (c2Hi < c1Hi);

    const p1Lo = Math.min(...win24.slice(0, half).map(b => b.l));
    const p2Lo = Math.min(...win24.slice(half).map(b => b.l));
    const c1Lo = Math.min(...cvdArr.slice(0, half));
    const c2Lo = Math.min(...cvdArr.slice(half));
    cvdBullDiv = (p2Lo < p1Lo * 0.9985) && (c2Lo > c1Lo);
  }

  // Demand / Supply Zone Absorption Detection (passive limit orders absorbing aggressive dumps/pumps)
  const lastB = closed.at(-1);
  const lastRng = Math.max(lastB.h - lastB.l, 1e-8);
  const lastClv = (lastB.c - lastB.l) / lastRng;
  const lastVolRatio = (lastB.v || 0) / Math.max(avgV, 1e-8);
  const lastDelta = hasRealDelta ? (2 * Math.max(0, Math.min(lastB.v, lastB.bv)) - lastB.v) : 0;
  const nearDemand = sr?.nearestDemand ? (lastB.l <= sr.nearestDemand.high * 1.003) : false;
  const nearSupply = sr?.nearestSupply ? (lastB.h >= sr.nearestSupply.low * 0.997) : false;
  const bullAbsorb = hasRealDelta && lastDelta < 0 && lastVolRatio >= 1.15 && lastClv >= 0.60 && (nearDemand || lastB.l <= Math.min(...closed.slice(-12, -1).map(b => b.l)) * 1.002);
  const bearAbsorb = hasRealDelta && lastDelta > 0 && lastVolRatio >= 1.15 && lastClv <= 0.40 && (nearSupply || lastB.h >= Math.max(...closed.slice(-12, -1).map(b => b.h)) * 0.998);

  const isLong = dir === 'LONG';
  const recent3Vol = last3.reduce((s, b) => s + (b.v || avgV), 0) / Math.max(1, last3.length) / Math.max(avgV, 1e-8);
  const strongCounter = last3.filter(b => {
    const rng = Math.max(b.h - b.l, 1e-8);
    const clv = (b.c - b.l) / rng;
    const vWt = (b.v || avgV) / Math.max(avgV, 1e-8);
    return isLong ? (b.c < b.o && clv <= 0.30 && vWt >= 1.30) : (b.c > b.o && clv >= 0.70 && vWt >= 1.30);
  }).length;
  const rawHeavyCounter = isLong
    ? ((sellPct >= (hasRealDelta ? 66 : 74) && recent3Vol >= 1.20) || strongCounter >= 2)
    : ((buyPct >= (hasRealDelta ? 66 : 74) && recent3Vol >= 1.20) || strongCounter >= 2);
  // Do NOT treat Demand/Supply Absorption as a bearish/bullish trap against the reversal!
  const heavyCounter = isLong ? (rawHeavyCounter && !bullAbsorb) : (rawHeavyCounter && !bearAbsorb);
  return { buyPct, sellPct, delta3Pct, heavyCounter, hasRealDelta, cvdBearDiv, cvdBullDiv, bullAbsorb, bearAbsorb };
}

function analyzeDailyMacroSentinel(d1Candles, price) {
  if (!d1Candles || d1Candles.length < 12) {
    return { trend: 'RANGE', macroWallLong: false, macroWallShort: false, rangePct: 50 };
  }
  const closed = d1Candles.slice(0, -1);
  const closes = closed.map(c => c.c);
  const e20Arr = ema(closes, Math.min(20, closes.length));
  const e20 = e20Arr.at(-1) || price;
  const e20Prev = e20Arr[Math.max(0, e20Arr.length - 6)] || e20;
  const slopePct = e20Prev ? ((e20 - e20Prev) / e20Prev) * 100 : 0;
  const dAtr = Math.max(atr(closed, Math.min(14, closed.length - 1)).at(-1) || price * 0.015, price * 0.008);
  const hi = Math.max(...closed.map(c => c.h));
  const lo = Math.min(...closed.map(c => c.l));
  const rangePct = Math.round(((price - lo) / Math.max(hi - lo, 1e-8)) * 100);
  let trend = 'RANGE';
  if (price > e20 && slopePct > 0.18) trend = 'BULL';
  else if (price < e20 && slopePct < -0.18) trend = 'BEAR';
  const macroWallLong = hi > price && (hi - price) <= dAtr * 0.45 && rangePct >= 82;
  const macroWallShort = lo < price && (price - lo) <= dAtr * 0.45 && rangePct <= 18;
  return { trend, macroWallLong, macroWallShort, rangePct };
}

// --- MTF Hub v6.3.6: 6-Book Grimes Independent Evaluation Engine ---
function evaluateGrimesAPlus(sym, cBias, cZone, cTrig, cfg, tfMap, forceTest = false, btcBias = null, extCtx = {}) {
  const biasDir = tfTrend(cBias);
  const zoneDir = tfTrend(cZone);
  const trigDir = tfTrend(cTrig);

  const slice = cTrig.slice(0, -1); // Strictly closed bars for signal integrity
  const closes = slice.map(c => c.c);
  const last = slice.at(-1), prev = slice.at(-2);
  const livePrice = cTrig.at(-1).c;
  const price = livePrice;

  const ema20Arr = ema(closes, 20);
  const atrArr = atr(slice, 14);
  const ema20 = ema20Arr.at(-1);
  const atr14 = Math.max(atrArr.at(-1) || price * 0.004, 1e-8);
  const kcUpper = ema20 + 2.25 * atr14;
  const kcLower = ema20 - 2.25 * atr14;
  const kcPct = ((last.c - kcLower) / Math.max(kcUpper - kcLower, 1e-8)) * 100;

  const adx14 = adx(slice, 14);
  const { fast, slow } = modifiedMACD(closes);
  const fNow = fast.at(-1), fPrev = fast.at(-2), sNow = slow.at(-1);
  const fWindow = fast.slice(-40, -1);
  const fMax = Math.max(...fWindow), fMin = Math.min(...fWindow);

  // Book 1 (Murphy): 24h VWAP + Volume Contraction -> Expansion (RVOL)
  const vwap24 = calcVWAP((tfMap['15m'] || cTrig).slice(-96));
  const volBase = slice.slice(-21, -1).reduce((s, b) => s + Math.max(b.v || 0, 1e-6), 0) / Math.max(1, slice.slice(-21, -1).length);
  const rvol = +((last.v || 0) / Math.max(volBase, 1e-6)).toFixed(2);
  const pbVolBars = slice.slice(-5, -1);
  const pbVolRatio = pbVolBars.length
    ? (pbVolBars.reduce((s, b) => s + (b.v || 0), 0) / pbVolBars.length) / Math.max(volBase, 1e-6)
    : 1.0;

  // Dual-Direction Competition (Clean structural score — 10-hour recency-noise bias REMOVED per Douglas)
  const dailyMacro = analyzeDailyMacroSentinel(tfMap['1d'], price);
  const ema20Slope = ema20Arr.length >= 6 && ema20Arr.at(-6) ? ((ema20 - ema20Arr.at(-6)) / ema20Arr.at(-6)) * 100 : 0;
  const zLongS = swingStructure2Bar(cZone.slice(0, -1), 'LONG');
  const zShortS = swingStructure2Bar(cZone.slice(0, -1), 'SHORT');
  const tLongS = swingStructure2Bar(slice, 'LONG');
  const tShortS = swingStructure2Bar(slice, 'SHORT');
  const sr = computeProSRZones(tfMap, price, atr14);
  const pLongS = calcPressureAsymSentinel(cTrig, 'LONG', sr);
  const pShortS = calcPressureAsymSentinel(cTrig, 'SHORT', sr);

  const scoreCand = (side) => {
    const isL = side === 'LONG';
    let pts = 0;
    if ((isL && biasDir === 'BULL') || (!isL && biasDir === 'BEAR')) pts += 18;
    if ((isL && zoneDir === 'BULL') || (!isL && zoneDir === 'BEAR')) pts += 20;
    if ((isL && trigDir === 'BULL') || (!isL && trigDir === 'BEAR')) pts += 12;
    if ((isL && dailyMacro.trend === 'BULL') || (!isL && dailyMacro.trend === 'BEAR')) pts += 14;
    if ((isL && (zLongS.aligned || tLongS.bos)) || (!isL && (zShortS.aligned || tShortS.bos))) pts += 16;
    if ((isL && ema20Slope > 0.03 && price >= ema20 * 0.997) || (!isL && ema20Slope < -0.03 && price <= ema20 * 1.003)) pts += 12;
    if ((isL && price >= vwap24) || (!isL && price <= vwap24)) pts += 8;
    const pInf = isL ? pLongS : pShortS;
    if ((isL && pInf.delta3Pct >= 56) || (!isL && pInf.delta3Pct <= 44)) pts += 8;
    if ((isL && pInf.bullAbsorb) || (!isL && pInf.bearAbsorb)) pts += 12;
    if (pInf.heavyCounter) pts -= 18;
    if ((isL && dailyMacro.macroWallLong) || (!isL && dailyMacro.macroWallShort)) pts -= 14;
    return pts;
  };
  const lPts = scoreCand('LONG'), sPts = scoreCand('SHORT');
  let dir = null;
  if (lPts >= sPts + 10 && lPts >= 38) dir = 'LONG';
  else if (sPts >= lPts + 10 && sPts >= 38) dir = 'SHORT';
  else if (forceTest) dir = (sPts > lPts) ? 'SHORT' : 'LONG';
  if (!dir) return null;

  const activePress = dir === 'LONG' ? pLongS : pShortS;
  const dailyWallBlocked = (dir === 'LONG' && dailyMacro.macroWallLong) || (dir === 'SHORT' && dailyMacro.macroWallShort);

  // Regime, BTC Leader, Climax, Divergence & Anti-Chase Vetoes
  const er14 = kaufmanER(closes, 14);
  const chop14 = choppinessIndex(slice, 14);
  const chopVeto = adx14 < cfg.adxMin || chop14 >= 61.5 || (er14 < 0.18 && adx14 < cfg.adxMin + 3);
  const btcBlocked = !!(sym !== 'BTC' && btcBias && ((dir === 'LONG' && btcBias.b4 === 'BEAR' && btcBias.b1 === 'BEAR') || (dir === 'SHORT' && btcBias.b4 === 'BULL' && btcBias.b1 === 'BULL')));
  const freeBarVeto = (dir === 'LONG' && last.l > kcUpper) || (dir === 'SHORT' && last.h < kcLower);
  const recentHigh = Math.max(...slice.slice(-20, -1).map(c => c.h));
  const recentLow  = Math.min(...slice.slice(-20, -1).map(c => c.l));
  const divergenceVeto = (dir === 'LONG' && kcPct > 82 && last.h >= recentHigh && fNow < fMax * 0.85) ||
                         (dir === 'SHORT' && kcPct < 18 && last.l <= recentLow && fNow > fMin * 0.85);

  // Anti-Chase Guard (Nison): block if live unclosed bar already ran > 0.65 ATR past closed trigger bar
  const chaseAtr = ((dir === 'LONG' ? (livePrice - last.c) : (last.c - livePrice)) / atr14);
  const chaseVeto = chaseAtr > 0.65;

  // Book 6 (Graham) + v6.3.6 Basis & CVD Divergence Confirmation
  const derivInfo = (extCtx.fundingMap && extCtx.fundingMap[sym]) ? extCtx.fundingMap[sym] : null;
  const fundingRate = (derivInfo && typeof derivInfo === 'object') ? derivInfo.fundingRate : (typeof derivInfo === 'number' ? derivInfo : null);
  const basisPct = (derivInfo && typeof derivInfo === 'object' && typeof derivInfo.basisPct === 'number') ? derivInfo.basisPct : null;
  const fgVal = extCtx.fearGreed?.value ?? null;
  const fundingVeto = fundingRate !== null && ((dir === 'LONG' && fundingRate > 0.0005) || (dir === 'SHORT' && fundingRate < -0.0004));
  const basisHardVeto = basisPct !== null && ((dir === 'LONG' && basisPct > 0.25) || (dir === 'SHORT' && basisPct < -0.25));
  const basisCaution = basisPct !== null && ((dir === 'LONG' && basisPct > 0.15) || (dir === 'SHORT' && basisPct < -0.15));
  const cvdTrapVeto = activePress.hasRealDelta && ((dir === 'LONG' && activePress.cvdBearDiv && kcPct > 65) || (dir === 'SHORT' && activePress.cvdBullDiv && kcPct < 35));
  const sentimentVeto = fgVal !== null && ((dir === 'LONG' && fgVal >= 88) || (dir === 'SHORT' && fgVal <= 12));

  if (!forceTest && (chopVeto || btcBlocked || freeBarVeto || divergenceVeto || dailyWallBlocked || activePress.heavyCounter || fundingVeto || basisHardVeto || cvdTrapVeto || sentimentVeto || chaseVeto)) {
    return null;
  }

  const barRange = Math.max(last.h - last.l, 1e-8);
  const clv = (last.c - last.l) / barRange;
  const openLoc = (last.o - last.l) / barRange;
  const bodyRatio = Math.abs(last.c - last.o) / barRange;
  const regCloses = slice.slice(-20).map(b => b.c);
  let trendR2 = 0.35;
  if (regCloses.length >= 6) {
    const mLen = regCloses.length;
    const xm = (mLen - 1) / 2;
    const ym = regCloses.reduce((a, b) => a + b, 0) / mLen;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < mLen; i++) {
      const dx = i - xm, dy = regCloses[i] - ym;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
    trendR2 = (sxx > 0 && syy > 0) ? Math.max(0, Math.min(1, (sxy * sxy) / (sxx * syy))) : 0;
  }
  const barQuality = (bodyRatio >= 0.5 && ((clv >= 0.66 && openLoc <= 0.45) || (clv <= 0.34 && openLoc >= 0.55)))
    ? 'Clean Impulse' : (bodyRatio < 0.25 ? 'Stall/Doji' : 'Normal Bar');
  const distToEma = Math.abs(last.c - ema20) / atr14;
  const insidePrev = prev.h <= slice.at(-3).h && prev.l >= slice.at(-3).l;

  let template = null;
  let templateShort = 'PULLBACK';
  const antiTol = Math.max(Math.abs(sNow) * 0.15, 1e-8);
  const fastHookBull = fNow > fPrev && fPrev <= sNow + antiTol && fNow > sNow - antiTol;
  const fastHookBear = fNow < fPrev && fPrev >= sNow - antiTol && fNow < sNow + antiTol;
  const leg24 = slice.length >= 25 ? slice.slice(-25, -1) : slice.slice(-24);
  let legHi = -Infinity, legLo = Infinity, legHiI = 0, legLoI = 0;
  for (let i = 0; i < leg24.length; i++) {
    if (leg24[i].h >= legHi) { legHi = leg24[i].h; legHiI = i; }
    if (leg24[i].l <= legLo) { legLo = leg24[i].l; legLoI = i; }
  }
  const chronoPbLong = legLoI < legHiI && legHiI < leg24.length - 1;
  const chronoPbShort = legHiI < legLoI && legLoI < leg24.length - 1;

  const touchedEmaLong = last.l <= ema20 + 0.75 * atr14 || prev.l <= ema20 + 0.75 * atr14;
  const touchedEmaShort = last.h >= ema20 - 0.75 * atr14 || prev.h >= ema20 - 0.75 * atr14;

  if (dir === 'LONG') {
    if (chronoPbLong && distToEma <= 1.5 && clv >= 0.56 && touchedEmaLong && last.c > last.o) {
      template = 'PULLBACK CONTINUATION';
      templateShort = 'PULLBACK';
    } else if (fastHookBull && clv >= 0.55) {
      template = 'THE ANTI (TREND SHIFT)';
      templateShort = 'THE ANTI';
    } else if (activePress.bullAbsorb) {
      template = 'DEMAND ABSORPTION (SPRING)';
      templateShort = 'ABSORPTION';
    } else if (last.l < recentLow && last.c > recentLow && clv >= 0.58) {
      template = 'FAILURE TEST (SPRING 2B)';
      templateShort = 'SPRING 2B';
    } else if (insidePrev && last.c > prev.h && clv >= 0.58) {
      template = 'COILED BASE BREAKOUT';
      templateShort = 'COILED BASE';
    }
  } else {
    if (chronoPbShort && distToEma <= 1.5 && clv <= 0.44 && touchedEmaShort && last.c < last.o) {
      template = 'PULLBACK CONTINUATION';
      templateShort = 'PULLBACK';
    } else if (fastHookBear && clv <= 0.45) {
      template = 'THE ANTI (TREND SHIFT)';
      templateShort = 'THE ANTI';
    } else if (activePress.bearAbsorb) {
      template = 'SUPPLY ABSORPTION (UPTHRUST)';
      templateShort = 'ABSORPTION';
    } else if (last.h > recentHigh && last.c < recentHigh && clv <= 0.42) {
      template = 'FAILURE TEST (UPTHRUST 2B)';
      templateShort = 'UPTHRUST 2B';
    } else if (insidePrev && last.c < prev.l && clv <= 0.42) {
      template = 'COILED BASE BREAKOUT';
      templateShort = 'COILED BASE';
    }
  }

  // Structural Confluence + Book 1 (Murphy S/R + RVOL) + Book 2 (Nison Candle) + Book 3 (O'Neil RS Rank)
  const zoneStruct = swingStructure2Bar(cZone.slice(0, -1), dir);
  const trigStruct = swingStructure2Bar(slice, dir);
  const bosOk = zoneStruct.aligned || trigStruct.bos;
  const nison = detectNisonCandleSignal(slice, dir);
  const isCounterTemplate = (templateShort === 'SPRING 2B' || templateShort === 'UPTHRUST 2B' || templateShort === 'THE ANTI' || templateShort === 'ABSORPTION');

  // Book 3 (O'Neil): Relative Strength Rank Gate (Long top half leaders, Short bottom half laggards)
  const rsInfo = extCtx.rsRankMap?.[sym] || null;
  const rsTotal = extCtx.rsTotal || SYMBOLS.length;
  const rsRank = rsInfo ? rsInfo.rank : null;
  const rsAligned = !rsRank || sym === 'BTC' || isCounterTemplate ||
    (dir === 'LONG' ? rsRank <= Math.ceil(rsTotal * 0.5) : rsRank > Math.floor(rsTotal * 0.5));

  // Book 1 (Murphy): Calibrated Volume Gate (1.15x for breakouts, 0.85x for pullbacks/absorptions)
  const volExpanded = rvol >= (templateShort === 'COILED BASE' ? 1.15 : 0.85);

  const anchors = [];
  if (distToEma <= 1.25 || (dir === 'LONG' ? touchedEmaLong : touchedEmaShort)) anchors.push('20 EMA');
  if (dir === 'LONG' && trigStruct.prevH && Math.abs(price - trigStruct.prevH) <= atr14 * 0.8) anchors.push('S/R Flip');
  if (dir === 'SHORT' && trigStruct.prevL && Math.abs(price - trigStruct.prevL) <= atr14 * 0.8) anchors.push('S/R Flip');
  if (dir === 'LONG' && trigStruct.lastL && (price - trigStruct.lastL) <= atr14 * 1.4) anchors.push('Swing Demand');
  if (dir === 'SHORT' && trigStruct.lastH && (trigStruct.lastH - price) <= atr14 * 1.4) anchors.push('Swing Supply');
  const closedTriggerOk = nison.aligned && (dir === 'LONG' ? (last.c > last.o && clv >= 0.56) : (last.c < last.o && clv <= 0.44));

  // Book 4 (Schwager): Anti-Sweep Stop + Asymmetric Payoff (TP1 >= 1.25R, TP2 Runner 2.4R-3.2R)
  const wicks24 = slice.slice(-24).map(b => Math.max(Math.min(b.o, b.c) - b.l, b.h - Math.max(b.o, b.c))).sort((a, b) => a - b);
  const p90WickAtr = Math.max(1.35, Math.min(1.75, 1.05 + ((wicks24[Math.floor(wicks24.length * 0.9)] || 0) / atr14)));
  const swingLow = trigStruct.lastL && trigStruct.lastL < price ? trigStruct.lastL : Math.min(...slice.slice(-8).map(c => c.l));
  const swingHigh = trigStruct.lastH && trigStruct.lastH > price ? trigStruct.lastH : Math.max(...slice.slice(-8).map(c => c.h));
  const sign = dir === 'LONG' ? 1 : -1;
  const rawSlDist = dir === 'LONG' ? (price - swingLow) : (swingHigh - price);
  const maxAdaptiveAtr = (cfg.trigTf === '1h' || cfg.trigTf === '4h') ? 2.6 : 2.15;
  const slDist = Math.min(atr14 * maxAdaptiveAtr, Math.max(rawSlDist + 0.25 * atr14, p90WickAtr * atr14));
  const sl = price - sign * slDist;

  // v6.3.6 Book 1 (Murphy): Opposing HTF (4h/1d) Wall Room-to-Run Check (>= 1.05R clear runway)
  const srRoomBlocked = (dir === 'LONG' && sr.nearestHtfSupply && (sr.nearestHtfSupply.low - price) < slDist * 1.05) ||
                        (dir === 'SHORT' && sr.nearestHtfDemand && (price - sr.nearestHtfDemand.high) < slDist * 1.05);

  if (!forceTest && srRoomBlocked) return null;

  // Asymmetric TP1 (1.25R - 1.55R, bank 35%) and TP2 Runner (2.40R - 3.20R, trail 65%)
  const pivotTarget = dir === 'LONG' ? recentHigh : recentLow;
  const pivotDist = sign * (pivotTarget - price);
  const tp1Dist = (pivotDist >= slDist * 1.25 && pivotDist <= slDist * 1.55) ? pivotDist : (slDist * 1.25);
  const tp1 = price + sign * tp1Dist;

  const swingSpan = Math.max(recentHigh - recentLow, slDist * 2.4);
  const runnerMult = (rsRank && rsRank <= 3 && dir === 'LONG') || (rsRank && rsRank >= rsTotal - 2 && dir === 'SHORT') ? 3.0 : 2.5;
  const tp2Dist = Math.min(slDist * 3.2, Math.max(swingSpan, slDist * runnerMult));
  const tp2 = price + sign * tp2Dist;
  const rr = Math.abs(tp2 - price) / Math.max(Math.abs(price - sl), 1e-8);

  let grade = 'A+';
  if (!template) {
    if (forceTest) {
      template = 'TEST PREVIEW CARD';
      templateShort = 'TEST CARD';
    } else if (bosOk && distToEma <= 1.45 && (dir === 'LONG' ? touchedEmaLong : touchedEmaShort)) {
      grade = 'A';
      template = 'PULLBACK STALKING (GRADE A)';
      templateShort = 'GRADE A';
    } else {
      return null;
    }
  } else if (!forceTest && (!bosOk || !closedTriggerOk || !volExpanded || !rsAligned || basisCaution)) {
    grade = 'A';
  }

  const chg24h = compute24hChange(tfMap, cTrig);
  const absorptionType = activePress.bullAbsorb ? 'DEMAND_ABSORB' : (activePress.bearAbsorb ? 'SUPPLY_ABSORB' : null);
  const deltaTag = activePress.hasRealDelta
    ? `Delta ${dir === 'LONG' ? activePress.buyPct + '%B' : activePress.sellPct + '%S'}`
    : `Flow ${activePress.buyPct}%B`;
  const sixBookSummary = [
    `Murphy RVOL ${rvol}x`,
    deltaTag,
    absorptionType ? (absorptionType === 'DEMAND_ABSORB' ? 'Demand Absorb' : 'Supply Absorb') : `Nison ${nison.name}`,
    rsRank ? `RS #${rsRank}/${rsTotal}` : null,
    basisPct !== null ? `Basis ${basisPct >= 0 ? '+' : ''}${basisPct.toFixed(2)}%` : null,
    fundingRate !== null ? `Fund ${(fundingRate * 100).toFixed(3)}%` : null
  ].filter(Boolean).join(' · ');

  return {
    sym,
    dir,
    grade,
    bullPts: lPts,
    bearPts: sPts,
    er14: +er14.toFixed(2),
    chop14: Math.round(chop14),
    bosOk,
    anchors,
    rvol,
    pbVolRatio: +pbVolRatio.toFixed(2),
    nisonCandle: nison.name,
    rsRank,
    rsTotal,
    fundingRate,
    basisPct,
    hasRealDelta: activePress.hasRealDelta,
    absorptionType,
    sixBookSummary,
    dailyTrend: dailyMacro.trend,
    buyPct: activePress.buyPct,
    template,
    templateShort,
    lensLabel: cfg.label,
    shortLens: cfg.shortLens,
    biasTf: cfg.biasTf,
    zoneTf: cfg.zoneTf,
    trigTf: cfg.trigTf,
    tfDirs: [
      { tf: cfg.biasTf.toUpperCase(), dir: biasDir },
      { tf: cfg.zoneTf.toUpperCase(), dir: zoneDir },
      { tf: cfg.trigTf.toUpperCase(), dir: trigDir }
    ],
    candles: cTrig,
    price,
    chg24h,
    sl,
    tp1,
    tp2,
    rr,
    adx14,
    clv,
    trendR2,
    barQuality,
    volRegime: (() => {
      const a5 = atr(slice, 5).at(-1) || atr14;
      const a20 = Math.max(atr(slice, 20).at(-1) || atr14, 1e-8);
      const r = a5 / a20;
      return r <= 0.74 ? 'SQUEEZE' : (r >= 1.48 ? 'SHOCK' : 'NORMAL');
    })(),
    templateCode: templateShort === 'SPRING 2B' || templateShort === 'UPTHRUST 2B' || templateShort === 'ABSORPTION'
      ? 'FAILURE_TEST'
      : (templateShort === 'THE ANTI' ? 'THE_ANTI' : (templateShort === 'COILED BASE' ? 'COILED_BASE' : 'PULLBACK')),
    isTest: forceTest
  };
}

const fmt = (n) => {
  if (n === undefined || n === null || Number.isNaN(n)) return '0.00';
  const a = Math.abs(n);
  if (a >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a >= 1) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  if (a >= 0.01) return n.toFixed(4);
  return n.toFixed(6);
};

const escXml = (s) => String(s ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

// --- Uniform 1200x675 Liquid Glass SVG Card Builder (Mirrors In-App Share PNG) ---
function buildLiquidGlassCardSvg(sig) {
  const W = 1200, H = 675;
  const isBear = sig.dir === 'SHORT';
  const pal = {
    bgTop: '#0E141F',
    bgBot: '#090D14',
    panel: 'rgba(21, 27, 39, 0.84)',
    pill: 'rgba(26, 34, 48, 0.88)',
    border: 'rgba(255, 255, 255, 0.14)',
    hairline: 'rgba(255, 255, 255, 0.08)',
    text: '#F8FAFC',
    sub: '#94A3B8',
    muted: '#64748B',
    bull: '#10B981',
    bullSoft: '#34D399',
    bear: '#FB7185',
    accent: '#38BDF8',
    amber: '#EAB308'
  };
  const dirCol = isBear ? pal.bear : pal.bull;
  const dirFill = isBear ? 'rgba(244, 63, 94, 0.17)' : 'rgba(16, 185, 129, 0.17)';
  const dirBorder = isBear ? 'rgba(244, 63, 94, 0.50)' : 'rgba(16, 185, 129, 0.50)';
  const glowCol = isBear ? '#F43F5E' : '#10B981';

  const statusText = sig.isTest ? 'SENTINEL · TEST CARD' : 'SENTINEL · LIVE A+';
  const statusDot = sig.isTest ? pal.amber : '#EAB308';
  const statusW = sig.isTest ? 256 : 238;
  const statusX = W - 56 - statusW;

  const pairText = `${sig.sym}/USDT`;
  const estPairW = pairText.length * 32;
  const gradeText = `${sig.isTest ? 'TEST' : 'A+'} · ${sig.dir}`;
  const gradeW = gradeText.length * 13 + 42;
  const gradeX = Math.min(58 + estPairW + 18, 560);

  const chgSign = sig.chg24h >= 0 ? '+' : '';
  const chgCol = sig.chg24h >= 0 ? pal.bull : pal.bear;
  const chgTxt = `${chgSign}${sig.chg24h.toFixed(2)}% (24h)`;

  // Chart panel geometry (mirrors in-app 1200x675 share card)
  const panelY = 248, panelH = 310;
  const leftX = 56, leftW = 694;
  const rightX = 772, rightW = W - 56 - rightX; // 372

  const fullCandles = sig.candles || [];
  const fullCloses = fullCandles.map(c => c.c);
  const fullEma20 = fullCloses.length ? ema(fullCloses, 20) : [];
  const fullAtr14 = fullCandles.length ? atr(fullCandles, 14) : [];

  const viewCount = Math.min(36, fullCandles.length);
  const startIdx = Math.max(0, fullCandles.length - viewCount);
  const candles = fullCandles.slice(startIdx);
  const kMid = fullEma20.slice(startIdx);
  const kUp = kMid.map((m, i) => m + 2.25 * (fullAtr14[startIdx + i] || 0));
  const kLo = kMid.map((m, i) => m - 2.25 * (fullAtr14[startIdx + i] || 0));

  let minP = Math.min(
    ...(candles.length ? candles.map(c => c.l) : [sig.price]),
    ...(kLo.length ? kLo : [sig.price]),
    sig.sl, sig.tp1, sig.tp2, sig.price
  );
  let maxP = Math.max(
    ...(candles.length ? candles.map(c => c.h) : [sig.price]),
    ...(kUp.length ? kUp : [sig.price]),
    sig.sl, sig.tp1, sig.tp2, sig.price
  );
  const padP = (maxP - minP) * 0.10 || sig.price * 0.01 || 1;
  minP -= padP;
  maxP += padP;

  const cX0 = leftX + 22;
  const cW = leftW - 114;
  const cY0 = panelY + 24;
  const cH = panelH - 48;
  const yOf = (p) => +(cY0 + cH * (1 - (p - minP) / Math.max(maxP - minP, 1e-9))).toFixed(1);

  // Horizontal subtle grid lines
  let gridSvg = '';
  for (let i = 0; i <= 3; i++) {
    const gy = +(cY0 + (cH / 3) * i).toFixed(1);
    gridSvg += `<line x1="${cX0}" y1="${gy}" x2="${cX0 + cW}" y2="${gy}" stroke="${pal.hairline}" stroke-width="1"/>`;
  }

  // Keltner Channel ribbon + curves + 20 EMA centerline
  let keltSvg = '';
  let candlesSvg = '';
  if (candles.length) {
    const stepX = cW / candles.length;
    const bodyW = Math.max(5.5, stepX * 0.56);
    const xOf = (i) => +(cX0 + i * stepX + stepX / 2).toFixed(1);

    const upPts = kUp.map((v, i) => `${xOf(i)},${yOf(v)}`).join(' ');
    const midPts = kMid.map((v, i) => `${xOf(i)},${yOf(v)}`).join(' ');
    const loPtsRev = kLo.map((v, i) => `${xOf(i)},${yOf(v)}`).reverse().join(' ');
    const loPts = kLo.map((v, i) => `${xOf(i)},${yOf(v)}`).join(' ');

    keltSvg = `
      <polygon points="${upPts} ${loPtsRev}" fill="rgba(56, 189, 248, 0.07)"/>
      <polyline points="${upPts}" fill="none" stroke="rgba(56, 189, 248, 0.50)" stroke-width="1.5"/>
      <polyline points="${loPts}" fill="none" stroke="rgba(56, 189, 248, 0.50)" stroke-width="1.5"/>
      <polyline points="${midPts}" fill="none" stroke="${pal.amber}" stroke-width="2" stroke-dasharray="5 4"/>
    `;

    candlesSvg = candles.map((cd, i) => {
      const cx = xOf(i);
      const bull = cd.c >= cd.o;
      const col = bull ? pal.bull : pal.bear;
      const yh = yOf(cd.h), yl = yOf(cd.l);
      const topY = yOf(Math.max(cd.o, cd.c));
      const botY = yOf(Math.min(cd.o, cd.c));
      const bh = Math.max(2.5, +(botY - topY).toFixed(1));
      const bx = +(cx - bodyW / 2).toFixed(1);
      return `<line x1="${cx}" y1="${yh}" x2="${cx}" y2="${yl}" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`
           + `<rect x="${bx}" y="${topY}" width="${bodyW.toFixed(1)}" height="${bh}" rx="1.2" fill="${col}"/>`;
    }).join('');
  }

  // Price level lines with anti-overlap right-edge labels
  const levelDefs = [
    { price: sig.tp2,   col: pal.bull,     lbl: 'TP2',   dashed: true },
    { price: sig.tp1,   col: pal.bullSoft, lbl: 'TP1',   dashed: true },
    { price: sig.price, col: pal.accent,   lbl: 'ENTRY', dashed: false },
    { price: sig.sl,    col: pal.bear,     lbl: 'SL',    dashed: true }
  ].map(l => ({ ...l, y: yOf(l.price), lblY: yOf(l.price) }));

  // Sort by y ascending and nudge labelY apart by at least 18px so labels never overlap
  levelDefs.sort((a, b) => a.y - b.y);
  for (let i = 1; i < levelDefs.length; i++) {
    if (levelDefs[i].lblY - levelDefs[i - 1].lblY < 18) {
      levelDefs[i].lblY = Math.min(panelY + panelH - 12, levelDefs[i - 1].lblY + 18);
    }
  }
  const levelsSvg = levelDefs.map(l => {
    const dashAttr = l.dashed ? ' stroke-dasharray="7 5"' : '';
    return `<line x1="${cX0}" y1="${l.y}" x2="${cX0 + cW + 8}" y2="${l.y}" stroke="${l.col}" stroke-width="1.8"${dashAttr}/>`
         + `<text x="${cX0 + cW + 15}" y="${(l.lblY + 5).toFixed(1)}" fill="${l.col}" font-size="14.5" font-weight="700">${l.lbl}</text>`;
  }).join('');

  // Right Execution Panel rows
  const execRows = [
    { k: 'ENTRY',       v: '$' + fmt(sig.price), col: pal.text },
    { k: 'STOP LOSS',   v: '$' + fmt(sig.sl),    col: pal.bear },
    { k: 'TP1 (35% Bank)',v: '$' + fmt(sig.tp1), col: pal.bullSoft },
    { k: 'TP2 (Runner)', v: '$' + fmt(sig.tp2),  col: pal.bull }
  ];
  const execRowsSvg = execRows.map((r, idx) => {
    const ry = panelY + 46 + idx * 45;
    const div = idx < execRows.length - 1
      ? `<line x1="${rightX + 24}" y1="${ry + 15}" x2="${rightX + rightW - 24}" y2="${ry + 15}" stroke="${pal.hairline}" stroke-width="1"/>`
      : '';
    return `<text x="${rightX + 24}" y="${ry}" fill="${pal.sub}" font-size="15.5" font-weight="700">${escXml(r.k)}</text>`
         + `<text x="${rightX + rightW - 24}" y="${ry}" text-anchor="end" fill="${r.col}" font-size="18.5" font-weight="700">${escXml(r.v)}</text>`
         + div;
  }).join('');

  // 3-TF Lens Alignment Bars inside Right Panel
  const barAreaW = rightW - 48;
  const barGap = 14;
  const barW = (barAreaW - barGap * 2) / 3;
  const tfBarsSvg = (sig.tfDirs || []).map((item, idx) => {
    const bx = rightX + 24 + idx * (barW + barGap);
    const bCol = item.dir === 'BULL' ? pal.bull : (item.dir === 'BEAR' ? pal.bear : pal.muted);
    const roleLbl = idx === 0 ? 'BIAS' : (idx === 1 ? 'ZONE' : 'TRIG');
    return `<text x="${(bx + barW / 2).toFixed(1)}" y="${panelY + 266}" text-anchor="middle" fill="${pal.sub}" font-size="13.5" font-weight="700">${escXml(item.tf)} · ${roleLbl}</text>`
         + `<rect x="${bx.toFixed(1)}" y="${panelY + 276}" width="${barW.toFixed(1)}" height="9" rx="4.5" fill="${bCol}"/>`;
  }).join('');

  // Bottom 4 Frosted Stat Capsules
  const footY = 582, footH = 54, capGap = 16;
  const caps = [
    { k: 'TEMPLATE', v: sig.templateShort,            w: 310 },
    { k: 'ADX',      v: sig.adx14.toFixed(1),         w: 196 },
    { k: 'CLV',      v: `${Math.round(sig.clv * 100)}%`, w: 196 },
    { k: 'LENS',     v: sig.shortLens,                w: W - 112 - (310 + 196 + 196 + capGap * 3) }
  ];
  let cx = 56;
  const capsSvg = caps.map(cap => {
    const x = cx;
    cx += cap.w + capGap;
    const midX = x + cap.w / 2;
    return `
      <rect x="${x}" y="${footY}" width="${cap.w}" height="${footH}" rx="27" fill="${pal.pill}" stroke="${pal.border}" stroke-width="1.2"/>
      <line x1="${x + 27}" y1="${footY + 1}" x2="${x + cap.w - 27}" y2="${footY + 1}" stroke="url(#specLine)" stroke-width="1.3"/>
      <text x="${midX}" y="${footY + 34}" text-anchor="middle" font-size="16.5">
        <tspan fill="${pal.sub}" font-weight="600">${escXml(cap.k)}  </tspan><tspan fill="${pal.text}" font-weight="700">${escXml(cap.v)}</tspan>
      </text>
    `;
  }).join('');

  const rrLabel = `R:R 1:${sig.rr.toFixed(1)}`;
  const utcStamp = new Date().toISOString().slice(11, 16) + ' UTC';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${pal.bgTop}"/>
      <stop offset="100%" stop-color="${pal.bgBot}"/>
    </linearGradient>
    <radialGradient id="dirGlow" cx="15%" cy="6%" r="44%">
      <stop offset="0%" stop-color="${glowCol}" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="${glowCol}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="accentGlow" cx="88%" cy="10%" r="42%">
      <stop offset="0%" stop-color="${pal.accent}" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="${pal.accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="pulseGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${pal.accent}"/>
      <stop offset="100%" stop-color="${pal.bull}"/>
    </linearGradient>
    <linearGradient id="specLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.30"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <g font-family="DejaVu Sans, Liberation Sans, Noto Sans, Arial, sans-serif">
    <!-- Background + Ambient Liquid Glass Corner Glows -->
    <rect width="${W}" height="${H}" fill="url(#bgGrad)"/>
    <rect width="${W}" height="${H}" fill="url(#dirGlow)"/>
    <rect width="${W}" height="${H}" fill="url(#accentGlow)"/>

    <!-- Top Brand Header (Pulse Mark + MTF HUB + Right Status Pill) -->
    <polyline points="58,70 74,70 84,46 96,86 108,60 124,60" fill="none" stroke="url(#pulseGrad)" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="124" cy="60" r="4.5" fill="${pal.bull}"/>
    <text x="144" y="76" fill="${pal.text}" font-size="31" font-weight="700" letter-spacing="0.5">MTF HUB</text>

    <rect x="${statusX}" y="42" width="${statusW}" height="46" rx="23" fill="${pal.pill}" stroke="${pal.border}" stroke-width="1.2"/>
    <line x1="${statusX + 23}" y1="43" x2="${statusX + statusW - 23}" y2="43" stroke="url(#specLine)" stroke-width="1.4"/>
    <circle cx="${statusX + 24}" cy="65" r="6" fill="${statusDot}"/>
    <text x="${statusX + 41}" y="71" fill="${pal.text}" font-size="16" font-weight="700">${escXml(statusText)}</text>

    <!-- Hero Row: Symbol + Grade Pill + Subtitle | Live Price + 24h % -->
    <text x="58" y="176" fill="${pal.text}" font-size="52" font-weight="700">${escXml(pairText)}</text>
    <rect x="${gradeX}" y="134" width="${gradeW}" height="46" rx="23" fill="${dirFill}" stroke="${dirBorder}" stroke-width="1.4"/>
    <text x="${gradeX + gradeW / 2}" y="164" text-anchor="middle" fill="${dirCol}" font-size="21" font-weight="700">${escXml(gradeText)}</text>
    <text x="58" y="216" fill="${pal.sub}" font-size="21" font-weight="600">${escXml(sig.template)} · ${escXml(sig.trigTf.toUpperCase())} Chart · ${escXml(utcStamp)}</text>

    <text x="${W - 56}" y="176" text-anchor="end" fill="${pal.text}" font-size="50" font-weight="700">$${escXml(fmt(sig.price))}</text>
    <text x="${W - 56}" y="216" text-anchor="end" fill="${chgCol}" font-size="23" font-weight="700">${escXml(chgTxt)}</text>

    <!-- Left Glass Chart Panel (Live Candlesticks + Keltner 20/2.25 + Entry/SL/TP1/TP2) -->
    <rect x="${leftX}" y="${panelY}" width="${leftW}" height="${panelH}" rx="24" fill="${pal.panel}" stroke="${pal.border}" stroke-width="1.25"/>
    <line x1="${leftX + 24}" y1="${panelY + 1}" x2="${leftX + leftW - 24}" y2="${panelY + 1}" stroke="url(#specLine)" stroke-width="1.4"/>
    ${gridSvg}
    ${keltSvg}
    ${candlesSvg}
    ${levelsSvg}

    <!-- Right Glass Execution Panel (Entry, SL, TP1, TP2, R:R, 3-Lens Alignment) -->
    <rect x="${rightX}" y="${panelY}" width="${rightW}" height="${panelH}" rx="24" fill="${pal.panel}" stroke="${pal.border}" stroke-width="1.25"/>
    <line x1="${rightX + 24}" y1="${panelY + 1}" x2="${rightX + rightW - 24}" y2="${panelY + 1}" stroke="url(#specLine)" stroke-width="1.4"/>
    ${execRowsSvg}

    <!-- R:R Pill + Management Note -->
    <rect x="${rightX + 24}" y="${panelY + 204}" width="128" height="34" rx="17" fill="${pal.pill}" stroke="${pal.border}" stroke-width="1.1"/>
    <text x="${rightX + 88}" y="${panelY + 227}" text-anchor="middle" fill="${pal.text}" font-size="15.5" font-weight="700">${escXml(rrLabel)}</text>
    <text x="${rightX + rightW - 24}" y="${panelY + 226}" text-anchor="end" fill="${sig.edgeCaution ? pal.amber : pal.bullSoft}" font-size="14" font-weight="700">${escXml(sig.edgeBadge || '35% TP1 · Trail Runner')}</text>

    <!-- 3-TF Grimes Lens Alignment Bars -->
    ${tfBarsSvg}

    <!-- Bottom 4 Frosted Stat Capsules -->
    ${capsSvg}
  </g>
</svg>`;
}

// --- Convert SVG -> Crisp 1200x675 PNG Buffer via @resvg/resvg-js (with system font discovery) ---
let cachedResvg = undefined;
async function renderCardPng(sig) {
  if (!SEND_IMAGES) return null;
  if (cachedResvg === undefined) {
    try {
      const mod = await import('@resvg/resvg-js');
      cachedResvg = mod.Resvg || mod.default?.Resvg || null;
    } catch (err) {
      console.warn('Info: @resvg/resvg-js not installed — falling back to text Telegram alerts.');
      cachedResvg = null;
    }
  }
  if (!cachedResvg) return null;

  try {
    const svg = buildLiquidGlassCardSvg(sig);
    const candidateFonts = [
      '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
      '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
      '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
      '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
      '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf'
    ].filter(p => fs.existsSync(p));

    const resvg = new cachedResvg(svg, {
      fitTo: { mode: 'width', value: 1200 },
      font: {
        loadSystemFonts: true,
        fontFiles: candidateFonts,
        defaultFontFamily: 'DejaVu Sans',
        sansSerifFamily: 'DejaVu Sans'
      }
    });
    const rendered = resvg.render();
    return rendered.asPng();
  } catch (err) {
    console.warn('PNG card render failed — falling back to text message:', err.message);
    return null;
  }
}

async function sendTelegramReply(replyToMessageId, htmlText, silent = true) {
  if (!BOT_TOKEN || !CHAT_ID || !replyToMessageId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: CHAT_ID,
        text: htmlText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        disable_notification: !!silent,
        reply_to_message_id: replyToMessageId
      }),
      signal: AbortSignal.timeout(10000)
    });
    return res.ok;
  } catch {
    return false;
  }
}


async function sendTelegramGradeAHeadsUp(sig) {
  if (!BOT_TOKEN || !CHAT_ID || !SEND_GRADE_A_HEADSUP) return null;
  const emoji = sig.dir === 'LONG' ? '🟡🟢' : '🟡🔴';
  const anchorStr = (sig.anchors && sig.anchors.length) ? sig.anchors.join(' + ') : '20 EMA Zone';
  const html = `${emoji} <b>GRADE A · STALK / HEADS-UP</b> · <b>${sig.sym}/USDT</b> (${sig.dir})
Lens: <code>${sig.shortLens}</code> · <b>${sig.template}</b>
Structure: <code>${sig.bosOk ? 'BOS Aligned' : 'Developing'}</code> · Anchors: <code>${anchorStr}</code>
Zone: <code>$${fmt(sig.price)}</code> · Anti-Sweep SL <code>$${fmt(sig.sl)}</code> · TP1 <code>$${fmt(sig.tp1)}</code>
<i>Silent Desk Agent Ping: Wait for closed ${sig.trigTf.toUpperCase()} confirmation candle to promote to A+ (or prepare 0.5% Limit).</i>`;
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: CHAT_ID,
        text: html,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        disable_notification: true
      }),
      signal: AbortSignal.timeout(10000)
    });
    const j = await res.json();
    return j?.result?.message_id || null;
  } catch {
    return null;
  }
}

async function sendTelegram(sig, preRenderedPngBuf = null) {
  const emoji = sig.isTest ? '🧪' : (sig.dir === 'LONG' ? '🟢' : '🔴');
  const tag = sig.isTest ? 'TEST CARD' : `A+ ${sig.dir}`;
  const dec = sig.price < 0.01 ? 6 : 4;
  const qs = new URLSearchParams({
    sym: sig.sym,
    tab: 'insights',
    confirm: '1',
    dir: sig.dir,
    entry: String(Number(sig.price.toFixed(dec))),
    sl: String(Number(sig.sl.toFixed(dec))),
    tp1: String(Number(sig.tp1.toFixed(dec))),
    tp2: String(Number(sig.tp2.toFixed(dec))),
    ts: String(Date.now())
  });
  const deepLink = APP_URL ? `${APP_URL}/?${qs.toString()}` : '';
  const replyMarkup = deepLink
    ? { inline_keyboard: [[{ text: `⚡ Validate & Confirm ${sig.sym} Trade`, url: deepLink }]] }
    : null;

  const phtTime = new Date().toLocaleTimeString('en-US', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hour12: false }) + ' PHT';
  const caption = [
    `${emoji} <b>${tag} · ${sig.sym}/USDT</b>`,
    `<b>${sig.template}</b> · ${sig.shortLens} · ${phtTime}`,
    `Entry <code>$${fmt(sig.price)}</code> | SL <code>$${fmt(sig.sl)}</code>`,
    `TP1 <code>$${fmt(sig.tp1)}</code> | TP2 <code>$${fmt(sig.tp2)}</code> (1:${sig.rr.toFixed(1)})`,
    ...(sig.sixBookSummary ? [`<i>📚 ${sig.sixBookSummary}</i>`] : []),
    ...(sig.aiVerdict ? [`<i>🤖 AI Gate (${sig.aiVerdict.action}): ${sig.aiVerdict.reason}</i>`] : []),
    ...(sig.edgeLesson ? [`<i>✦ ${sig.edgeLesson}</i>`] : [])
  ].join('\n');

  const pngBuf = preRenderedPngBuf || await renderCardPng(sig);

  if (!BOT_TOKEN || !CHAT_ID) {
    console.log('[DRY RUN]', { sym: sig.sym, dir: sig.dir, template: sig.template, pngBytes: pngBuf ? pngBuf.length : 0 });
    return null;
  }

  // 1. Primary: Uniform 1200x675 Liquid Glass Image Card + Compact Copy-Friendly Caption + Confirm Button
  if (pngBuf && pngBuf.length > 0) {
    try {
      const form = new FormData();
      form.append('chat_id', String(CHAT_ID));
      form.append('photo', new Blob([pngBuf], { type: 'image/png' }), `MTF-Hub-${sig.sym}-${sig.dir}.png`);
      form.append('caption', caption);
      form.append('parse_mode', 'HTML');
      if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));

      const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(15000)
      });
      if (res.ok) {
        const j = await res.json().catch(() => ({}));
        return j?.result?.message_id || null;
      }
      console.warn(`sendPhoto HTTP ${res.status}: ${await res.text()} — falling back to sendMessage.`);
    } catch (err) {
      console.warn('sendPhoto failed — falling back to sendMessage:', err.message);
    }
  }

  // 2. Guaranteed Fallback: Formatted HTML Text Alert + Confirm Button
  const textBody = {
    chat_id: CHAT_ID,
    text: caption + `\nADX ${sig.adx14.toFixed(1)} · CLV ${Math.round(sig.clv * 100)}%`,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {})
  };
  const res2 = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(textBody),
    signal: AbortSignal.timeout(12000)
  });
  if (!res2.ok) throw new Error(`Telegram error ${res2.status}: ${await res2.text()}`);
  const j2 = await res2.json().catch(() => ({}));
  return j2?.result?.message_id || null;
}

// --- Continuous Learning Ledger (Strictly Post-Entry Audit + Real Fee Deduction + Portfolio Guardrails) ---
function loadLedger() {
  if (fs.existsSync(LEDGER_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(LEDGER_FILE, 'utf8'));
      if (parsed && Array.isArray(parsed.entries)) return parsed;
    } catch {}
  }
  return { version: '6.3.6', updatedAt: 0, updatedIso: '', stats: {}, entries: [] };
}

const SENTINEL_TF_SEC = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '1d': 86400, '1w': 604800 };

function getTimeStopMsForTf(tf) {
  const t = String(tf || '15m').toLowerCase();
  const sec = SENTINEL_TF_SEC[t] || 900;
  const bars = t === '1h' ? 10 : (t === '1d' ? 6 : (t === '1w' ? 4 : 8));
  return bars * sec * 1000;
}

// Book 5 (Douglas): Circuit Breaker (auto-pause 18h after 3 consecutive losses or -2.5R 24h drawdown)
function checkPortfolioCircuitBreaker(ledger, now) {
  const closed = (ledger.entries || []).filter(e => e.status !== 'OPEN' && typeof e.rResult === 'number');
  if (!closed.length) return { tripped: false, reason: '' };
  const last3 = closed.slice(0, 3);
  if (last3.length === 3 && last3.every(e => e.rResult < 0)) {
    const newestClose = last3[0].closedAt || 0;
    if (now - newestClose < 18 * 3600_000) {
      return { tripped: true, until: newestClose + 18 * 3600_000, reason: '3 consecutive losses — 18h discipline pause active' };
    }
  }
  const dayAgo = now - 24 * 3600_000;
  const dayR = closed.filter(e => (e.closedAt || 0) >= dayAgo).reduce((s, e) => s + e.rResult, 0);
  if (dayR <= -2.5) {
    return { tripped: true, until: now + 12 * 3600_000, reason: `24h drawdown ${dayR.toFixed(2)}R (<= -2.5R limit)` };
  }
  return { tripped: false, reason: '' };
}

function getOpenDirectionCounts(ledger) {
  const counts = { LONG: 0, SHORT: 0 };
  for (const e of (ledger.entries || [])) {
    if (e.status === 'OPEN' && (e.dir === 'LONG' || e.dir === 'SHORT')) counts[e.dir]++;
  }
  return counts;
}

async function auditOpenLedgerEntries(ledger, candleCacheBySym, now) {
  let changed = false;
  for (const e of ledger.entries) {
    if (e.status !== 'OPEN') continue;
    const reqTf = String(e.trigTf || '15m').toLowerCase();
    if (!candleCacheBySym[e.sym]) candleCacheBySym[e.sym] = {};
    if (!candleCacheBySym[e.sym][reqTf]) {
      try {
        candleCacheBySym[e.sym][reqTf] = await fetchCandles(e.sym, reqTf);
      } catch {
        continue;
      }
    }
    const bars = candleCacheBySym[e.sym][reqTf];
    if (!Array.isArray(bars) || !bars.length) continue;

    const rUnit = Math.max(Math.abs(e.entry - e.sl), e.entry * 0.001);
    const feeR = (ROUND_TRIP_FEE_PCT * e.entry) / rUnit;
    const isLong = e.dir === 'LONG';
    const lastPrice = bars.at(-1).c;
    const tfMs = (SENTINEL_TF_SEC[reqTf] || 900) * 1000;
    const tp1R = Math.abs(e.tp1 - e.entry) / rUnit;
    const tp2R = Math.abs(e.tp2 - e.entry) / rUnit;
    const beTriggerPrice = isLong ? (e.entry + 1.50 * rUnit) : (e.entry - 1.50 * rUnit);
    const reducedSlPrice = isLong ? (e.entry - 0.25 * rUnit) : (e.entry + 0.25 * rUnit);
    let hi = e.entry, lo = e.entry;
    let justHitTp1 = false;

    // Strictly post-entry bar-by-bar audit (b.t < e.openedAt skipped — eliminates pre-entry wick bug)
    for (const b of bars) {
      if (b.t < e.openedAt) continue;
      if (b.h > hi) hi = b.h;
      if (b.l < lo) lo = b.l;

      const hitSl  = isLong ? (b.l <= e.sl)    : (b.h >= e.sl);
      const hitTp1 = isLong ? (b.h >= e.tp1)   : (b.l <= e.tp1);
      const hitBeTrigger = isLong ? (b.h >= beTriggerPrice) : (b.l <= beTriggerPrice);
      const hitTp2 = isLong ? (b.h >= e.tp2)   : (b.l <= e.tp2);

      if (!e.tp1Hit) {
        if (hitSl) {
          e.status = 'SL_LOSS';
          e.rResult = +(-1.0 - feeR).toFixed(2);
          e.closedAt = Math.min(now, b.t + tfMs);
          changed = true;
          break;
        }
        if (hitTp1) {
          e.tp1Hit = true;
          justHitTp1 = true;
          changed = true;
        }
        if (hitBeTrigger) {
          e.beLocked = true;
          changed = true;
        }
        if (hitTp2) {
          e.status = 'TP2_WIN';
          e.rResult = +((tp1R * 0.35) + (tp2R * 0.65) - feeR).toFixed(2);
          e.closedAt = Math.min(now, b.t + tfMs);
          changed = true;
          break;
        }
      } else {
        const runnerStop = e.beLocked ? e.entry : reducedSlPrice;
        const hitRunnerStop = isLong ? (b.l <= runnerStop) : (b.h >= runnerStop);
        if (hitBeTrigger && !e.beLocked) {
          e.beLocked = true;
          changed = true;
        }
        if (hitRunnerStop) {
          e.status = e.beLocked ? 'TP1_BE' : 'TP1_SHIELD';
          const remR = e.beLocked ? 0.0 : -0.25;
          e.rResult = +((tp1R * 0.35) + (remR * 0.65) - feeR).toFixed(2);
          e.closedAt = Math.min(now, b.t + tfMs);
          changed = true;
          break;
        }
        if (hitTp2) {
          e.status = 'TP2_WIN';
          e.rResult = +((tp1R * 0.35) + (tp2R * 0.65) - feeR).toFixed(2);
          e.closedAt = Math.min(now, b.t + tfMs);
          changed = true;
          break;
        }
      }
    }

    const favR = (isLong ? (hi - e.entry) : (e.entry - lo)) / rUnit;
    const advR = (isLong ? (e.entry - lo) : (hi - e.entry)) / rUnit;
    if (favR > (e.mfeR || 0)) { e.mfeR = +favR.toFixed(2); changed = true; }
    if (advR > (e.maeR || 0)) { e.maeR = +advR.toFixed(2); changed = true; }

    if (justHitTp1 && e.tgMsgId && e.status === 'OPEN') {
      await sendTelegramReply(e.tgMsgId, `✅ <b>TP1 HIT (35% Banked)</b> · ${e.sym}/USDT\nTP1 <code>$${fmt(e.tp1)}</code> reached · Risk reduced to -0.25R (BE unlocks at +1.5R).`, true);
    }

    if (e.status === 'OPEN' && e.timeStopAt && now >= e.timeStopAt && !e.tp1Hit) {
      e.status = 'TIME_STOP';
      const curR = (isLong ? (lastPrice - e.entry) : (e.entry - lastPrice)) / rUnit;
      e.rResult = +(Math.max(-1.0, Math.min(2.5, curR)) - feeR).toFixed(2);
      e.closedAt = now;
      changed = true;
    }
    if (e.status !== 'OPEN' && e.tgMsgId && !e.tgClosedNotified) {
      e.tgClosedNotified = true;
      const lbl = e.status === 'TP2_WIN'
        ? '🏆 TP2 RUNNER TARGET HIT'
        : (e.status === 'TP1_BE'
          ? '🛡️ CLOSED AT BREAKEVEN (TP1 BANKED)'
          : (e.status === 'TP1_SHIELD'
            ? '🛡️ REDUCED-RISK SHIELD EXIT (TP1 BANKED)'
            : (e.status === 'TIME_STOP' ? '⏱ TIME-STOP CLOSED' : '🛑 STOP LOSS HIT')));
      await sendTelegramReply(e.tgMsgId, `${lbl} · <b>${e.sym}/USDT</b>\nNet Outcome (incl. fees): <b>${e.rResult >= 0 ? '+' : ''}${e.rResult}R</b> (Peak +${e.mfeR || 0}R)`, true);
    }
  }
  return changed;
}

function computeRollingEdge(ledger, tplCode, volRegime) {
  const closed = (ledger.entries || []).filter(e => e.status !== 'OPEN' && typeof e.rResult === 'number').slice(0, 40);
  const byTpl = {};
  for (const e of closed) {
    const k = e.templateCode || 'PULLBACK';
    if (!byTpl[k]) byTpl[k] = { n: 0, wins: 0, sumR: 0 };
    byTpl[k].n++;
    if (e.rResult > 0) byTpl[k].wins++;
    byTpl[k].sumR += e.rResult;
  }
  const overallN = closed.length;
  const overallWins = closed.filter(e => e.rResult > 0).length;
  const overallExp = overallN ? closed.reduce((s, e) => s + e.rResult, 0) / overallN : 0;

  ledger.stats = {
    sampleSize: overallN,
    winRate: overallN ? +((overallWins / overallN) * 100).toFixed(1) : null,
    expectancyR: +overallExp.toFixed(2),
    netFeesIncluded: true,
    byTemplate: Object.fromEntries(Object.entries(byTpl).map(([k, v]) => [k, {
      n: v.n,
      winRate: +((v.wins / v.n) * 100).toFixed(1),
      expectancyR: +(v.sumR / v.n).toFixed(2)
    }]))
  };

  if (volRegime === 'SHOCK') {
    return { edgeCaution: true, edgeBadge: 'SHOCK · 0.5% Size', edgeLesson: 'Shock volatility regime — step down to 0.5% risk or 20 EMA Limit.' };
  }
  const tStat = byTpl[tplCode];
  if (overallN >= 20 && tStat && tStat.n >= 8) {
    const wr = Math.round((tStat.wins / tStat.n) * 100);
    const exp = tStat.sumR / tStat.n;
    if (exp < 0) {
      return { edgeCaution: true, edgeBadge: `Cold ${exp.toFixed(2)}R · 0.5%`, edgeLesson: `Net audit (${tStat.n}): ${wr}% Win (${exp.toFixed(2)}R) — advising 0.5% size.` };
    }
    return { edgeCaution: false, edgeBadge: `Edge +${exp.toFixed(2)}R · 1.0%`, edgeLesson: `Net edge (${tStat.n}): ${wr}% Win · +${exp.toFixed(2)}R · 35% TP1 / Trail 65%.` };
  }
  return { edgeCaution: false, edgeBadge: '35% TP1 · Trail Runner', edgeLesson: `Collecting clean net-of-fee sample (${overallN}/20) · 1.0% fixed risk.` };
}

async function main() {
  const ledger = loadLedger();

  if (TEST_ALERT) {
    const testSym = SYMBOLS[0] || 'BTC';
    const cfg = LENS_CONFIG.intraday;
    console.log(`TEST_ALERT=true -> Building live Liquid Glass test card for ${testSym}...`);
    const [c4h, c1h, c15m, c1d, fundingMap, fearGreed] = await Promise.all([
      fetchCandles(testSym, '4h'),
      fetchCandles(testSym, '1h'),
      fetchCandles(testSym, '15m'),
      fetchCandles(testSym, '1d'),
      fetchFundingRatesMap(),
      fetchFearGreedIndex()
    ]);
    const tfMap = { '4h': c4h, '1h': c1h, '15m': c15m, '1d': c1d };
    const sig = evaluateGrimesAPlus(testSym, c4h, c1h, c15m, cfg, tfMap, true, null, { fundingMap, fearGreed });
    Object.assign(sig, computeRollingEdge(ledger, sig.templateCode, sig.volRegime));
    await sendTelegram(sig);
    console.log(`Test Liquid Glass card sent for ${testSym} ($${fmt(sig.price)}).`);
    return;
  }

  let sentLog = {};
  if (fs.existsSync(STATE_FILE)) {
    try { sentLog = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch {}
  }

  const configuredLenses = LENS_MODE === 'all4'
    ? ['scalp', 'intraday', 'midday', 'swing']
    : (LENS_MODE === 'default3'
      ? ['intraday', 'midday', 'swing']
      : (LENS_MODE === 'multi'
        ? ['intraday', 'swing']
        : (LENS_CONFIG[LENS_MODE] ? [LENS_MODE] : ['intraday', 'midday', 'swing'])));

  const now = Date.now();
  if (!sentLog._agentLastRun || typeof sentLog._agentLastRun !== 'object') sentLog._agentLastRun = {};
  const forceAll = String(process.env.FORCE_ALL_AGENTS || '').toLowerCase() === 'true';
  const activeLenses = configuredLenses.filter(k => {
    if (forceAll) return true;
    const lastTs = Number(sentLog._agentLastRun[k] || 0);
    const minMs = (AGENT_CADENCE_MIN[k] || 13) * 60_000;
    return !lastTs || (now - lastTs) >= minMs;
  });
  if (!activeLenses.length) activeLenses.push(configuredLenses[0]);

  let existingAgentsStatus = { version: '6.3.6', updatedAt: 0, btcBias: null, agents: {} };
  if (fs.existsSync(AGENTS_STATUS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(AGENTS_STATUS_FILE, 'utf8'));
      if (parsed && parsed.agents) existingAgentsStatus = parsed;
    } catch {}
  }
  const runAgentSummary = {};
  activeLenses.forEach(k => {
    runAgentSummary[k] = {
      key: k,
      label: LENS_CONFIG[k].label,
      shortLens: LENS_CONFIG[k].shortLens,
      lastScanAt: now,
      aplusCount: 0,
      gradeACount: 0,
      aplus: [],
      gradeA: []
    };
  });

  // 1. Fetch Global Market Context (BTC Leader + Graham Funding Rates + Fear & Greed)
  const [fundingMap, fearGreed] = await Promise.all([
    fetchFundingRatesMap(),
    fetchFearGreedIndex()
  ]);

  let btcBias = null;
  const candleCacheBySym = {};
  const neededTfs = [...new Set(['15m', '1h', '4h', '1d', ...activeLenses.flatMap(k => [LENS_CONFIG[k].biasTf, LENS_CONFIG[k].zoneTf, LENS_CONFIG[k].trigTf])])];

  for (const sym of SYMBOLS) {
    try {
      const fetchedArr = await Promise.all(neededTfs.map(tf => fetchCandles(sym, tf)));
      const tfMap = {};
      neededTfs.forEach((tf, i) => { tfMap[tf] = fetchedArr[i]; });
      candleCacheBySym[sym] = tfMap;
    } catch (err) {
      console.warn(`Skipped fetch for ${sym}:`, err.message);
    }
  }

  if (candleCacheBySym['BTC']?.['4h'] && candleCacheBySym['BTC']?.['1h']) {
    btcBias = { b4: tfTrend(candleCacheBySym['BTC']['4h']), b1: tfTrend(candleCacheBySym['BTC']['1h']) };
    console.log(`BTC Leader Gate: 4H=${btcBias.b4}, 1H=${btcBias.b1} | F&G=${fearGreed.value ?? 'N/A'}`);
  }

  // Book 3 (O'Neil): Cross-Sectional Relative Strength Ranking across all fetched coins
  const rsScores = Object.entries(candleCacheBySym).map(([sym, tfMap]) => {
    const c24 = compute24hChange(tfMap, tfMap['15m']);
    const c7d = compute7dChange(tfMap);
    return { sym, rsScore: c24 * 0.6 + c7d * 0.4 };
  }).sort((a, b) => b.rsScore - a.rsScore);
  const rsRankMap = {};
  rsScores.forEach((row, idx) => { rsRankMap[row.sym] = { rank: idx + 1, score: +row.rsScore.toFixed(2) }; });

  // 2. Audit ALL Open Ledger Entries ONCE before evaluating new signals
  let ledgerChanged = await auditOpenLedgerEntries(ledger, candleCacheBySym, now);
  const circuit = checkPortfolioCircuitBreaker(ledger, now);
  const openDirCounts = getOpenDirectionCounts(ledger);
  if (circuit.tripped) {
    console.log(`Douglas Circuit Breaker Active: ${circuit.reason}`);
  }

  // 3. Evaluate Every Symbol Across Active Lenses with Full 6-Book + Optional AI Context Gate
  let alertsSent = 0;
  const extCtx = { fundingMap, fearGreed, rsRankMap, rsTotal: rsScores.length || SYMBOLS.length };

  for (const sym of Object.keys(candleCacheBySym)) {
    const tfMap = candleCacheBySym[sym];
    for (const lensKey of activeLenses) {
      const cfg = LENS_CONFIG[lensKey];
      const sig = evaluateGrimesAPlus(sym, tfMap[cfg.biasTf], tfMap[cfg.zoneTf], tfMap[cfg.trigTf], cfg, tfMap, false, btcBias, extCtx);
      if (!sig) continue;

      if (runAgentSummary[lensKey]) {
        if (sig.grade === 'A+') {
          runAgentSummary[lensKey].aplusCount++;
          runAgentSummary[lensKey].aplus.push({ sym: sig.sym, bias: sig.dir, tpl: sig.templateShort, rsRank: sig.rsRank });
        } else if (sig.grade === 'A') {
          runAgentSummary[lensKey].gradeACount++;
          runAgentSummary[lensKey].gradeA.push({ sym: sig.sym, bias: sig.dir, tpl: sig.templateShort, rsRank: sig.rsRank });
        }
      }

      const key = `${sig.sym}_${lensKey}_${sig.dir}_${sig.grade || 'A+'}`;
      if (sentLog[key] && (now - sentLog[key]) < COOLDOWN_MS) {
        console.log(`Cooldown active for ${key}, skipping duplicate alert.`);
        continue;
      }

      if (sig.grade === 'A') {
        if (SEND_GRADE_A_HEADSUP && !circuit.tripped) {
          await sendTelegramGradeAHeadsUp(sig);
          sentLog[key] = now;
          alertsSent++;
          console.log(`Silent Grade-A Heads-Up sent: ${key} (${sig.template})`);
        }
        continue;
      }

      if (circuit.tripped) {
        console.log(`Blocked A+ ${key} — Circuit Breaker active.`);
        continue;
      }
      if ((openDirCounts[sig.dir] || 0) >= MAX_SAME_DIR_OPEN) {
        console.log(`Blocked A+ ${key} — Max ${MAX_SAME_DIR_OPEN} open ${sig.dir} positions reached (correlation cap).`);
        continue;
      }

      const previewPngForAudit = (AI_GATE_API_URL && AI_GATE_API_KEY) ? await renderCardPng(sig) : null;
      const aiVerdict = await evaluateWithAiContextGate(sig, { fearGreed: fearGreed.value }, previewPngForAudit);
      if (aiVerdict) {
        sig.aiVerdict = aiVerdict;
        if (aiVerdict.action === 'VETO') {
          console.log(`Visual AI Auditor VETOED ${key}: ${aiVerdict.reason}`);
          continue;
        }
        if (aiVerdict.action === 'REDUCE_HALF') {
          sig.edgeCaution = true;
          sig.edgeBadge = 'AI Caution · 0.5% Size';
        }
      }

      Object.assign(sig, computeRollingEdge(ledger, sig.templateCode, sig.volRegime));
      const tgMsgId = await sendTelegram(sig, previewPngForAudit);
      sentLog[key] = now;
      alertsSent++;
      openDirCounts[sig.dir] = (openDirCounts[sig.dir] || 0) + 1;

      ledger.entries.unshift({
        id: `sl_${now}_${sig.sym}_${lensKey}`,
        sym: sig.sym,
        dir: sig.dir,
        lens: lensKey,
        trigTf: sig.trigTf,
        template: sig.template,
        templateShort: sig.templateShort,
        templateCode: sig.templateCode,
        volRegime: sig.volRegime,
        rsRank: sig.rsRank,
        rvol: sig.rvol,
        fundingRate: sig.fundingRate,
        basisPct: sig.basisPct,
        absorptionType: sig.absorptionType,
        entry: +sig.price.toFixed(6),
        sl: +sig.sl.toFixed(6),
        tp1: +sig.tp1.toFixed(6),
        tp2: +sig.tp2.toFixed(6),
        tp1Hit: false,
        beLocked: false,
        mfeR: 0,
        maeR: 0,
        rResult: null,
        status: 'OPEN',
        openedAt: now,
        timeStopAt: now + getTimeStopMsForTf(sig.trigTf),
        tgMsgId: tgMsgId || null,
        tgClosedNotified: false,
        closedAt: null
      });
      if (ledger.entries.length > 150) ledger.entries = ledger.entries.slice(0, 150);
      ledgerChanged = true;
      console.log(`6-Book Liquid Glass card sent & logged: ${key} (${sig.template} · RS #${sig.rsRank})`);
    }
  }

  // 4. Persist sentinel-ledger.json ONLY when entries/outcomes changed
  computeRollingEdge(ledger, 'PULLBACK', 'NORMAL');
  if (ledgerChanged || !fs.existsSync(LEDGER_FILE)) {
    ledger.version = '6.3.6';
    ledger.updatedAt = now;
    ledger.updatedIso = new Date(now).toISOString();
    fs.writeFileSync(LEDGER_FILE, JSON.stringify(ledger, null, 2) + '\n');
  }

  // 5. Anti-Commit-Bloat Guard: Only write agents-status.json when signals/bias changed OR > 60m heartbeat passed
  const prevSigDigest = JSON.stringify({
    btcBias: existingAgentsStatus.btcBias,
    agents: Object.fromEntries(Object.entries(existingAgentsStatus.agents || {}).map(([k, v]) => [k, { aplus: v.aplus, gradeA: v.gradeA }]))
  });
  activeLenses.forEach(k => {
    sentLog._agentLastRun[k] = now;
    existingAgentsStatus.agents[k] = runAgentSummary[k];
  });
  existingAgentsStatus.btcBias = btcBias;
  existingAgentsStatus.marketContext = {
    fearGreed: fearGreed.value,
    fearGreedLabel: fearGreed.label,
    circuitBreakerUntil: circuit.tripped ? circuit.until : 0,
    openDirectionCounts: openDirCounts
  };
  const nextSigDigest = JSON.stringify({
    btcBias: existingAgentsStatus.btcBias,
    agents: Object.fromEntries(Object.entries(existingAgentsStatus.agents || {}).map(([k, v]) => [k, { aplus: v.aplus, gradeA: v.gradeA }]))
  });
  const heartbeatElapsed = !existingAgentsStatus.updatedAt || (now - existingAgentsStatus.updatedAt >= 30 * 60_000);
  if (prevSigDigest !== nextSigDigest || heartbeatElapsed || !fs.existsSync(AGENTS_STATUS_FILE)) {
    existingAgentsStatus.version = '6.3.6';
    existingAgentsStatus.updatedAt = now;
    existingAgentsStatus.updatedIso = new Date(now).toISOString();
    fs.writeFileSync(AGENTS_STATUS_FILE, JSON.stringify(existingAgentsStatus, null, 2) + '\n');
  } else {
    console.log('No signal/bias change & heartbeat < 60m — skipping agents-status.json rewrite (anti-commit-bloat).');
  }

  fs.writeFileSync(STATE_FILE, JSON.stringify(sentLog, null, 2));
  const aplusFound = activeLenses.reduce((acc, k) => acc + (runAgentSummary[k]?.aplusCount || 0), 0);
  const gradeAFound = activeLenses.reduce((acc, k) => acc + (runAgentSummary[k]?.gradeACount || 0), 0);
  console.log(`Scan complete (v6.3.6). Mode: ${LENS_MODE}, Agents: [${activeLenses.join(',')}], Symbols: ${Object.keys(candleCacheBySym).length}, Found: ${aplusFound} A+ / ${gradeAFound} Grade A, Alerts Sent: ${alertsSent}, OpenDir: L${openDirCounts.LONG}/S${openDirCounts.SHORT}`);
}

main();
