# MTF Hub v3 — Mobile Multi-Timeframe Command Center (PWA)

Zero-dependency, single-file mobile PWA featuring an Apple iOS Liquid Glass UI, millisecond WebSocket feeds, embedded TradingView charts, 4-pillar confluence scanning, S/R bar replay, and a $10k paper trading sandbox.

## What's Included in This Bundle
- `index.html` — Complete v3 PWA (inline base64 iOS icon + inline SVG favicon; no external images required)
- `sw.js` — Network-first v3 service worker (automatically pulls fresh updates when you push to GitHub Pages)
- `manifest.json` — Installable Home Screen manifest with embedded vector & PNG icons
- `README.md` — Deployment guide

## What's New in v3
1. **Millisecond Real-Time WebSockets + rAF Smooth Paint:** Streams live `@aggTrade` ticks on Binance (plus real-time `trades`/`publicTrade`/`ticker` streams on OKX, Bybit, and Coinbase) with automatic failover and frame-synced DOM & canvas painting.
2. **Embedded Live TradingView Chart:** Tap any coin card and toggle between **MTF Levels** (live pulsing price + candle countdown + EMA 9/21 + Entry/SL/TP/R1/S1) and **Live TV Chart** synced to your active exchange and theme.
3. **Redesigned Liquid Glass Share PNG (1200x675):** Theme-synced High-DPI setup and forward-test report cards featuring live mini candlesticks, execution levels, 5-TF alignment bars, and 4-pillar stats.
4. **Auto-Updating `sw.js` Cache:** Bumped to `mtf-hub-v3` with network-first HTML fetching so mobile devices load updates automatically.

## Deploy / Update on GitHub Pages
1. Extract `mtf-hub-pwa-v3.zip`.
2. In your GitHub repository (`Code` tab), click **Add file -> Upload files**.
3. Drag and drop all 4 extracted files (`index.html`, `sw.js`, `manifest.json`, `README.md`) into the root folder to overwrite the previous files and click **Commit changes**.
4. Wait 1–2 minutes for GitHub Pages to finish deploying, then reopen MTF Hub on your phone or browser.
