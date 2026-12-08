// MTF Hub v6.3.0 — Shared 18-Stock PSE Blue-Chip + PSEi Live OHLCV Sync (Node 20+, Zero Dependencies)
import fs from 'node:fs';

const PSE_SYMBOLS = (process.env.PSE_WATCHLIST || 'SM,SMPH,BDO,BPI,MBT,ICT,JFC,ALI,AC,TEL,GLO,MER,AP,AEV,SMC,URC,PGOLD,DMC')
  .split(',').map(s => s.trim().toUpperCase()).filter(Boolean);

const OUT_FILE = 'pse-data.json';

async function fetchYahooChart(yahooSym, interval, range) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=${interval}&range=${range}&includePrePost=false`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept': 'application/json'
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${yahooSym}`);
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result || !Array.isArray(result.timestamp)) throw new Error(`Empty chart for ${yahooSym}`);

  const q = result.indicators?.quote?.[0] || {};
  const bars = [];
  for (let i = 0; i < result.timestamp.length; i++) {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i], v = q.volume?.[i];
    if (c == null || o == null || h == null || l == null || c <= 0) continue;
    bars.push({
      t: result.timestamp[i] * 1000,
      o: +o.toFixed(4),
      h: +h.toFixed(4),
      l: +l.toFixed(4),
      c: +c.toFixed(4),
      v: Math.max(Math.round(v || 0), 1)
    });
  }
  const meta = result.meta || {};
  return { bars, meta };
}

async function syncSymbol(sym) {
  const ySym = `${sym}.PS`;
  const [daily, hourly] = await Promise.all([
    fetchYahooChart(ySym, '1d', '6mo'),
    fetchYahooChart(ySym, '60m', '1mo').catch(() => ({ bars: [], meta: {} }))
  ]);
  if (daily.bars.length < 15) throw new Error(`Too few daily bars for ${sym}`);
  const last = daily.bars.at(-1);
  const prev = daily.bars.at(-2) || last;
  const prevClose = daily.meta.chartPreviousClose || prev.c || last.c;
  const chgPct = prevClose > 0 ? +(((last.c - prevClose) / prevClose) * 100).toFixed(2) : 0;

  return {
    close: last.c,
    chgPct,
    d1: daily.bars.slice(-96),
    h1: hourly.bars.slice(-96)
  };
}

async function main() {
  let prevData = { synced: false, updatedAt: 0, benchmark: null, symbols: {} };
  if (fs.existsSync(OUT_FILE)) {
    try { prevData = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8')); } catch {}
  }

  const nextSymbols = Object.assign({}, prevData.symbols || {});
  let benchmark = prevData.benchmark || null;

  // Fetch PSEi benchmark (^PSEI or PSEI.PS) for Relative Strength (RS vs PSEi)
  for (const bmSym of ['PSEI.PS', '^PSEI']) {
    try {
      const bm = await fetchYahooChart(bmSym, '1d', '1mo');
      if (bm.bars.length >= 2) {
        const l = bm.bars.at(-1), p = bm.bars.at(-2);
        benchmark = {
          symbol: 'PSEI',
          close: l.c,
          chgPct: p.c > 0 ? +(((l.c - p.c) / p.c) * 100).toFixed(2) : 0
        };
        break;
      }
    } catch {}
  }

  let okCount = 0;
  for (const sym of PSE_SYMBOLS) {
    try {
      nextSymbols[sym] = await syncSymbol(sym);
      okCount++;
      console.log(`Synced ${sym}.PS -> PHP ${nextSymbols[sym].close} (${nextSymbols[sym].chgPct}%) [${nextSymbols[sym].d1.length}d / ${nextSymbols[sym].h1.length}h]`);
    } catch (err) {
      console.warn(`Skipped ${sym}.PS:`, err.message);
    }
    // Gentle spacing to keep Yahoo Finance happy
    await new Promise(r => setTimeout(r, 220));
  }

  const payload = {
    version: '6.3.0',
    synced: okCount > 0 || !!prevData.synced,
    updatedAt: Date.now(),
    updatedIso: new Date().toISOString(),
    benchmark,
    symbols: nextSymbols
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(payload));
  console.log(`PSE sync finished: ${okCount}/${PSE_SYMBOLS.length} symbols updated.`);
}

main();
