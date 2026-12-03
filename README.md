# MTF Hub v5 — All-in-One Crypto, US & PH (PSE) Trading PWA

Mobile-first iOS Liquid Glass trading terminal with millisecond Crypto WebSockets, unified US & Philippine (PSE) Stocks, Pro Multi-Timeframe S/R Zones, Dual Demo/Real Portfolio with tappable Live Position Cockpit, Share Moment PNGs, Outside A+ Notifications, and true standalone Android WebAPK installation (zero Chrome badge).

## What's New in v5
1. **True Standalone App Icons (Zero Chrome Badge):** Includes hosted `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, and `apple-touch-icon.png` plus an in-app **Install App** button (`beforeinstallprompt`).
2. **Unified Compact Scanner (`All · Crypto · US · PH`):** Resized cards fit 6–8 assets on a phone screen with live **USD ↔ PHP** auto-conversion, PH PSE hours awareness, and `PSE:` TradingView chart embeds.
3. **Universal 4-Layer Auto-Matching Logos:** Auto-matches Crypto (`SHIB`, `PEPE`, etc.), US Stocks, and ~35 PSE blue chips (`SM`, `BDO`, `BPI`, `JFC`, `ALI`, `ICT`, etc.) with zero symbol collisions and crisp fallback badges.
4. **Pro Multi-Timeframe S/R Zone Engine:** Clusters 5-bar swing fractals across `15m`/`1h`/`4h`, plots shaded Demand/Supply bands + **24h Volume Profile POC**, tags `SWEEP` & `S/R FLIP`, and blocks false `A+` grades when Resistance/Support sits right in front of entry.
5. **Dual Account (`Demo Practice $10k` vs. `Real Portfolio`) + Tappable Position Cockpit:** Tap any trade row for live PnL (`$` / `₱`), animated `SL → Entry → TP` progress bar, live mini chart with your exact levels, **SL → BE**, **Share Moment PNG** (`navigator.share`), per-coin history, and Real Placement Confirm Ticket.
6. **Zero-Scroll Smartphone Excel Tables:** Fits 9–10 trades cleanly on mobile with `Today / All / Open / Closed` filters and 1-tap per-row delete (`×`) + CSV export.
7. **Outside A+ Notifications + Storage/Cache Clear:** OS alerts with tap-to-chart (`?sym=`), 15-min cooldown, optional `ntfy.sh` topic, and a dedicated **Storage, Cache & Reset** section in Settings.

## Deploy on GitHub Pages (Important for Zero Chrome Badge!)
1. Extract **`mtf-hub-v5.zip`**.
2. Upload **all 8 files** (`index.html`, `sw.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `README.md`) to your GitHub repo root and commit.
3. Wait 1–2 minutes for GitHub Pages to publish.
4. On Android, **delete the old Chrome-badged shortcut first**, open MTF Hub in Chrome, wait ~3 seconds, and tap **Install** (either in Controls or Chrome's menu → **Install app**).
