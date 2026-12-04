# MTF Hub v5.7.0 — Wider Timeframes (30m/2h/1W), Exact Time-Stops, 24/7 Cloud KV Exit, Compact Band 0 & Responsive Review

# MTF Hub v5.6.9 — Active-Trade Awareness, Occupied Slots, Dual Telegram Sync, Multi-Exchange Mirror & Fintech Palettes

## What's New in v5.6.9
- **Working Now Strip & Occupied-Slot Duplicate Guard (`index.html`):**
  - Slim frosted **Working Now** bar docked at the top of **Scan** and **Insights** whenever a trade or limit order is active (`Working · BTC LONG +$24.10 (+0.6R) · Cockpit ↗`), disappearing cleanly when flat.
  - Confirmed symbols move automatically out of **A+ Ready Now** into **Band 0: Active / Occupied** in **Insights** and show an **`IN TRADE`** / **`QUEUED`** badge on **Scan** cards.
  - Double-tap lock + duplicate entry prevention across Confirm Trade and Edit Full Ticket (with an explicit **Allow Scale-In** override only inside Edit Full Ticket), plus duplicate-safe Telegram deep-link routing that jumps straight to your **Position Cockpit** if already working.
- **Uniform Smartphone Notification Rail & Zero-Scroll Confirm Sheet (`index.html`):**
  - Unified notification rail (`safe-area + 64px` with `8px` breathing gap below the header), smooth `translate3d` toast motion, `30px` dismiss target, and **swipe-up to dismiss** on A+ drop banners.
  - Pinned frosted Confirm footer (`✓ Confirm Trade`, inline `Post to TG` pill, `OKX/BYBIT ARMED` badge, `Edit Full Ticket / Inspect Chart`) that never scrolls off-screen, compact 4-column tabular strips (`Entry · SL · TP1 · TP2` & `Margin · Size · Risk · R:R`), and a **tucked Exit Mode pill** (`Exit: Split + Trail ⇄` / `Exit: Full 100% ⇄`).
- **Action-Priority Notification Sounds & Haptics (`index.html`):**
  - Persistent gesture-unlocked Web Audio synthesizer with distinct calm tones strictly for tap-needed events (A+ Ready, S/R Bell, Confirm/Fill, TP1/Win, Time-Stop/SL), Android haptic pulses, and a **Sound Profile (`Glass Chime / Subtle Desk / Muted`) + Test** row in Settings.
- **Dual Telegram Sync with Delivery Receipts & Threaded Replies (`index.html`, `sentinel.mjs`):**
  - Two opt-in Settings toggles (OFF by default): **Auto-Sync on Grimes A+** and **Broadcast on Confirm Trade**, with a subtle **`TG`** badge in the top status pill when armed and automatic suppression in **Demo Test Mode**.
  - Captures Telegram's `message_id` for real delivery receipts (`✓ TG Sent · HH:MM` or `✕ TG Retry`), avoids duplicate spam by replying to active A+ threads on Confirm, sends **silent threaded replies** on TP1 Hit and Close, and embeds snapshot params (`dir`, `entry`, `sl`, `tp1`, `tp2`, `ts`) in the button URL with a **stale-price guard** (`>0.5R` slippage switches to 20 EMA Limit).
- **Multi-Exchange Real Mirroring + Free Cloudflare Worker Relay (`index.html`, `cloudflare-worker.js`):**
  - Preferred Execution App selector (**OKX**, **Bybit**, **Binance**, **Coinbase Advanced**, **PSE / Investagrams**) with **1-tap copy pills** (`Entry`, `SL`, `TP1`, `TP2`, `Qty`) + direct pair jump in **Real Portfolio** mode.
  - Fixed **OKX Signal Bot 2.0** (`-USDT-SWAP`, `margin` sizing, `maxLag: "60"`, Entry + Exit sync), **Bybit Webhook Signal**, **Binance Futures**, per-symbol webhook overrides, and a hard **Real-Only** safety lockout.
  - Included ready-to-paste **`cloudflare-worker.js`** (Free Tier: 100k req/day) for zero-CORS mobile webhooks, hidden bot tokens, and exact-minute GitHub `workflow_dispatch` cron triggers.
- **Refined Fintech Psychology Palettes (`index.html`, `sentinel.mjs`):**
  - Updated **Nordic Slate** (Trust Blue + Brushed Gold), **Institutional Navy** (Royal Navy + Gold), **Charcoal Teal** (Wealth Teal UI chrome distinct from Emerald profits), **OLED Midnight**, **Night Amber**, and crisper **Soft Daylight**—all synced into Share PNGs and Telegram cards.

