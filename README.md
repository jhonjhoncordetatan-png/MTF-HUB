# MTF Hub v5.4 — Top-Down Co-Pilot & Full Execution Engine

## What's New in v5.4
- **Full-Blown Execution Engine (Demo Practice & Real Portfolio):**
  - **Unified Execution Ticket:** Both **Demo Practice** and **Real Portfolio** use the same pro ticket with **Market**, **Limit**, and **Stop-Trigger** order types, **Risk-% Auto-Sizing** (`0.5%`, `1%`, `2%`), **1-Tap Structure Snap Chips** (`SL: Swing`, `TP1: 24h H/L`, `TP2: S/R Zone`), and live **Est. Fee & Liquidation** calculations.
  - **Pending Orders Queue:** Queues Limit & Stop orders in **Apps** and fills them automatically on the exact millisecond WebSocket tick.
  - **Split `TP1 / TP2` + Auto-Breakeven Shield (`BE LOCKED`) & `+1.0R` Trailing Stop:** Automatically banks 50% at `TP1` and locks `SL` at Entry (`0R` risk), with optional `+1.0R` trailing stop protection.
  - **Upgraded Exchange Signal Bridge:** Fires structured `Entry / SL / TP1 / TP2` JSON payloads to OKX Signal Bot, 3Commas, Binance Webhook, or Google Apps Script.
- **Universal Smooth Momentum Scrolling & 5-Tab Drag-Down Refresh:**
  - Fixed `html, body` overflow clipping (`overflow-x: clip` + `overscroll-behavior-y: contain`) and added non-passive pull handoff so dragging down refreshes **Scan**, **News**, **Report**, **Apps**, and **Insights** smoothly on iOS & Android.

## Deploy to GitHub Pages
1. Extract all 8 files from `mtf-hub-v5.4.zip` into the root folder of your GitHub repository (`index.html`, `sw.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `README.md`).
2. Commit and push to `main`.
3. Open your GitHub Pages URL on your phone and reload once (or tap **Settings → Clear Cache** in the app) to activate `mtf-hub-v5.4`.
