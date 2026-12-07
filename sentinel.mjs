// MTF Hub v6.2.2 — 24/7 Grimes Multi-Lens Sentinel + Continuous Learning Ledger + Uniform 1200x675 Liquid Glass Cards
import fs from 'node:fs';

const SYMBOLS = (process.env.WATCHLIST || 'BTC,ETH,SOL,XRP,DOGE,BNB,ADA,AVAX,LINK,SUI')
  .split(',').map(s => s.trim().toUpperCase()).filter(Boolean);

// LENS_MODE: 'all4' (Scalp+Intraday+Mid-Day+Swing) | 'multi' (Intraday+Swing) | 'scalp' | 'intraday' | 'midday' | 'swing'
const LENS_MODE   = (process.env.LENS_MODE || 'all4').trim().toLowerCase();
const BOT_TOKEN   = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID     = process.env.TELEGRAM_CHAT_ID || '';
const APP_URL     = (process.env.MTF_HUB_URL || '').replace(/\/+$/, '');
const COOLDOWN_MS = Number(process.env.ALERT_COOLDOWN_MIN || 45) * 60_000;
const TEST_ALERT  = String(process.env.TEST_ALERT || '').toLowerCase() === 'true';
const SEND_IMAGES = String(process.env.TELEGRAM_IMAGE_CARDS || 'true').toLowerCase() !== 'false';
const SEND_GRADE_A_HEADSUP = String(process.env.SEND_GRADE_A_HEADSUP || 'true').toLowerCase() !== 'false';
const STATE_FILE  = '.sentinel-state.json';
const LEDGER_FILE = 'sentinel-ledger.json';
const AGENTS_STATUS_FILE = 'agents-status.json';
const AGENT_CADENCE_MIN = { scalp: 4, intraday: 13, midday: 27, swing: 55, macro: 230 };

const LENS_CONFIG = {
  scalp:    { label: 'SCALP (1H → 15m → 5m)',       shortLens: '1H → 15M → 5M',  biasTf: '1h', zoneTf: '15m', trigTf: '5m',  adxMin: 16 },
  intraday: { label: 'INTRADAY (4H → 1H → 15m)',    shortLens: '4H → 1H → 15M',  biasTf: '4h', zoneTf: '1h',  trigTf: '15m', adxMin: 18 },
  midday:   { label: 'MID-DAY (4H → 1H → 30m)',     shortLens: '4H → 1H → 30M',  biasTf: '4h', zoneTf: '1h',  trigTf: '30m', adxMin: 18 },
  swing:    { label: 'SWING (1D → 4H → 1H)',        shortLens: '1D → 4H → 1H',   biasTf: '1d', zoneTf: '4h',  trigTf: '1h',  adxMin: 18 },
  macro:    { label: 'MACRO SWING (1W → 1D → 4H)',  shortLens: '1W → 1D → 4H',   biasTf: '1w', zoneTf: '1d',  trigTf: '4h',  adxMin: 18 }
};

// --- Math Helpers (Synced with MTF Hub v5.6 Grimes Engine) ---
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
  const tr = [candles[0].h - candles[0].l];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    tr.push(Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c)));
  }
  return ema(tr, n);
};

const adx = (candles, n = 14) => {
  if (candles.length < n * 2) return 22;
  const tr = [], pDM = [], mDM = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    const up = c.h - p.h, dn = p.l - c.l;
    pDM.push(up > dn && up > 0 ? up : 0);
    mDM.push(dn > up && dn > 0 ? dn : 0);
    tr.push(Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c)));
  }
  const sTR = ema(tr, n), sP = ema(pDM, n), sM = ema(mDM, n);
  const dx = sTR.map((v, i) => {
    if (!v) return 0;
    const pdi = (sP[i] / v) * 100, mdi = (sM[i] / v) * 100;
    return (pdi + mdi) ? (Math.abs(pdi - mdi) / (pdi + mdi)) * 100 : 0;
  });
  return ema(dx, n).at(-1);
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

