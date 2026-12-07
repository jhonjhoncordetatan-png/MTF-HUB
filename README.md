# MTF Hub v6.2.0

Balanced Dual-Direction Adam Grimes Expectancy Codex, Continuous Whole-Graph Daily (`1D`) Tracing, Buy/Sell Pressure Leg Asymmetry, Short-TP Banking (`70/30` + `+0.65R` Fast-BE Shield), and Autonomous 24/7 4-Agent Architecture.

---

## What's New in v6.2.0 (All 6 Root Causes Fixed)

1. **Dual-Direction Competition (`LONG` vs `SHORT`) & Fast Structure Bias Flip:** Evaluates both `LONG` and `SHORT` independently on every asset—removing the lagging `4H` 9/21 EMA lock and the hidden `NEUTRAL -> LONG` fallback so Grimes switches cleanly on confirmed `1H + Trigger BOS` and `20 EMA` slope.
2. **Continuous Whole-Graph Daily (`1D`) Tracing:** Continuously reads up to 96 Daily bars (~3 months) across all 4 agents (`Scalp`, `Intraday`, `Mid-Day`, `Swing`) and `sentinel.mjs` to map Daily `20 EMA`, 90-day range position, and multi-week macro S/R walls—plus a compact **`48 | 120 | 90D`** zoom toggle inside the Detail Sheet chart bar (zero changes to the top toolbar).
3. **Math Bug Fixes + Buy/Sell Pressure Leg Asymmetry:** Fixed chronological A->B->C retracement validation (prevents crashes scoring as bullish pullbacks), fixed sign-inversion in `The Anti` MACD threshold when `slow < 0`, and added rolling 6-bar Buy/Sell Pressure + Impulse-vs-Pullback asymmetry guarding.
4. **Full-History Walk-Forward Expectancy Gate:** Simulates both `LONG` and `SHORT` across all loaded trigger & Daily bars, blends real closed trade history, and automatically locks `A+` whenever verified expectancy is cold (`<= +0.04R`).
5. **Balanced Short-TP (`0.85R–1.0R`) & `+0.65R` Fast Breakeven Shield:** Decouples `TP1` from wide anti-sweep stops so winners bank realistically (`Short TP 70/30` default, `Short TP 100%`, or `Classic 50/50`) and moves SL to Breakeven automatically at `+0.65R`.
