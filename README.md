# MTF Hub v5.8.1

Multi-Timeframe Adam Grimes Market Structure Scanner, PC/Mobile Command Desk, 24/7 Cloud Sentinel, Multi-User Vault, and Quantitative Execution Suite for Crypto, US Stocks, and PH Stocks (PSE).

---

## What's New in v5.8.1

### 1. PC & Big-Screen Desktop Command Workspace (`>= 1024px` / `>= 1200px`)
* **Left Vertical Command Rail:** Automatically converts the mobile bottom dock into a fixed left sidebar rail (`78px`) on laptops and desktop monitors while aligning the header and workspace to `1440px`.
* **Scan Master-Detail Split (`>= 1200px`):** Displays a 2-column watchlist grid alongside a sticky **Desktop Grimes Inspector** showing Bar Pressure, Volatility Regime, Trend R^2, Entry/SL/TP1/TP2, and 1-click trade confirmation without covering the scanner.
* **Insights 2-Column Radar:** Shows **A+ Ready Now** and **PRE-A+ Forming** side-by-side under the 8-pill Linked Glass Lens.
* **Apps Dual-Pane Desk, Wide Report Quant Desk, & Split News Wire:** Keeps Positions + Alerts, Risk inputs + outputs, and Glass Catalyst Feed + TradingView Live Wire side-by-side on desktop screens.

### 2. Adam Grimes Books 2 & 3 Upgrades
* **Bar-by-Bar Pressure Score (*Course Workbook*):** Tags trigger candles as `Clean Impulse`, `Absorption`, `Normal Bar`, `Stall/Doji`, or `Climax Spike` using open/close range placement and 10-bar median range.
* **Volatility Memory & Shock Decay (*Quantitative Analysis*):** Tracks 5-bar vs. 20-bar realized log-return volatility (`Compressed`, `Normal Vol`, `Vol Decay`, `Extreme Vol`) and advises `0.5%` risk during shock decay.
* **Linear Regression Trend Cleanliness (R^2):** Computes 20-bar OLS R^2 to reward clean directional trends and demote random sideways drift.
* **3-Second Pre-Trade Plan Gate & 20-Trade Demo Graduation Cohort:** Displays pattern-specific playbooks, volatility sizing checks, and post-loss tilt warnings inside the Confirm sheet, plus a 20-trade validation cohort tracker in Demo Practice.
* **In-Browser 1,000-Run Monte Carlo Simulator & Significance Guard:** Resamples closed `R`-multiples to compute median 20-trade expectancy, 95% worst-case drawdown, and statistical significance (`t-stat` & sample-size guard).

### 3. Multi-User Login / Logout & Trader Behavior Telemetry
* **Isolated Trader Profiles:** Supports Sign In, Create Account, Switch Account, Guest Demo, and Logout with salted SHA-256 hashing and per-user isolated storage, plus optional Cloudflare KV `/profile/sync`.
* **Grimes Discipline Telemetry:** Measures Discipline Score (`0-100%`), A+ adherence, reaction time from A+ latch to Confirm, Market chasing flags (`> 0.65R` from 20 EMA), post-loss Tilt flags (`< 5 min`), and session logs with 1-tap CSV export.

### 4. All 6 Pre-Deployment QA Fixes Included
* **Pending Order Margin Refunds:** Auto-expired Limit/Stop orders refund reserved margin (and fees) back to available balance.
* **Node 24 GitHub Actions:** Upgraded `sentinel.yml` and `pse-sync.yml` to `node-version: '24'`, `actions/checkout@v7`, `actions/setup-node@v7`, and `actions/cache@v5`.
* **OKX Signal Bot 2.0 `LIMIT` `orderPriceOffset`:** Automatically calculates official percentage price offsets for OKX limit orders.
* **~45% Lower REST Traffic:** Locally aggregates `30m` from `15m` and `2h` from `1h`, and caches `1D`/`1W` candles for 5 minutes to prevent `HTTP 429` rate limits.
* **Exact Post-TP1 Cockpit Math:** Uses `initialMargin` for live ROE%, `origSl` for `R` multiples, and keeps the `Hard Cutoff` timer visible after TP1.
* **Lens-Scoped Continuous Review & KV Exit Deduplication:** Scopes review metrics to the active lens/market (when 3+ samples exist) and cancels KV timers before browser-side Time-Stop exits.

---

## Quick Update Steps
1. Upload the root files (`index.html`, `manifest.json`, `sw.js`, `sentinel.mjs`, `sentinel-ledger.json`, `pse-sync.mjs`, `pse-data.json`, `README.md`, and the 5 `.png` icons) and `.github/workflows/*.yml` to your GitHub `main` branch.
2. Paste `cloudflare-worker.js` into your Cloudflare Worker and click **Deploy** (with `TIMESTOPS_KV` bound and `* * * * *` Cron active).
3. Open MTF Hub, go to **Settings -> Storage, Cache & Reset**, and tap **Clear Cache** once to activate `v5.8.1`.