// --- Market Data Fetcher (Binance Vision Primary + Coinbase Fallback) ---
async function fetchCandles(sym, tf) {
  const binMap = { '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': '2h', '4h': '4h', '1d': '1d', '1w': '1w' };
  const cbMap  = { '5m': 300, '15m': 900, '30m': 900, '1h': 3600, '2h': 3600, '4h': 14400, '1d': 86400, '1w': 86400 };

  try {
    const r = await fetch(
      `https://data-api.binance.vision/api/v3/klines?symbol=${sym}USDT&interval=${binMap[tf]}&limit=120`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (r.ok) {
      const rows = await r.json();
      if (Array.isArray(rows) && rows.length >= 40) {
        return rows.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }));
      }
    }
  } catch {}

  const gran = cbMap[tf] === 14400 ? 3600 : cbMap[tf];
  const r2 = await fetch(
    `https://api.exchange.coinbase.com/products/${sym}-USD/candles?granularity=${gran}`,
    {
      headers: { 'User-Agent': 'MTF-Hub-Sentinel/6.2.2' },
      signal: AbortSignal.timeout(8000)
    }
  );
  if (!r2.ok) throw new Error(`${sym} ${tf} unavailable`);
  const rows2 = (await r2.json()).slice(0, 280).reverse().map(k => ({ t: k[0] * 1000, l: +k[1], h: +k[2], o: +k[3], c: +k[4], v: +k[5] }));
  const groupMap = { '30m': 2, '2h': 2, '4h': 4, '1w': 7 };
  if (groupMap[tf]) {
    const gSize = groupMap[tf];
    const agg = [];
    for (let i = 0; i < rows2.length; i += gSize) {
      const ch = rows2.slice(i, i + gSize);
      if (ch.length) agg.push({ t: ch[0].t, o: ch[0].o, h: Math.max(...ch.map(x => x.h)), l: Math.min(...ch.map(x => x.l)), c: ch.at(-1).c, v: ch.reduce((s, x) => s + x.v, 0) });
    }
    return agg.slice(-60);
  }
  return rows2.slice(-85);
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


