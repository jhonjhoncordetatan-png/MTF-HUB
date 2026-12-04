# MTF Hub v5.7.0

Multi-Timeframe Grimes Market Structure Scanner, 24/7 Cloud Sentinel, and Low-Screen-Time Execution Desk for Crypto, US Stocks, and PH Stocks (PSE).

---

## Key Features in v5.7.0

### 1. Expanded Timeframes & Top-Down Grimes Lenses
* **9 Supported Intervals:** `1m`, `5m`, `15m`, `30m`, `1h`, `2h`, `4h`, `1D`, and `1W` synced across Binance, OKX, Bybit, Coinbase, and TradingView.
* **5 Ready-to-Use Lens Presets:**
  * **Scalp:** `1H -> 15m -> 5m` (Time-Stop: 6 bars / 30 min)
  * **Intraday:** `4H -> 1H -> 15m` (Time-Stop: 6 bars / 90 min)
  * **Mid-Day:** `4H -> 1H -> 30m` (Time-Stop: 6 bars / 3 hours)
  * **Swing:** `1D -> 4H -> 1H` (Time-Stop: 8 bars / 8 hours)
  * **Macro Swing:** `1W -> 1D -> 4H` (Time-Stop: 6 bars / 24 hours)

### 2. Exact Bar-Based Time-Stops & Confirm Controls
* **Exact Per-Timeframe Formula:** Automatically calculates deadlines using `bars * timeframe_seconds` (`1m` = 6m, `5m` = 30m, `15m` = 90m, `30m` = 3h, `1h` = 8h, `2h` = 12h, `4h` = 24h, `1D` = 5d, `1W` = 4w).
* **3-Way Confirm Sheet Selector:** Choose `Auto Lens` (scratches stalled trades only if TP1 is not hit), `Hard Cutoff` (exits at the deadline regardless of TP1), or `Off`.
* **Stale Order Protection:** Unfilled `Limit (20 EMA)` and `Stop` orders automatically expire after 4 trigger bars so stale setups never fill hours late.
* **Safe Real-Mode Default:** Real Portfolio trades stay **Alert Only** on Time-Stop unless you explicitly enable **Cloud Auto-Exit on Time-Stop** in Settings.

### 3. 24/7 Cloud Automation (Zero Screen Time)
* **GitHub Actions Sentinel (`sentinel.mjs`):** Scans multi-timeframe Grimes structure 24/7, posts `1200x675` Liquid Glass setup cards to Telegram with 1-tap deep-links, and audits closed outcomes into `sentinel-ledger.json`.
* **18-Stock PSE Live Sync (`pse-sync.mjs`):** Publishes `1D`/`1H` OHLCV data and the `PSEi` benchmark into `pse-data.json` during PSE market hours with zero API keys required.
* **Cloudflare Worker Relay + KV (`cloudflare-worker.js`):** Bridges CORS for mobile exchange webhooks, hides bot tokens off-device, dispatches exact-minute Cron scans, and runs optional 24/7 single-key KV Time-Stops (`TIMESTOPS_KV`) while your phone or PC is offline.

### 4. Mobile & Desktop UI Polish
* **Compact Band 0 (`Active / Occupied`):** Slim horizontal pill strip with 1-tap Position Cockpit access so `A+ Ready Now` and `PRE-A+ Forming` stay above the fold on smartphones.
* **Responsive Grimes Continuous Review:** Compact collapsible summary strip on phones and an expanded 2-column edge/lesson bar on desktop screens.
* **Multi-Exchange Execution:** Native payload support for **OKX Signal Bot 2.0** (`-USDT-SWAP`), **Bybit Webhook Signal**, **Binance Futures**, Bridge JSON, and 1-tap manual copy pills with strict Demo Mode lockouts.

---

## Quick Deployment Guide

1. **GitHub Pages Web App:**
   * Upload `index.html`, `manifest.json`, `sw.js`, `sentinel.mjs`, `sentinel-ledger.json`, `pse-sync.mjs`, `pse-data.json`, `README.md`, and the 5 `.png` icons to the root of your repository.
   * Keep `sentinel.yml` and `pse-sync.yml` inside `.github/workflows/`.
   * In GitHub **Settings -> Pages**, deploy from the `main` branch (`/ (root)`).
   * In GitHub **Settings -> Actions -> General -> Workflow permissions**, select **Read and write permissions**.

2. **GitHub Actions Secrets (Optional for 24/7 Telegram Alerts):**
   * `TELEGRAM_BOT_TOKEN`: Your Telegram bot token from `@BotFather`.
   * `TELEGRAM_CHAT_ID`: Target chat or channel ID.
   * `MTF_HUB_URL`: Your live GitHub Pages URL (for example, `https://username.github.io/repo-name`).

3. **Cloudflare Worker Relay & 24/7 KV Time-Stop (Optional):**
   * Create a free Worker at Cloudflare and paste `cloudflare-worker.js` (keep secrets in Cloudflare, never in GitHub).
   * Add `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and optional `WORKER_SECRET` under Worker **Settings -> Variables and Secrets**.
   * For 24/7 offline auto-exits, bind a KV namespace named `TIMESTOPS_KV` and add a `* * * * *` Cron Trigger, then test thoroughly on **OKX Demo Trading** before enabling live funds.

4. **Activate Update on Mobile:**
   * Open MTF Hub, go to **Settings -> Storage, Cache & Reset**, and tap **Clear Cache** once to load `v5.7.0`.
