# MTF Hub v6.3.2 — Dedicated 30-Second Pre-Confirm Auditor Agent

Full GitHub-ready bundle featuring the independent **30-Second Pre-Confirm Auditor Agent** plus the complete 6-Book Grimes, Order-Flow (`k[9]` Taker Delta / CVD / Absorption), and Futures Basis engine.

## What's New in v6.3.2
1. **Dedicated 30-Second Pre-Confirm Auditor Agent (`index.html`):** Locks the Confirm button for 30 seconds while rendering a live 26-candle formation mini-chart, tracking live WebSocket price hold & real Taker Delta, and running an independent un-latched Bull vs. Bear structure audit.
2. **Three Strict Auditor Verdicts:**
   - **PASS (`STRONG LONG` / `STRONG SHORT`):** Confirms formation & 30s tape hold, unlocking Confirm.
   - **OVERRIDE & SWITCH:** Detects when the scanned direction is trapped and the opposite side independently passes its own structure, SL, and S/R runway checks—offering a 1-tap switch with recalculated levels.
   - **ABORT (`STAND DOWN`):** Locks Confirm when price snaps back or structure fails without a clean opposite entry.
3. **Closed-Candle Formation Integrity:** Removed stale 3-minute `A+` latch carryover and unclosed-bar `liveStopTrigger` promotions so `A+` badges match what your eyes see on the chart.
4. **Hybrid Visual AI Gate (Gemini 3.5 Flash-Lite / Gemini 4 Hydrogen):** Migrated off deprecated `gemini-2.5-flash` to `gemini-3.5-flash-lite` (configurable via `AI_GATE_MODEL` / `AI_DEFAULT_MODEL`) and wired multimodal chart PNG inspection in both `index.html` and `sentinel.mjs`.

## Repository Structure
- `index.html`, `sw.js`, `manifest.json`, `package.json` — PWA Frontend & Config
- `sentinel.mjs`, `pse-sync.mjs` — 24/7 Sentinel & PSE Sync Node 24 Scripts
- `.github/workflows/sentinel.yml`, `.github/workflows/pse-sync.yml` — GitHub Actions
- `agents-status.json`, `sentinel-ledger.json`, `pse-data.json` — Live Sync JSONs
- `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png` — PWA Icons
- **Separate (Do NOT push to GitHub):** `cloudflare-worker-v6.3.2.js` — Deploy directly in Cloudflare Workers Dashboard.
