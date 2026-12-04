// MTF Hub v5.6.3 — 24/7 Headless Adam Grimes Multi-Lens Sentinel (Node 20+, Zero Dependencies)
import fs from 'node:fs';

const SYMBOLS = (process.env.WATCHLIST || 'BTC,ETH,SOL,XRP,DOGE,BNB,ADA,AVAX,LINK,SUI')
  .split(',').map(s => s.trim().toUpperCase()).filter(Boolean);

// LENS_MODE: 'intraday' (4H->1H->15m) | 'scalp' (1H->15m->5m) | 'swing' (1D->4H->1H) | 'multi' (Intraday + Swing)
const LENS_MODE = (process.env.LENS_MODE || 'intraday').trim().toLowerCase();
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID   = process.env.TELEGRAM_CHAT_ID || '';
const APP_URL   = (process.env.MTF_HUB_URL || '').replace(/\/+$/, '');
const COOLDOWN_MS = Number(process.env.ALERT_COOLDOWN_MIN || 45) * 60_000;
const STATE_FILE = '.sentinel-state.json';

const LENS_CONFIG = {
  scalp:    { label: 'SCALP (1H → 15m → 5m)',    biasTf: '1h', zoneTf: '15m', trigTf: '5m',  adxMin: 16 },
  intraday: { label: 'INTRADAY (4H → 1H → 15m)', biasTf: '4h', zoneTf: '1h',  trigTf: '15m', adxMin: 18 },
  swing:    { label: 'SWING (1D → 4H → 1H)',     biasTf: '1d', zoneTf: '4h',  trigTf: '1h',  adxMin: 18 }
};

// --- Math Helpers (Synced with MTF Hub v5.6.3 Grimes Engine) ---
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

// --- Market Data Fetcher (Binance Vision Primary + Coinbase Fallback) ---
async function fetchCandles(sym, tf) {
  const binMap = { '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h', '1d': '1d' };
  const cbMap  = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400 };

  try {
    const r = await fetch(
      `https://data-api.binance.vision/api/v3/klines?symbol=${sym}USDT&interval=${binMap[tf]}&limit=85`,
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
      headers: { 'User-Agent': 'MTF-Hub-Sentinel/5.6.3' },
      signal: AbortSignal.timeout(8000)
    }
  );
  if (!r2.ok) throw new Error(`${sym} ${tf} unavailable`);
  const rows2 = (await r2.json()).slice(0, 200).reverse().map(k => ({ t: k[0] * 1000, l: +k[1], h: +k[2], o: +k[3], c: +k[4], v: +k[5] }));
  if (tf === '4h') {
    const agg = [];
    for (let i = 0; i < rows2.length; i += 4) {
      const ch = rows2.slice(i, i + 4);
      if (ch.length) agg.push({ t: ch[0].t, o: ch[0].o, h: Math.max(...ch.map(x => x.h)), l: Math.min(...ch.map(x => x.l)), c: ch.at(-1).c, v: ch.reduce((s, x) => s + x.v, 0) });
    }
    return agg.slice(-50);
  }
  return rows2.slice(-85);
}

function tfTrend(candles) {
  const closes = candles.map(c => c.c);
  const e9 = ema(closes, 9).at(-1), e21 = ema(closes, 21).at(-1);
  const diff = ((e9 - e21) / closes.at(-1)) * 100;
  return diff > 0.03 ? 'BULL' : (diff < -0.03 ? 'BEAR' : 'NEUTRAL');
}