## One-Place GitHub Upload (16 Files)
1. Unzip `mtf-hub-v5.6.9-complete-github.zip`.
2. Upload the root web & bot files (`index.html`, `manifest.json`, `sw.js`, `sentinel.mjs`, `sentinel-ledger.json`, `pse-sync.mjs`, `pse-data.json`, `README.md`, and the 5 `.png` icons) to your GitHub repo root. *(Keep `cloudflare-worker.js` on your PC/phone to paste into Cloudflare Workers when you set up your free relay — do not store secrets inside GitHub!)*
3. Ensure `.github/workflows/sentinel.yml` and `.github/workflows/pse-sync.yml` match the files in `.github/workflows/`.
4. Open MTF Hub on your phone and tap **Settings → Clear Cache** once so **`v5.6.9`** activates.

---

# MTF Hub v5.6.8 — Grimes A+ Verification Hotfix, Live WS Volume/Rollover & Off-Peak Sentinel

## What's Fixed & Upgraded in v5.6.8
- **CRITICAL Fix (`sentinel.mjs`):** Fixed the literal newline syntax bug on line 887 (`fs.writeFileSync(LEDGER_FILE, ... + '\n')`) so the 24/7 Telegram Sentinel and Continuous Learning ledger run cleanly on Node 20.
- **Zero-Delay In-App Live Volume (`RVOL`) & Candle Rollover (`index.html`):** WebSocket trades (`@trade`, OKX `trades`, Bybit `publicTrade`, Coinbase `matches`) now accumulate live tick volume directly into active candles and roll over new bars at exact timeframe boundaries—so sudden breakout volume spikes trigger A+ within `2.5s` without waiting for the 30-second REST poll.
- **Scalp ADX Checklist Sync (`index.html`):** `validateGrimesSetup()` now respects Scalp's `ADX >= 16` threshold (matching `evaluateAssetConfluence()`), eliminating false red `ADX 16–17` chips on Scalp setups.
- **Clean Notification Priority (`index.html`):** Moved `dismissToastNow()` into `showAPlusDropBanner()` so active micro-toasts clear the instant a live A+ banner drops.
- **Off-Peak GitHub Actions Schedule (`sentinel.yml` & `pse-sync.yml`):** Shifted crons off peak `:00/:15/:30/:45` queue bursts (`3,18,33,48 * * * *` for Sentinel, `4,19,34,49 1-7 * * 1-5` for PSE sync) while keeping `workflow_dispatch` ready for instant external triggers (such as cron-job.org).

---

# MTF Hub v5.6.7 — 60–120fps Scroll Flow, Continuous Learning, Auto Time-Stop & 6 Color Palettes

## What's New in v5.6.7
- **60–120fps Butter-Smooth Scroll & Native App Flow:**
  - Removed the global blocking `{ passive: false }` `touchmove` listener and converted pull-to-refresh to a 100% passive, GPU-transformed pill (`translate3d`).
  - Added scroll-aware WebSocket paint pacing, CSS card containment (`contain: layout style paint; content-visibility: auto`), and GPU-tuned `16px` Liquid Glass blur.
  - Added **scroll-reactive bottom dock flow** (glides out when scrolling down, springs back immediately when scrolling up), **tap-active-tab-to-top**, and **per-tab scroll memory**.
- **Continuous Learning & Grimes Win/Loss Review Engine:**
  - Added shared **`sentinel-ledger.json`**: `sentinel.mjs` now logs every A+ alert, automatically audits past open trades (`TP2_WIN`, `TP1_BE`, `SL_LOSS`, `TIME_STOP`, peak `MFE`/`MAE`), and surfaces rolling template/regime expectancy right onto the next **1200×675 Telegram Liquid Glass card** and caption.
  - Added a collapsible **✦ Grimes Continuous Review (Edge Highlight + Quick Lesson)** capsule at the top of **Insights** and **Report**, plus pre-trade advisory & `0.5%` cold/shock risk suggestions on the **Confirm Trade** sheet.
- **Auto Time-Stop & Realistic Intraday Exits:**
  - Added **Lens-Matched Grimes Auto Time-Stops** on Demo trades (`5m`: 30m / 6 bars · `15m`: 90m / 6 bars · `1h`: 8h / 8 bars) with live cockpit countdowns, intrabar wick hit detection, tighter `15m` structural stops (`<= 2.25× ATR`), **Auto-Trail after TP1**, a 1-tap **Split TP1 + Auto-Trail vs. Full Exit 100%** toggle on the Confirm sheet, and directional momentum waves in offline Demo Mode.
- **Cleaner Smartphone-Sized Notifications:**
  - Trimmed `.toast-box` into a sleek micro-pill (tap anywhere to dismiss), slimmed `.aplus-drop-banner` into a compact Dynamic-Island capsule, and added single-slot priority so popups never stack.
- **6 Eye-Comfort Color Palettes (Visual Swatch Picker in Settings):**
  - Choose from **Nordic Slate**, **OLED Midnight**, **Night Amber** (low blue-light), **Obsidian Mint**, **Nocturne Navy**, and **Soft Daylight**—all automatically synced to your Share PNG cards.