// --- v6.2.2 Daily Whole-Graph Trace, Buy/Sell Pressure Asymmetry & Full-History Expectancy Helpers ---
function calcPressureAsymSentinel(candles, dir) {
  const closed = candles.length >= 4 ? candles.slice(0, -1) : candles;
  if (closed.length < 10) return { buyPct: 50, sellPct: 50, heavyCounter: false };
  const tail6 = closed.slice(-6);
  const avgV = closed.slice(-20).reduce((s, b) => s + Math.max(b.v || 1, 1), 0) / Math.max(1, closed.slice(-20).length);
  let buyF = 0, sellF = 0;
  for (const b of tail6) {
    const rng = Math.max(b.h - b.l, 1e-8);
    const clv = (b.c - b.l) / rng;
    const body = Math.abs(b.c - b.o) / rng;
    const vWt = Math.max(0.5, Math.min(2.2, (b.v || avgV) / Math.max(avgV, 1e-8)));
    const f = (0.45 + 0.55 * body) * vWt;
    buyF += f * clv;
    sellF += f * (1 - clv);
  }
  const buyPct = Math.round((buyF / Math.max(buyF + sellF, 1e-8)) * 100);
  const sellPct = 100 - buyPct;
  const isLong = dir === 'LONG';
  const last3 = closed.slice(-3);
  const recent3Vol = last3.reduce((s, b) => s + (b.v || avgV), 0) / Math.max(1, last3.length) / Math.max(avgV, 1e-8);
  const strongCounter = last3.filter(b => {
    const rng = Math.max(b.h - b.l, 1e-8);
    const clv = (b.c - b.l) / rng;
    const vWt = (b.v || avgV) / Math.max(avgV, 1e-8);
    return isLong ? (b.c < b.o && clv <= 0.30 && vWt >= 1.30) : (b.c > b.o && clv >= 0.70 && vWt >= 1.30);
  }).length;
  const heavyCounter = isLong ? ((sellPct >= 74 && recent3Vol >= 1.25) || strongCounter >= 2) : ((buyPct >= 74 && recent3Vol >= 1.25) || strongCounter >= 2);
  return { buyPct, sellPct, heavyCounter };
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

function simulateSideExpectancySentinel(candles, dir) {
  const closed = candles.slice(0, -1);
  if (closed.length < 35) return { n: 0, wr: 50, expR: 0, cold: false };
  const closes = closed.map(c => c.c);
  const e20 = ema(closes, 20);
  const atrArr = atr(closed, 14);
  const isLong = dir === 'LONG';
  const rList = [];
  for (let i = 22; i < closed.length - 5; i++) {
    const b = closed[i], prev = closed[i - 1];
    const localAtr = Math.max(atrArr[i] || b.c * 0.004, b.c * 0.0015);
    const rng = Math.max(b.h - b.l, 1e-8);
    const clv = (b.c - b.l) / rng;
    const dist = Math.abs(b.c - e20[i]) / localAtr;
    let path10 = 0;
    for (let m = Math.max(1, i - 9); m <= i; m++) path10 += Math.abs(closes[m] - closes[m - 1]);
    const er10 = path10 > 0 ? Math.abs(closes[i] - closes[Math.max(0, i - 10)]) / path10 : 0;
    const emaMoveAtr = Math.abs(e20[i] - e20[Math.max(0, i - 6)]) / localAtr;
    if (er10 < 0.20 && emaMoveAtr < 0.35) continue;

    const slopeOk = isLong ? (e20[i] >= e20[i - 3] * 0.9992) : (e20[i] <= e20[i - 3] * 1.0008);
    const ok = isLong
      ? (slopeOk && dist <= 1.25 && (b.l <= e20[i] + 0.6 * localAtr || prev.l <= e20[i - 1] + 0.6 * localAtr) && b.c > b.o && clv >= 0.56)
      : (slopeOk && dist <= 1.25 && (b.h >= e20[i] - 0.6 * localAtr || prev.h >= e20[i - 1] - 0.6 * localAtr) && b.c < b.o && clv <= 0.44);
    if (!ok) continue;
    const entryP = b.c, slDist = localAtr * 1.45;
    const slP = isLong ? entryP - slDist : entryP + slDist;
    const beP = isLong ? entryP + slDist * 0.65 : entryP - slDist * 0.65;
    const tp1P = isLong ? entryP + slDist * 0.95 : entryP - slDist * 0.95;
    const tp2P = isLong ? entryP + slDist * 1.75 : entryP - slDist * 1.75;
    let hitTp1 = false, beLock = false, resR = null;
    for (let j = i + 1; j <= Math.min(closed.length - 1, i + 10); j++) {
      const fb = closed[j];
      const actSl = beLock ? entryP : slP;
      if (!hitTp1) {
        if ((isLong && fb.l <= actSl) || (!isLong && fb.h >= actSl)) { resR = beLock ? 0.0 : -1.0; break; }
        if ((isLong && fb.h >= beP) || (!isLong && fb.l <= beP)) beLock = true;
        if ((isLong && fb.h >= tp1P) || (!isLong && fb.l <= tp1P)) { hitTp1 = true; beLock = true; }
        if ((isLong && fb.h >= tp2P) || (!isLong && fb.l <= tp2P)) { resR = 0.7 * 0.95 + 0.3 * 1.75; break; }
      } else {
        if ((isLong && fb.l <= entryP) || (!isLong && fb.h >= entryP)) { resR = 0.7 * 0.95; break; }
        if ((isLong && fb.h >= tp2P) || (!isLong && fb.l <= tp2P)) { resR = 0.7 * 0.95 + 0.3 * 1.75; break; }
      }
    }
    if (resR === null) {
      const endP = closed[Math.min(closed.length - 1, i + 10)].c;
      const eR = Math.max(-1.0, Math.min(1.75, (isLong ? endP - entryP : entryP - endP) / slDist));
      resR = hitTp1 ? (0.7 * 0.95 + 0.3 * Math.max(0, eR)) : eR;
    }
    rList.push(resR);
    i += 2;
  }
  const n = rList.length;
  const wins = rList.filter(r => r > 0.05).length;
  const expR = n ? +(rList.reduce((a, b) => a + b, 0) / n).toFixed(2) : 0;
  return { n, wr: n ? Math.round((wins / n) * 100) : 50, expR, cold: (n >= 4 && expR <= 0.04) || (n >= 2 && expR <= -0.35) };
}

// --- Grimes v6.2.2 Dual-Direction Expectancy & Daily Whole-Graph Evaluation Engine ---
function evaluateGrimesAPlus(sym, cBias, cZone, cTrig, cfg, tfMap, forceTest = false, btcBias = null) {
  const biasDir = tfTrend(cBias);
  const zoneDir = tfTrend(cZone);
  const trigDir = tfTrend(cTrig);

  const slice = cTrig.slice(0, -1); // Last closed bar to avoid mid-bar repaint flicker
  const closes = slice.map(c => c.c);
  const last = slice.at(-1), prev = slice.at(-2);
  const price = cTrig.at(-1).c;

  const ema20Arr = ema(closes, 20);
  const atrArr = atr(slice, 14);
  const ema20 = ema20Arr.at(-1);
  const atr14 = atrArr.at(-1);
  const kcUpper = ema20 + 2.25 * atr14;
  const kcLower = ema20 - 2.25 * atr14;
  const kcPct = ((last.c - kcLower) / Math.max(kcUpper - kcLower, 1e-8)) * 100;

  const adx14 = adx(slice, 14);
  const { fast, slow } = modifiedMACD(closes);
  const fNow = fast.at(-1), fPrev = fast.at(-2), sNow = slow.at(-1);
  const fWindow = fast.slice(-40, -1);
  const fMax = Math.max(...fWindow), fMin = Math.min(...fWindow);

  // v6.2.2 Dual-Direction Competition + Fast Structure Flip (CHoCH + 20 EMA Slope + Daily Whole-Graph)
  const dailyMacro = analyzeDailyMacroSentinel(tfMap['1d'], price);
  const ema20Slope = ema20Arr.length >= 6 && ema20Arr.at(-6) ? ((ema20 - ema20Arr.at(-6)) / ema20Arr.at(-6)) * 100 : 0;
  const zLongS = swingStructure2Bar(cZone.slice(0, -1), 'LONG');
  const zShortS = swingStructure2Bar(cZone.slice(0, -1), 'SHORT');
  const tLongS = swingStructure2Bar(slice, 'LONG');
  const tShortS = swingStructure2Bar(slice, 'SHORT');
  const pLongS = calcPressureAsymSentinel(cTrig, 'LONG');
  const pShortS = calcPressureAsymSentinel(cTrig, 'SHORT');
  const eLongS = simulateSideExpectancySentinel(cTrig, 'LONG');
  const eShortS = simulateSideExpectancySentinel(cTrig, 'SHORT');

  const scoreCand = (side) => {
    const isL = side === 'LONG';
    let pts = 0;
    if ((isL && biasDir === 'BULL') || (!isL && biasDir === 'BEAR')) pts += 16;
    if ((isL && zoneDir === 'BULL') || (!isL && zoneDir === 'BEAR')) pts += 18;
    if ((isL && trigDir === 'BULL') || (!isL && trigDir === 'BEAR')) pts += 12;
    if ((isL && dailyMacro.trend === 'BULL') || (!isL && dailyMacro.trend === 'BEAR')) pts += 14;
    if ((isL && (zLongS.aligned || tLongS.bos)) || (!isL && (zShortS.aligned || tShortS.bos))) pts += 16;
    if ((isL && ema20Slope > 0.03 && price >= ema20 * 0.997) || (!isL && ema20Slope < -0.03 && price <= ema20 * 1.003)) pts += 12;
    const pInf = isL ? pLongS : pShortS;
    if (pInf.heavyCounter) pts -= 18;
    const exInf = isL ? eLongS : eShortS;
    if (exInf.n >= 3) pts += Math.max(-14, Math.min(14, exInf.expR * 25));
    if ((isL && dailyMacro.macroWallLong) || (!isL && dailyMacro.macroWallShort)) pts -= 14;
    return pts;
  };
  const lPts = scoreCand('LONG'), sPts = scoreCand('SHORT');
  let dir = null;
  if (lPts >= sPts + 8 && lPts >= 40) dir = 'LONG';
  else if (sPts >= lPts + 8 && sPts >= 40) dir = 'SHORT';
  else if (forceTest) dir = (sPts > lPts) ? 'SHORT' : 'LONG';
  if (!dir) return null;

  const activePress = dir === 'LONG' ? pLongS : pShortS;
  const activeExp = dir === 'LONG' ? eLongS : eShortS;
  const dailyWallBlocked = (dir === 'LONG' && dailyMacro.macroWallLong) || (dir === 'SHORT' && dailyMacro.macroWallShort);

  // v6.2.2 Adaptive Regime & BTC Leader Gate (Kaufman ER + Choppiness Index + BTC 4H/1H)
  const er14 = kaufmanER(closes, 14);
  const chop14 = choppinessIndex(slice, 14);
  const chopVeto = adx14 < cfg.adxMin || chop14 >= 61.5 || (er14 < 0.18 && adx14 < cfg.adxMin + 3);
  const btcBlocked = !!(sym !== 'BTC' && btcBias && ((dir === 'LONG' && btcBias.b4 === 'BEAR' && btcBias.b1 === 'BEAR') || (dir === 'SHORT' && btcBias.b4 === 'BULL' && btcBias.b1 === 'BULL')));
  const freeBarVeto = (dir === 'LONG' && last.l > kcUpper) || (dir === 'SHORT' && last.h < kcLower);
  const recentHigh = Math.max(...slice.slice(-20, -1).map(c => c.h));
  const recentLow  = Math.min(...slice.slice(-20, -1).map(c => c.l));
  const divergenceVeto = (dir === 'LONG' && kcPct > 82 && last.h >= recentHigh && fNow < fMax * 0.85) ||
                         (dir === 'SHORT' && kcPct < 18 && last.l <= recentLow && fNow > fMin * 0.85);

  if (!forceTest && (chopVeto || btcBlocked || freeBarVeto || divergenceVeto || dailyWallBlocked || activePress.heavyCounter)) return null;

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
  const distToEma = Math.abs(last.c - ema20) / Math.max(atr14, 1e-8);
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
    } else if (last.h > recentHigh && last.c < recentHigh && clv <= 0.42) {
      template = 'FAILURE TEST (UPTHRUST 2B)';
      templateShort = 'UPTHRUST 2B';
    } else if (insidePrev && last.c < prev.l && clv <= 0.42) {
      template = 'COILED BASE BREAKOUT';
      templateShort = 'COILED BASE';
    }
  }
  // v6.2.2 Structural Confluence & Dual-Tier Grade (A+ vs Grade A Stalk)
  const zoneStruct = swingStructure2Bar(cZone.slice(0, -1), dir);
  const trigStruct = swingStructure2Bar(slice, dir);
  const bosOk = zoneStruct.aligned || trigStruct.bos;
  const anchors = [];
  if (distToEma <= 1.25 || (dir === 'LONG' ? touchedEmaLong : touchedEmaShort)) anchors.push('20 EMA');
  if (dir === 'LONG' && trigStruct.prevH && Math.abs(price - trigStruct.prevH) <= atr14 * 0.8) anchors.push('S/R Flip');
  if (dir === 'SHORT' && trigStruct.prevL && Math.abs(price - trigStruct.prevL) <= atr14 * 0.8) anchors.push('S/R Flip');
  if (dir === 'LONG' && trigStruct.lastL && (price - trigStruct.lastL) <= atr14 * 1.4) anchors.push('Swing Demand');
  if (dir === 'SHORT' && trigStruct.lastH && (trigStruct.lastH - price) <= atr14 * 1.4) anchors.push('Swing Supply');
  const closedTriggerOk = dir === 'LONG' ? (last.c > last.o && clv >= 0.56) : (last.c < last.o && clv <= 0.44);

  let grade = 'A+';
  if (!template) {
    if (forceTest) {
      template = 'TEST PREVIEW CARD';
      templateShort = 'TEST CARD';
    } else if (bosOk && distToEma <= 1.25 && (dir === 'LONG' ? touchedEmaLong : touchedEmaShort)) {
      grade = 'A';
      template = 'PULLBACK STALKING (GRADE A)';
      templateShort = 'GRADE A';
    } else {
      return null;
    }
  } else if (!forceTest && (!bosOk || !closedTriggerOk)) {
    grade = 'A';
  }

  // v6.2.2 Anti-Sweep Adaptive Stop (1.45x-1.85x ATR behind confirmed swing)
  const wicks24 = slice.slice(-24).map(b => Math.max(Math.min(b.o, b.c) - b.l, b.h - Math.max(b.o, b.c))).sort((a, b) => a - b);
  const p90WickAtr = Math.max(1.45, Math.min(1.85, 1.15 + ((wicks24[Math.floor(wicks24.length * 0.9)] || 0) / Math.max(atr14, 1e-8))));
  const swingLow = trigStruct.lastL && trigStruct.lastL < price ? trigStruct.lastL : Math.min(...slice.slice(-8).map(c => c.l));
  const swingHigh = trigStruct.lastH && trigStruct.lastH > price ? trigStruct.lastH : Math.max(...slice.slice(-8).map(c => c.h));
  const sign = dir === 'LONG' ? 1 : -1;
  const rawSlDist = dir === 'LONG' ? (price - swingLow) : (swingHigh - price);
  const slDist = Math.max(rawSlDist + 0.3 * atr14, p90WickAtr * atr14);
  const sl = price - sign * slDist;

  // v6.2.2 Balanced Short-TP1 (0.85R-1.05R capped realistically) + Realistic TP2 (1.65R-2.05R)
  const pivotTarget = dir === 'LONG' ? recentHigh : recentLow;
  const pivotDist = sign * (pivotTarget - price);
  const maxTp1Atr = cfg.trigTf === '1h' ? atr14 * 2.25 : atr14 * 1.55;
  const tp1Ceil = Math.min(slDist * 1.10, Math.max(slDist * 0.85, maxTp1Atr));
  const tp1Dist = (pivotDist >= slDist * 0.85 && pivotDist <= tp1Ceil) ? pivotDist : Math.min(tp1Ceil, slDist * 0.95);
  const tp1 = price + sign * tp1Dist;
  const swingSpan = Math.max(recentHigh - recentLow, slDist * 1.65);
  const tp2 = price + sign * Math.min(slDist * 2.1, Math.max(swingSpan, slDist * 1.7));
  const rr = Math.abs(tp2 - price) / Math.max(Math.abs(price - sl), 1e-8);
  const chg24h = compute24hChange(tfMap, cTrig);

  return {
    sym,
    dir,
    grade,
    er14: +er14.toFixed(2),
    chop14: Math.round(chop14),
    bosOk,
    anchors,
    dailyTrend: dailyMacro.trend,
    expR: activeExp.expR,
    expCold: !!activeExp.cold,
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
    templateCode: templateShort === 'SPRING 2B' || templateShort === 'UPTHRUST 2B'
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
    { k: 'TP1 (50%+BE)',v: '$' + fmt(sig.tp1),   col: pal.bullSoft },
    { k: 'TP2 (AB=CD)', v: '$' + fmt(sig.tp2),   col: pal.bull }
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
    <text x="${rightX + rightW - 24}" y="${panelY + 226}" text-anchor="end" fill="${sig.edgeCaution ? pal.amber : pal.bullSoft}" font-size="14" font-weight="700">${escXml(sig.edgeBadge || '50% TP1 · BE Shield')}</text>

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

async function sendTelegram(sig) {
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
    ...(sig.edgeLesson ? [`<i>✦ ${sig.edgeLesson}</i>`] : [])
  ].join('\n');

  const pngBuf = await renderCardPng(sig);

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

// --- Continuous Learning Ledger (Audits past signals & computes rolling expectancy/lessons) ---
function loadLedger() {
  if (fs.existsSync(LEDGER_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(LEDGER_FILE, 'utf8'));
      if (parsed && Array.isArray(parsed.entries)) return parsed;
    } catch {}
  }
  return { version: '6.2.2', updatedAt: 0, updatedIso: '', stats: {}, entries: [] };
}

