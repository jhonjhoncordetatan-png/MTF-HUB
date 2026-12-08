# MTF Hub v6.3.0 — 6-Book Grimes MTF Trading Desk & 24/7 Sentinel

Upgraded full release combining Adam Grimes' market-structure engine with six foundational trading frameworks and audited 24/7 GitHub Actions automation.

## What's Upgraded in v6.3.0
1. **Schwager Asymmetric Payoff & Honest Net-of-Fee Audit:** Fixed inverted `0.85R` TP1 / immediate breakeven math. TP1 now targets `1.25R–1.55R` (35% partial bank), SL steps to a `-0.25R` shield until `+1.50R` unlocks breakeven, and TP2 targets `2.4R–3.2R` runners. All ledger outcomes deduct `0.15%` round-trip fees.
2. **Murphy S/R & Volume Parity:** Unified Wilder RMA ATR/ADX across `sentinel.mjs` and `index.html`, ported multi-TF S/R `1.15R` runway checks into `sentinel.mjs`, and gated A+ entries on `RVOL >= 1.15x`.
3. **Nison Candlestick & Anti-Chase Gate:** Requires confirmed Hammer, Shooting Star, Engulfing, or Impulse closes and blocks signals where live price already ran `> 0.42 ATR` past the closed trigger bar.
4. **O'Neil Cross-Sectional Relative Strength Ranker:** Ranks the full watchlist by `24h (60%) + 7D (40%)` performance—restricting trend LONGS to top-half RS leaders and trend SHORTS to bottom-half laggards.
5. **Douglas Portfolio Guardrails:** Removed the 10-hour recency-noise self-simulation bonus, enforced `>= 20` net-of-fee trades before sizing calibration, capped correlated same-direction open alerts (`MAX_SAME_DIR_OPEN=2`), and added an 18-hour circuit breaker after 3 consecutive losses or `-2.5R` daily drawdown.
6. **Graham Derivatives Funding & Sentiment Veto:** Fetches live perpetual funding rates (Binance Futures + Bybit linear fallback) and Fear & Greed to veto crowded tops and capitulation bottoms.
7. **Optional AI Context Gate:** Set `AI_GATE_API_URL` and `AI_GATE_API_KEY` in GitHub Secrets to run a lightweight LLM context reviewer exclusively on verified A+ candidates (`APPROVE`, `REDUCE_HALF`, or `VETO`).
8. **24/7 Stability & Bug Fixes:** Fixed post-entry bar auditing (`b.t >= openedAt`), moved auditing outside the symbol loop, aligned Coinbase fallback bars to UTC boundaries (`aggregateBarsByStep`), fixed Finnhub quote-only `liveData: false`, shifted Sentinel cron to reliable 15-minute intervals (`default3`), cached `~/.npm`, and eliminated Git commit bloat via change-only / 60-minute heartbeat commits.

## Quick Verification (Node 20/24)
```bash
node --check sentinel.mjs && node --check pse-sync.mjs && node --check sw.js
npm run sentinel
npm run pse:sync
```

## GitHub Deployment
Extract this archive into your repository root (preserving `.github/workflows/sentinel.yml` and `.github/workflows/pse-sync.yml`), commit to `main`, and verify Actions are enabled under the **Actions** tab.
