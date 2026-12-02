# MTF Hub — Multi-Timeframe Trading Command Center (PWA)

A mobile-first, iOS **"Liquid Glass"** & **Apple Inset Grouped** Progressive Web App (PWA) built for real-time Crypto (`OKX`, `Bybit`, `Binance`) and US Stocks (`Finnhub`, `Twelve Data`) confluence scanning, structural charting, bar-by-bar candle replay, and `$10,000` paper execution.

---

## Included Files (4-File Zero-Build Bundle)

| File | Purpose |
| :--- | :--- |
| `index.html` | Self-contained iOS Liquid Glass UI, 4-Pillar Confluence Engine, Layer 2 S/R & Replay Lab, `$10k` Paper Sandbox, and Webhook Bridge |
| `manifest.json` | Installable iOS / Android standalone PWA manifest with vector app icon and quick shortcuts |
| `sw.js` | Offline-capable Service Worker (network-only for live exchange candles, stale-while-revalidate for app shell) |
| `README.md` | Deployment, exchange connection, webhook setup, and security guide |

---

## Architecture Overview

### Layer 1: Non-Overlapping 4-Pillar Indicators
1. **Trend (`EMA 9 / 21` across `1m, 5m, 15m, 1h, 4h`):** Filters directional bias and choppy markets.
2. **Momentum (`RSI 14`):** Evaluates speed and exhaustion so setups avoid buying overextended tops or shorting bottoms.
3. **Volatility (`ATR 14`):** Sets dynamic Stop-Loss breathing room (`1.2x`, `1.5x`, or `2.0x` ATR).
4. **Volume (`Relative Volume / RVOL`):** Confirms real market participation behind breakouts.

### Layer 2: Structural Charting & Rehearsal Tools
* **Auto + Custom Horizontal Support & Resistance:** Automatically plots `1h` Swing `R1` and `S1` levels and lets you add custom horizontal S/R levels with **Bell Alerts**.
* **Bar-by-Bar Candle Replay (`Report → Backtest & Replay`):** Step forward/backward (`Prev / Play / Next`), plot horizontal structure, and rehearse `Sim Buy` / `Sim Sell` entries.
* **Forward-Test MAE / MFE Ledger:** Tracks live `OPEN → WIN / LOSS / EXPIRED` outcomes along with Maximum Favorable Excursion (`MFE`) and Maximum Adverse Excursion (`MAE`).

---

## 1-Minute GitHub Pages Deployment

1. Create a new repository on GitHub (for example, `mtf-hub`).
2. Upload all **4 files** (`index.html`, `manifest.json`, `sw.js`, `README.md`) to the root of the `main` branch.
3. Open **Repository Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose `main` / `/ (root)`, and click **Save**.
5. Wait ~60 seconds, then open `https://<your-username>.github.io/mtf-hub/` on your phone:
   * **iOS (Safari):** Tap **Share → Add to Home Screen** for full-screen native Liquid Glass mode.
   * **Android (Chrome):** Tap **Menu (⋮) → Install app / Add to Home screen**.

---

## Connecting Live Data & Webhooks Safely

* **Live Crypto Scanning (No API Key Needed):** Open **Settings (Gear Icon) → Data Feeds → Crypto Exchange**, choose **OKX**, **Bybit**, or **Binance**, turn off **Demo Test Mode**, and tap **Save**. The app connects directly to public candlestick streams.
* **Live US Stocks (Optional):** Create a free API key at `finnhub.io`, paste it into **Settings → Data Feeds → Stocks API Key**, and switch to **US Stocks Market** from the top-left status pill.
* **Discord / Bot Webhooks (`OKX Signal Bot`, `Binance Webhook`, `3Commas`, `Cornix`):**
  * Never paste raw exchange Secret Keys or Passphrases into browser apps.
  * Paste your **Discord Webhook URL** or **Bot Signal Webhook URL** into **Settings → Simulation & Automation → Discord / Bot Webhook URL**, pick the matching payload format, and click **Test Ping**.