const SENTINEL_TF_SEC = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '1d': 86400, '1w': 604800 };

function getTimeStopMsForTf(tf) {
  const t = String(tf || '15m').toLowerCase();
  const sec = SENTINEL_TF_SEC[t] || 900;
  const bars = t === '1h' ? 8 : (t === '1d' ? 5 : (t === '1w' ? 4 : 6));
  return bars * sec * 1000;
}

async function auditOpenLedgerEntries(ledger, candleCacheBySym, now) {
  let changed = false;
  for (const e of ledger.entries) {
    if (e.status !== 'OPEN') continue;
    const tfMap = candleCacheBySym[e.sym];
    const bars = tfMap && (tfMap[e.trigTf] || tfMap['15m'] || tfMap['1h']);
    if (!Array.isArray(bars) || !bars.length) continue;

    const rUnit = Math.max(Math.abs(e.entry - e.sl), e.entry * 0.001);
    const isLong = e.dir === 'LONG';
    const lastPrice = bars.at(-1).c;
    const tfMs = (SENTINEL_TF_SEC[String(e.trigTf || '15m').toLowerCase()] || 900) * 1000;
    let hi = e.entry, lo = e.entry;
    let justHitTp1 = false;

    // Chronological bar-by-bar audit (conservative intrabar SL-first prevents false TP2 wins)
    for (const b of bars) {
      if (b.t + tfMs < e.openedAt) continue;
      if (b.h > hi) hi = b.h;
      if (b.l < lo) lo = b.l;

      const hitSl  = isLong ? (b.l <= e.sl)    : (b.h >= e.sl);
      const hitBe  = isLong ? (b.l <= e.entry) : (b.h >= e.entry);
      const hitTp1 = isLong ? (b.h >= e.tp1)   : (b.l <= e.tp1);
      const hitTp2 = isLong ? (b.h >= e.tp2)   : (b.l <= e.tp2);

      if (!e.tp1Hit) {
        if (hitSl) {
          e.status = 'SL_LOSS';
          e.rResult = -1.0;
          e.closedAt = Math.min(now, b.t + tfMs);
          changed = true;
          break;
        }
        if (hitTp1) {
          e.tp1Hit = true;
          justHitTp1 = true;
          changed = true;
        }
        if (hitTp2) {
          e.status = 'TP2_WIN';
          const tp1R = Math.abs(e.tp1 - e.entry) / rUnit;
          const tp2R = Math.abs(e.tp2 - e.entry) / rUnit;
          e.rResult = +((tp1R * 0.5) + (tp2R * 0.5)).toFixed(2);
          e.closedAt = Math.min(now, b.t + tfMs);
          changed = true;
          break;
        }
      } else {
        if (hitBe) {
          e.status = 'TP1_BE';
          e.rResult = +((Math.abs(e.tp1 - e.entry) / rUnit) * 0.5).toFixed(2);
          e.closedAt = Math.min(now, b.t + tfMs);
          changed = true;
          break;
        }
        if (hitTp2) {
          e.status = 'TP2_WIN';
          const tp1R = Math.abs(e.tp1 - e.entry) / rUnit;
          const tp2R = Math.abs(e.tp2 - e.entry) / rUnit;
          e.rResult = +((tp1R * 0.5) + (tp2R * 0.5)).toFixed(2);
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
      await sendTelegramReply(e.tgMsgId, `✅ <b>TP1 HIT (50% Banked)</b> · ${e.sym}/USDT\nTP1 <code>$${fmt(e.tp1)}</code> reached · SL locked at Breakeven.`, true);
    }

    if (e.status === 'OPEN' && e.timeStopAt && now >= e.timeStopAt && !e.tp1Hit) {
      e.status = 'TIME_STOP';
      const curR = (isLong ? (lastPrice - e.entry) : (e.entry - lastPrice)) / rUnit;
      e.rResult = +Math.max(-1.0, Math.min(2.0, curR)).toFixed(2);
      e.closedAt = now;
      changed = true;
    }
    if (e.status !== 'OPEN' && e.tgMsgId && !e.tgClosedNotified) {
      e.tgClosedNotified = true;
      const lbl = e.status === 'TP2_WIN' ? '🏆 TP2 TARGET HIT' : (e.status === 'TP1_BE' ? '🛡️ CLOSED AT BREAKEVEN (TP1 BANKED)' : (e.status === 'TIME_STOP' ? '⏱ TIME-STOP CLOSED' : '🛑 STOP LOSS HIT'));
      await sendTelegramReply(e.tgMsgId, `${lbl} · <b>${e.sym}/USDT</b>\nOutcome: <b>${e.rResult >= 0 ? '+' : ''}${e.rResult}R</b> (Peak +${e.mfeR || 0}R)`, true);
    }
  }
  return changed;
}

function computeRollingEdge(ledger, tplCode, volRegime) {
  const closed = (ledger.entries || []).filter(e => e.status !== 'OPEN').slice(0, 30);
  const byTpl = {};
  for (const e of closed) {
    const k = e.templateCode || 'PULLBACK';
    if (!byTpl[k]) byTpl[k] = { n: 0, wins: 0, sumR: 0 };
    byTpl[k].n++;
    if ((e.rResult || 0) > 0) byTpl[k].wins++;
    byTpl[k].sumR += (e.rResult || 0);
  }
  const overallN = closed.length;
  const overallWins = closed.filter(e => (e.rResult || 0) > 0).length;
  const overallExp = overallN ? closed.reduce((s, e) => s + (e.rResult || 0), 0) / overallN : 0;

  ledger.stats = {
    sampleSize: overallN,
    winRate: overallN ? +((overallWins / overallN) * 100).toFixed(1) : null,
    expectancyR: +overallExp.toFixed(2),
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
  if (tStat && tStat.n >= 3) {
    const wr = Math.round((tStat.wins / tStat.n) * 100);
    const exp = tStat.sumR / tStat.n;
    if (exp < -0.1) {
      return { edgeCaution: true, edgeBadge: `Cold ${exp.toFixed(2)}R · 0.5%`, edgeLesson: `Rolling audit (${tStat.n}): ${wr}% Win (${exp.toFixed(2)}R) — advising 0.5% size.` };
    }
    return { edgeCaution: false, edgeBadge: `Edge +${exp.toFixed(2)}R · 1.0%`, edgeLesson: `Rolling edge (${tStat.n}): ${wr}% Win · +${exp.toFixed(2)}R · Auto-Trail after TP1.` };
  }
  if (overallN >= 3) {
    return { edgeCaution: false, edgeBadge: `Desk ${overallExp >= 0 ? '+' : ''}${overallExp.toFixed(2)}R · 1.0%`, edgeLesson: `Rolling desk (${overallN}): ${Math.round((overallWins / overallN) * 100)}% Win · ${overallExp >= 0 ? '+' : ''}${overallExp.toFixed(2)}R.` };
  }
  return { edgeCaution: false, edgeBadge: '50% TP1 · Auto-Trail', edgeLesson: 'Continuous audit armed — outcomes will auto-calibrate next alerts.' };
}

async function main() {
  const ledger = loadLedger();

  if (TEST_ALERT) {
    const testSym = SYMBOLS[0] || 'BTC';
    const cfg = LENS_CONFIG.intraday;
    console.log(`TEST_ALERT=true -> Building live Liquid Glass test card for ${testSym}...`);
    const [c4h, c1h, c15m] = await Promise.all([
      fetchCandles(testSym, '4h'),
      fetchCandles(testSym, '1h'),
      fetchCandles(testSym, '15m')
    ]);
    const tfMap = { '4h': c4h, '1h': c1h, '15m': c15m };
    const sig = evaluateGrimesAPlus(testSym, c4h, c1h, c15m, cfg, tfMap, true);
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
    : (LENS_MODE === 'multi'
      ? ['intraday', 'swing']
      : (LENS_CONFIG[LENS_MODE] ? [LENS_MODE] : ['scalp', 'intraday', 'midday', 'swing']));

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

  let existingAgentsStatus = { version: '6.2.2', updatedAt: now, btcBias: null, agents: {} };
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

  let alertsSent = 0;
  let ledgerChanged = false;
  const candleCacheBySym = {};

  // Prefetch BTC 4H & 1H for v6.0 BTC Leader Correlation Gate
  let btcBias = null;
  try {
    const [b4, b1] = await Promise.all([fetchCandles('BTC', '4h'), fetchCandles('BTC', '1h')]);
    btcBias = { b4: tfTrend(b4), b1: tfTrend(b1) };
    console.log(`BTC Leader Gate: 4H=${btcBias.b4}, 1H=${btcBias.b1}`);
  } catch (e) {
    console.warn('BTC Leader Gate unavailable:', e.message);
  }

  for (const sym of SYMBOLS) {
    try {
      const neededTfs = [...new Set(['15m', '1h', '1d', ...activeLenses.flatMap(k => [LENS_CONFIG[k].biasTf, LENS_CONFIG[k].zoneTf, LENS_CONFIG[k].trigTf])])];
      const fetchedArr = await Promise.all(neededTfs.map(tf => fetchCandles(sym, tf)));
      const tfMap = {};
      neededTfs.forEach((tf, i) => { tfMap[tf] = fetchedArr[i]; });
      candleCacheBySym[sym] = tfMap;

      // Audit open trades for this symbol first so rolling stats are fresh before firing next alert
      if (await auditOpenLedgerEntries(ledger, candleCacheBySym, now)) ledgerChanged = true;

      for (const lensKey of activeLenses) {
        const cfg = LENS_CONFIG[lensKey];
        const sig = evaluateGrimesAPlus(sym, tfMap[cfg.biasTf], tfMap[cfg.zoneTf], tfMap[cfg.trigTf], cfg, tfMap, false, btcBias);
        if (!sig) continue;

        const key = `${sig.sym}_${lensKey}_${sig.dir}_${sig.grade || 'A+'}`;
        if (sentLog[key] && (now - sentLog[key]) < COOLDOWN_MS) {
          console.log(`Cooldown active for ${key}, skipping duplicate alert.`);
          continue;
        }

        if (runAgentSummary[lensKey]) {
          if (sig.grade === 'A+') {
            runAgentSummary[lensKey].aplusCount++;
            runAgentSummary[lensKey].aplus.push({ sym: sig.sym, bias: sig.dir, tpl: sig.templateShort });
          } else if (sig.grade === 'A') {
            runAgentSummary[lensKey].gradeACount++;
            runAgentSummary[lensKey].gradeA.push({ sym: sig.sym, bias: sig.dir, tpl: sig.templateShort });
          }
        }

        if (sig.grade === 'A') {
          if (SEND_GRADE_A_HEADSUP) {
            await sendTelegramGradeAHeadsUp(sig);
            sentLog[key] = now;
            alertsSent++;
            console.log(`Silent Grade-A Heads-Up sent: ${key} (${sig.template})`);
          }
          continue;
        }

        Object.assign(sig, computeRollingEdge(ledger, sig.templateCode, sig.volRegime));
        const tgMsgId = await sendTelegram(sig);
        sentLog[key] = now;
        alertsSent++;

        // Record into shared Continuous Learning ledger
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
          entry: +sig.price.toFixed(6),
          sl: +sig.sl.toFixed(6),
          tp1: +sig.tp1.toFixed(6),
          tp2: +sig.tp2.toFixed(6),
          tp1Hit: false,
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
        if (ledger.entries.length > 120) ledger.entries = ledger.entries.slice(0, 120);
        ledgerChanged = true;
        console.log(`Liquid Glass card sent & logged: ${key} (${sig.template})`);
      }
    } catch (err) {
      console.warn(`Skipped ${sym}:`, err.message);
    }
  }

  // Refresh final rolling stats and persist sentinel-ledger.json if updated
  computeRollingEdge(ledger, 'PULLBACK', 'NORMAL');
  if (ledgerChanged || !fs.existsSync(LEDGER_FILE)) {
    ledger.version = '6.2.2';
    ledger.updatedAt = now;
    ledger.updatedIso = new Date(now).toISOString();
    fs.writeFileSync(LEDGER_FILE, JSON.stringify(ledger, null, 2) + '\n');
  }

  // Persist public-safe 24/7 agents-status.json (zero secrets/PII)
  activeLenses.forEach(k => {
    sentLog._agentLastRun[k] = now;
    existingAgentsStatus.agents[k] = runAgentSummary[k];
  });
  existingAgentsStatus.version = '6.2.2';
  existingAgentsStatus.updatedAt = now;
  existingAgentsStatus.updatedIso = new Date(now).toISOString();
  existingAgentsStatus.btcBias = btcBias;
  fs.writeFileSync(AGENTS_STATUS_FILE, JSON.stringify(existingAgentsStatus, null, 2) + '\n');

  fs.writeFileSync(STATE_FILE, JSON.stringify(sentLog, null, 2));
  console.log(`Scan complete. Mode: ${LENS_MODE}, Ran agents: [${activeLenses.join(',')}], Symbols: ${SYMBOLS.length}, Alerts sent: ${alertsSent}, Ledger entries: ${ledger.entries.length}`);
}

main();
