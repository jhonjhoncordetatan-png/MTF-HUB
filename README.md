# MTF Hub v5.3 — Top-Down Multi-Timeframe Co-Pilot

## What's New in v5.3
- **5-Icon Smart-Device Pill Dock (`Scan · News · Report · Apps · Insights`):** Responsive floating Liquid Glass dock tuned for compact phones (`320px+`), standard smartphones, and desktop viewports.
- **Unified `Insights` Hub (Coins + US + PH):**
  - **Linked Glass Lens:** Switch between **Scalp** (`1H → 15M → 5M`), **Intraday** (`1D → 1H → 15M`), and **Swing** (`1D → 4H → 1H`), or tap `5m · 15m · 1h · 4h · 1D` directly on the rail to sync timeframes live across **Insights**, **Scan**, **Bento Widgets**, **Detail Chart**, and **Desk Mode**.
  - **Signal Bands:** `A+ Ready Now` (with 3-line Top-Down Story, `Entry / SL / TP1 / TP2`, 1-tap Trade, Chart & Share), `PRE-A+ Forming` (showing exact next checks), and collapsible `Blocked by S/R or Chop`.
  - **Insights Share Digest:** Header Share button generates a `1200×675` Liquid Glass Digest PNG via native Web Share or download.
- **Paper-to-Report Auto-Sync:** Every **Demo Practice** and **Real Portfolio** trade automatically syncs into **Report & History** (with instant auto-save on close for CSV export).
- **Smartphone & Desk Mode Layout Polish:** Single-line Desk Mode header (`Live WS`, `● Awake`, `Pop-Out ↗`, `Exit`) and mobile-safe spacing across all tabs.

## Deploy to GitHub Pages
1. Extract all files from `mtf-hub-v5.3.zip` into the root of your GitHub repository (`index.html`, `sw.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`).
2. Commit and push to your `main` branch.
3. Open **Settings → Pages** in GitHub and select `Deploy from a branch` (`main` / `/ (root)`).
4. Open your GitHub Pages URL on your phone and tap **Add to Home Screen** (iOS Safari) or **Install App** (Android Chrome).

## v5.3.2 Patch Notes
- **Universal 5-Tab Drag-Down Refresh:** Pull down from the top of **Scan**, **News**, **Report**, **Apps**, or **Insights** to trigger a smart tab-aware refresh without reloading the page or dropping live WebSockets.
