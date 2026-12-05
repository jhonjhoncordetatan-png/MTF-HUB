# MTF Hub v5.8.3

Multi-Timeframe Adam Grimes Market Structure Scanner (Books 1-3), 6-Theme Uniform PC/Mobile/Smart-Device Command Desk, 24/7 Cloud Sentinel, Multi-User Vault, and Quantitative Execution Suite for Crypto, US Stocks, and PH Stocks (PSE).

---

## What's New in v5.8.3

### 1. 100% 6-Theme Uniformity Across Every Component
* Rebuilt the **Premium 3-Icon Top Bar**, **Status Pill (including Demo Amber)**, **PC Left Command Rail**, **Bottom Navigation Dock**, **Settings Profile Hero Card**, **Login Gate**, and **Grimes Quant / Monte Carlo Cards** to bind strictly to each theme's CSS tokens (`--bg-canvas`, `--bg-card`, `--bg-card-elev`, `--bg-input`, `--glass-bg`, `--glass-dock`, `--glass-border`, `--glass-spec`, `--hairline`, `--text-primary`, `--text-secondary`, `--accent`, `--fade-bottom`, `--shadow-lg`).
* Switching across all 6 themes — **Nordic Slate**, **OLED Midnight**, **Night Amber**, **Charcoal Teal**, **Institutional Navy**, and **Soft Daylight** — now updates every surface, border, icon, and fade seamlessly.

### 2. Restored Auto-Hide Bottom Bar on Scroll
* On phones and compact screens, the 5-icon bottom bar (**Scan**, **News**, **Report**, **Apps**, **Insights**) smoothly glides away when scrolling down to maximize chart and card space, and springs back immediately when scrolling up or tapping the top.
* On PC / big screens (`>= 1024px`), the theme-matched 78px Left Command Rail remains permanently pinned.

### 3. Includes All v5.8.2 Retouches & 5 Intraday Accuracy Fixes
* **Premium 3-Icon Top Bar** (`Search`, `Controls`, `Settings`) + **Settings Profile Hero Card** (avatar, discipline score, Switch Account, Log Out).
* **5 Intraday (`4H -> 1H -> 15m`) Fixes:** Noise-free Intraday `lensSet` (`15m/30m/1h/4h`), signed `TP1` validation in `sentinel.mjs`, closed-bar `barQuality`, structural `0.85R` S/R clearance check, and chronological SL-first ledger auditing.
* **Node 24 GitHub Actions** (`actions/checkout@v7`, `actions/setup-node@v7`, `actions/cache@v5`) and Cloudflare Worker `v5.8.3`.

---

## Quick Update Steps
1. Upload the root files (`index.html`, `sentinel.mjs`, `sw.js`, `manifest.json`, `sentinel-ledger.json`, `pse-sync.mjs`, `pse-data.json`, `README.md`, and the 5 `.png` icons) and `.github/workflows/*.yml` to your GitHub `main` branch.
2. Paste `cloudflare-worker.js` into your Cloudflare Worker and click **Deploy** (verify `/health` returns `"version": "5.8.3"`).
3. Open MTF Hub, go to **Settings -> Storage, Cache & Reset**, and tap **Clear Cache** once to activate `v5.8.3`.
