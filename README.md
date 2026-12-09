# MTF Hub v6.3.4 — Minimal 1-Tap Scan Redesign + Fast Human-Desk Parity

Full GitHub-ready release redesigned for instant readability, buttery mobile scrolling, and 1-tap progressive disclosure into the Coin Show & Pre-Confirm Auditor.

## What's New in v6.3.4
1. **Minimal "1-Click to Coin Show" Scan Cards (`index.html`):** Replaced cramped 6-pill bottom rows and clipped subtitles with crisp 15.5px typography, a single high-contrast status badge (`A+ LONG`, `STALK L`, `WAIT`), legible `10px` MTF bars, **maximum 1 live cue pill** (`Demand Absorb`, `⚡ Flip`, `Δ 62% Buy`, or `4/4 Struct`), and a clean `›` tap chevron. Deep metrics (ADX, R², Basis, Funding, Full Chart) open cleanly with 1 tap.
2. **Smooth 60–120Hz Mobile Rendering (`index.html`):** Added CSS `content-visibility: auto` + `contain-intrinsic-size` on scan cards and streamlined tap transitions.
3. **Decluttered Top Header, Desk Bar & Filter Strip (`index.html`):** Simplified the Desk Agent panel into a readable 2-line high-contrast callout + clickable `24/7` cloud status pill, enlarged thumb-friendly filter pills (`Ready A+`, `Stalk`, `All`, `Crypto`, `US`, `PSE`), hid the cramped FX badge on narrow phones, and added a zero-dead-end empty state with 1-tap Top Contender chips.
4. **Background-Warmed Pre-Confirm Auditor + `15s` / `30s` Speed Toggle (`index.html`):** Opening a coin chart silently starts collecting live tape ticks (`preAuditWarmMap`) and credits that inspection time when you tap Confirm (always preserving at least a 5-second final lock).
5. **Unified Frontend ↔ 24/7 Sentinel Parity (`index.html` + `sentinel.mjs` + `cloudflare-worker-v6.3.4.js`):** Matched Bull-vs-Bear dominance (`+10 / >= 38`), HTF-only S/R runway (`4H`/`1D`), and `0.85x` pullback RVOL across both engines, and sped up default Cloudflare Edge Sentinel dispatch to **10 minutes** (configurable to `5` minutes via `SENTINEL_DISPATCH_MIN`).
