# MTF Hub v5.6.3 — Final Unified Release (Grimes Engine Fix, Swipe Widget Drawer & 18-Stock PSE Sync)

## What's New in v5.6.3
- **Decluttered 3-Icon Top Bar + Left-Side Swipe Widget Drawer:**
  - Removed the 4th top-right Widget grid button (leaving **Search**, **Controls**, and **Settings**).
  - **Swipe right** from the left side (or tap the quiet frosted glass handle on the left edge) on any tab to open the **Live Widgets Drawer** (A+ Radar, Active Trade, Mini Sparkline, Market Pulse & PSEi, and 1-tap Fullscreen Desk Mode).
- **5 Grimes Engine Fixes (No More 30-Minute A+ Wait or Disappearing Setups):**
  - **Fixed Divergence Veto:** Only vetoes when price is actively pressing outer Keltner extremes—never during healthy 20 EMA pullbacks.
  - **16-Bar Impulse Memory + Keltner Tag:** Remembers MACD impulse pops and Keltner band tags across full 10–16 bar pullbacks.
  - **2.5s Live WebSocket Re-Scoring:** Re-evaluates Grimes confluence directly on incoming WS ticks instead of waiting on slow REST polls.
  - **Lens-Aware Scalp, Intraday & Swing Calibration:** Fetches **native `1D` candles** on all crypto adapters; scores **Scalp (`1H→15m→5m`)**, **Intraday (`4H→1H→15m`)**, and **Swing (`1D→4H→1H`)** strictly on their own timeframes with matching latches (`60s` / `3m` / `10m`).
  - **Closed-Bar Climax Stability:** Evaluates Keltner Free-Bar & 3-bar climax vetoes on closed candles so mid-bar wicks don't cause false flickers.
- **Deeper Grimes Edge (First-Glance Clarity):**
  - **Relative Strength (`RS vs BTC` / `RS vs PSEi`)** and **Volatility Regime (`SQZ` / `SHOCK`)** tags.
  - **Auto-Reduced `0.5%` Risk** suggested automatically on counter-trend **Failure Test** & **The Anti** setups inside the **Validate & Confirm Trade** sheet.
- **Real 18-Stock PSE Data Feed for Shared Telegram Groups + Crisp PSE SVG Logos:**
  - Embedded crisp vector brand logos for **`SM`**, `SMPH`, `BDO`, `BPI`, `MBT`, `ICT`, `JFC`, `ALI`, `AC`, `TEL`, `GLO`, `MER`, `AP`, `AEV`, `SMC`, `URC`, `PGOLD`, and `DMC` (eliminating broken Google favicon globes).
  - Included **`pse-sync.mjs` + `.github/workflows/pse-sync.yml`** to automatically publish real 18-stock PSE `1D`/`1H` OHLCV candles + `PSEi` benchmark into `pse-data.json` every 15 minutes during PSE trading hours—zero API keys, zero CORS issues, scales to entire Telegram groups.
  - **No Fake Signals Guardrail:** Never fires fake A+ badges on synthetic PSE bars before the first sync; shows `TV Live Chart` cleanly until synced.

## One-Place GitHub Upload (14 Files)
1. Unzip `mtf-hub-v5.6.3-final-github.zip`.
2. Upload all **12 root files** (`index.html`, `manifest.json`, `sw.js`, `sentinel.mjs`, `pse-sync.mjs`, `pse-data.json`, `README.md`, and the **5 redesigned `#0B0E14` PNG icons**) into your repo root (overwriting old files cleanly).
3. Ensure both workflows exist under `.github/workflows/`:
   - `.github/workflows/sentinel.yml` (24/7 Telegram A+ Sentinel — defaults to `LENS_MODE=multi` for Intraday + Swing)
   - `.github/workflows/pse-sync.yml` (Automated 18-stock PSE live data sync)
4. In GitHub **Actions**, run **MTF Hub PSE 18-Stock Live Data Sync** once manually to populate `pse-data.json` immediately (make sure **Settings → Actions → General → Workflow permissions** allows **Read and write permissions**).
5. Open MTF Hub on your phone and tap **Settings → Clear Cache** once to activate `mtf-hub-v5.6.3`.
