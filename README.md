# MTF Hub v6.3.6 — Verified Dedicated Auditor Hotfix Release

Full GitHub-ready release resolving all 5 Dedicated Auditor bugs (plus a timer cleanup fix) so the Pre-Confirm Auditor, Live Mini-Chart, PSE Stock Audits, and Visual AI Gate run smoothly on both mobile and desktop.

## 5 Auditor Bugs Fixed in v6.3.6
1. **Fixed `startPrice` Runtime Crash (`index.html`):** Fixed `ReferenceError: startPrice is not defined` inside `startPreConfirmAudit()`, which previously halted the Auditor before the countdown timer, progress bar, or mini-chart could start. Also clears any prior `gvalState.timer` before opening a new audit.
2. **PSE & Multi-Market Timeframe Fallback (`index.html`):** Added `resolveAuditTfSeries()` so both `drawGvalMiniChart()` and `computeIndependentBullBearAudit()` cleanly fall back across `15m -> 1h -> 4h -> 1d` (minimum 6 closed bars), enabling full Bull-vs-Bear scoring and live mini-charts on PSE stocks (`1h`/`1d` data).
3. **AI Vision 9s Timeout, Status Lifecycle & Fenced JSON Parser (`index.html` + `sentinel.mjs`):** Added `AbortController` 9-second timeout, explicit `aiVisionState` (`PENDING -> DONE / TIMEOUT / Local Tape`), Markdown code-fence stripping via `parseAuditorJsonSafe()`, and removed unused custom `temperature` for `gemini-3.5-flash-lite`.
4. **Clean Sheet & Canvas Rendering (`index.html`):** Closes `#detailSheet` before opening `#grimesConfirmSheet` (eliminating double-backdrop stacking and iOS scroll lock) and paints the mini-chart via `requestAnimationFrame` at exact layout width before taking the Visual AI PNG snapshot.
5. **Clear Override & Abort Diagnostics (`index.html`):** Prints exact candle/volume/spread abort reasons instead of generic errors, and refreshes the **Auditor's Separate Idea** card cleanly to `Switched & Verified` (with auto Limit/0.5% risk rules) after tapping **Switch to STRONG LONG/SHORT**.

## Compatibility
- 100% compatible with **`cloudflare-worker-v6.3.4.js`** (no Cloudflare Worker redeploy required).
- Preserves browser storage key `mtf_hub_state_v6` so existing Demo/Real positions and settings stay intact.