## One-Place GitHub Upload (15 Files)
1. Unzip `mtf-hub-v5.6.7-complete-github.zip`.
2. Upload all **13 root files** (`index.html`, `manifest.json`, `sw.js`, `sentinel.mjs`, `sentinel-ledger.json`, `pse-sync.mjs`, `pse-data.json`, `README.md`, and the 5 `.png` icons) to your repo root.
3. Update `.github/workflows/sentinel.yml` in the GitHub web editor (so Continuous Learning commits `sentinel-ledger.json` automatically; ensure **Settings → Actions → General → Workflow permissions** is set to **Read and write permissions**).
4. Open MTF Hub on your phone and tap **Settings → Clear Cache** once to activate **`v5.6.7`**.

---

# MTF Hub v5.6.6 — Uniform 1200×675 Liquid Glass Telegram Alert Cards

## What's New in v5.6.6
- **Uniform Liquid Glass Telegram Image Cards:** `sentinel.mjs` now renders a crisp **`1200×675` Liquid Glass PNG card** matching your in-app Share PNG—complete with live 36-bar candlesticks, Grimes Keltner Channel (`20 EMA ± 2.25× ATR`), plotted `ENTRY` / `SL` / `TP1` / `TP2` lines, 3-Lens alignment bars, and 4 frosted bottom stat capsules (`TEMPLATE`, `ADX`, `CLV`, `LENS`).
- **Hybrid Caption + Confirm Button + Guaranteed Fallback:** Sends via Telegram `sendPhoto` with a compact tap-to-copy HTML caption (`<code>` levels) and your `⚡ Validate & Confirm Trade` button—and automatically falls back to formatted text if rendering ever fails so no alert is ever dropped.
- **1-Click Live Test Card in GitHub Actions:** `.github/workflows/sentinel.yml` installs `@resvg/resvg-js` automatically and adds a **`Send a live BTC Liquid Glass test card to Telegram right now`** checkbox when you click **Actions → MTF Hub 24/7 A+ Sentinel → Run workflow**.

---

# MTF Hub v5.6.5 — True Millisecond Live Broadcast & 1:1 Frame-Synced Slide Drawer

## What's Upgraded in v5.6.5
- **Raw Millisecond Exchange Streams (`@trade` + `@bookTicker`):** Upgraded Binance (`wss://data-stream.binance.vision/stream`) from aggregated `@aggTrade` to raw individual **`@trade`** + real-time **`@bookTicker`** best bid/ask midpoints + **`@miniTicker`**, and added Coinbase **`matches`** alongside `ticker`, OKX `trades`, and Bybit `publicTrade`.
- **Zero-Throttle Native 60–120Hz Frame Painting:** Removed the artificial 65ms repaint cap in `flushSmoothPaint()` so every tick paints on the very next display frame (`~8ms` at 120Hz / `~16ms` at 60Hz) with snappy 140ms green/red flashes across Scanner cards, open Chart badges, and the Left Swipe Widget Drawer.
- **Live Millisecond Telemetry Readout:** Shows real-time exchange event latency (ms) in the top-left status pill (`BINANCE · 18ms WS`) and ticks/sec (`18ms · 24/s`) inside the Left Swipe Widget Drawer header.
- **1:1 Millisecond Finger-Tracking Left Slide Drawer:** Added GPU-accelerated `translate3d` `touchmove` tracking so swiping right from the left tracks your finger 1:1 at 60–120Hz with an instant 160ms settle.

---

# MTF Hub v5.6.4 — PH-Safe Live Binance WebSocket Broadcast Fix

## What's Fixed in v5.6.4
- **Binance Live Broadcast Fixed for Philippine ISPs:** Switched Binance REST + WebSocket to Binance's official public market-data mirrors (`https://data-api.binance.vision` and `wss://data-stream.binance.vision/stream`), with an automatic **4-second handshake watchdog** failing over smoothly through `stream.binance.com:443` -> `:9443` -> `OKX` -> `Bybit` -> `Coinbase` -> `Kraken` so switching to Binance never hangs or goes silent.
- **Keepalive Heartbeats & Silent-Stream Guard:** Added 12-second keepalive pings for OKX and Bybit (fixing 30-second silent disconnects), batched Bybit subscriptions in groups of 10 (Bybit's protocol cap), and added automatic stream rotation if ticks stall for >15 seconds.
- **Instant Parallel Broadcast on Exchange/Coin Switch:** WebSocket now starts immediately in parallel on app boot, Settings exchange switch, adding/removing coins, switching market tabs, opening a coin chart, and phone wake/resume—plus live tick updates on `1D` candles and green/red live flash on the chart header price badge.

---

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