// --- Grimes A+ Evaluation Engine (Synced with v5.6.3 Fixes) ---
function evaluateGrimesAPlus(sym, cBias, cZone, cTrig, cfg) {
  const biasDir = tfTrend(cBias);
  const zoneDir = tfTrend(cZone);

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

  let dir = null;
  if (biasDir === 'BULL' && zoneDir === 'BULL') dir = 'LONG';
  else if (biasDir === 'BEAR' && zoneDir === 'BEAR') dir = 'SHORT';
  if (!dir) return null;

  // Hard Vetoes (Divergence Veto ONLY when pressing outer Keltner extreme — never during healthy pullbacks)
  const chopVeto = adx14 < cfg.adxMin;
  const freeBarVeto = (dir === 'LONG' && last.l > kcUpper) || (dir === 'SHORT' && last.h < kcLower);
  const recentHigh = Math.max(...slice.slice(-20, -1).map(c => c.h));
  const recentLow  = Math.min(...slice.slice(-20, -1).map(c => c.l));
  const divergenceVeto = (dir === 'LONG' && kcPct > 82 && last.h >= recentHigh && fNow < fMax * 0.85) ||
                         (dir === 'SHORT' && kcPct < 18 && last.l <= recentLow && fNow > fMin * 0.85);

  if (chopVeto || freeBarVeto || divergenceVeto) return null;

  const barRange = Math.max(last.h - last.l, 1e-8);
  const clv = (last.c - last.l) / barRange;
  const distToEma = Math.abs(last.c - ema20) / Math.max(atr14, 1e-8);
  const insidePrev = prev.h <= slice.at(-3).h && prev.l >= slice.at(-3).l;

  let template = null;
  const fastHookBull = fNow > fPrev && fPrev <= sNow && fNow > sNow;
  const fastHookBear = fNow < fPrev && fPrev >= sNow && fNow < sNow;

  const touchedEmaLong = last.l <= ema20 + 0.75 * atr14 || prev.l <= ema20 + 0.75 * atr14;
  const touchedEmaShort = last.h >= ema20 - 0.75 * atr14 || prev.h >= ema20 - 0.75 * atr14;

  if (dir === 'LONG') {
    if (distToEma <= 1.5 && clv >= 0.56 && touchedEmaLong && last.c > last.o) {
      template = 'PULLBACK CONTINUATION';
    } else if (fastHookBull && clv >= 0.55) {
      template = 'THE ANTI (TREND SHIFT)';
    } else if (last.l < recentLow && last.c > recentLow && clv >= 0.58) {
      template = 'FAILURE TEST (SPRING 2B)';
    } else if (insidePrev && last.c > prev.h && clv >= 0.58) {
      template = 'COILED BASE BREAKOUT';
    }
  } else {
    if (distToEma <= 1.5 && clv <= 0.44 && touchedEmaShort && last.c < last.o) {
      template = 'PULLBACK CONTINUATION';
    } else if (fastHookBear && clv <= 0.45) {
      template = 'THE ANTI (TREND SHIFT)';
    } else if (last.h > recentHigh && last.c < recentHigh && clv <= 0.42) {
      template = 'FAILURE TEST (UPTHRUST 2B)';
    } else if (insidePrev && last.c < prev.l && clv <= 0.42) {
      template = 'COILED BASE BREAKOUT';
    }
  }
  if (!template) return null;

  const swingLow = Math.min(...slice.slice(-8).map(c => c.l));
  const swingHigh = Math.max(...slice.slice(-8).map(c => c.h));
  const sign = dir === 'LONG' ? 1 : -1;
  const rawSlDist = dir === 'LONG' ? (price - swingLow) : (swingHigh - price);
  const slDist = Math.max(rawSlDist + 0.2 * atr14, 1.15 * atr14);
  const sl = price - sign * slDist;

  const pivotTarget = dir === 'LONG' ? recentHigh : recentLow;
  const pivotDist = Math.abs(pivotTarget - price);
  const tp1 = pivotDist >= slDist * 1.1 ? pivotTarget : (price + sign * slDist * 1.35);
  const swingSpan = Math.max(recentHigh - recentLow, slDist * 2.0);
  const tp2 = price + sign * Math.max(swingSpan, slDist * 2.1);

  return { sym, dir, template, lensLabel: cfg.label, price, sl, tp1, tp2, adx14, clv };
}

const fmt = (n) => n >= 100 ? n.toFixed(2) : (n >= 1 ? n.toFixed(4) : n.toFixed(6));

async function sendTelegram(sig) {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.log('[DRY RUN]', sig);
    return;
  }
  const emoji = sig.dir === 'LONG' ? '🟢' : '🔴';
  const deepLink = APP_URL ? `${APP_URL}/?sym=${sig.sym}&tab=insights&confirm=1` : '';
  const text = [
    `${emoji} <b>MTF HUB A+ ${sig.dir} — ${sig.sym}</b>`,
    `<b>Template:</b> ${sig.template}`,
    `<b>Lens:</b> ${sig.lensLabel} · ADX ${sig.adx14.toFixed(1)} · CLV ${(sig.clv * 100).toFixed(0)}%`,
    ``,
    `<b>Entry:</b>  $${fmt(sig.price)}`,
    `<b>Stop:</b>   $${fmt(sig.sl)}`,
    `<b>TP1 (50% + BE):</b> $${fmt(sig.tp1)}`,
    `<b>TP2 (AB=CD):</b>    $${fmt(sig.tp2)}`
  ].join('\n');

  const body = {
    chat_id: CHAT_ID,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(deepLink ? {
      reply_markup: {
        inline_keyboard: [[{ text: `⚡ Validate & Confirm ${sig.sym} Trade`, url: deepLink }]]
      }
    } : {})
  };

  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`Telegram error ${res.status}: ${await res.text()}`);
}

async function main() {
  let sentLog = {};
  if (fs.existsSync(STATE_FILE)) {
    try { sentLog = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch {}
  }

  const activeLenses = LENS_MODE === 'multi'
    ? ['intraday', 'swing']
    : (LENS_CONFIG[LENS_MODE] ? [LENS_MODE] : ['intraday']);

  const now = Date.now();
  let alertsSent = 0;

  for (const sym of SYMBOLS) {
    try {
      const neededTfs = [...new Set(activeLenses.flatMap(k => [LENS_CONFIG[k].biasTf, LENS_CONFIG[k].zoneTf, LENS_CONFIG[k].trigTf]))];
      const fetchedArr = await Promise.all(neededTfs.map(tf => fetchCandles(sym, tf)));
      const tfMap = {};
      neededTfs.forEach((tf, i) => { tfMap[tf] = fetchedArr[i]; });

      for (const lensKey of activeLenses) {
        const cfg = LENS_CONFIG[lensKey];
        const sig = evaluateGrimesAPlus(sym, tfMap[cfg.biasTf], tfMap[cfg.zoneTf], tfMap[cfg.trigTf], cfg);
        if (!sig) continue;

        const key = `${sig.sym}_${lensKey}_${sig.dir}`;
        if (sentLog[key] && (now - sentLog[key]) < COOLDOWN_MS) {
          console.log(`Cooldown active for ${key}, skipping duplicate alert.`);
          continue;
        }

        await sendTelegram(sig);
        sentLog[key] = now;
        alertsSent++;
        console.log(`Alert sent: ${key} (${sig.template})`);
      }
    } catch (err) {
      console.warn(`Skipped ${sym}:`, err.message);
    }
  }

  fs.writeFileSync(STATE_FILE, JSON.stringify(sentLog, null, 2));
  console.log(`Scan complete. Mode: ${LENS_MODE}, Symbols: ${SYMBOLS.length}, Alerts sent: ${alertsSent}`);
}

main();
