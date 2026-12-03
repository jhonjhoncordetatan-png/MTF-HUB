# MTF Hub v4 — Mobile Multi-Timeframe Command Center (PWA)

Zero-dependency, single-file mobile PWA with an Apple iOS Liquid Glass UI, millisecond WebSockets, 24-hour baseline indicator confluence, dual-mode News tab, embedded TradingView charts, inline coin logos, and an Excel-style forward-test history ledger.

## What's New in v4
1. **24-Hour Baseline Confluence Engine (6 Pillars):** Pulls full 24-hour candle history (`96 x 15m`) on every sync to lock in **24h Anchored VWAP**, **24h Range Baseline (`Open / High / Low` %)**, and **ADX 14 Trend Strength**—blocking false `A+` grades in sideways chop (`ADX < 20`) or chasing >85% of the 24h range, plotting 24h VWAP on the chart, and flagging when a 24h High/Low wall sits in front of your TP.
2. **4-Icon Floating Bottom Dock (`Scan · News · Report · Apps`):** Dedicated thumb-zone **News** tab featuring a 1-tap toggle between **Glass Feed** (compact 2-line Liquid Glass cards with `All / Watchlist / BTC / ETH / SOL / Macro` filters and amber catalyst highlights) and **TV Wire** (free embedded TradingView Top Stories feed).
3. **Inline Vector Coin Logos:** Crisp built-in SVG logos for major coins (`BTC`, `ETH`, `SOL`, `XRP`, `DOGE`, `SUI`, `BNB`, `AVAX`, `LINK`, etc.) plus automatic color monograms for custom tickers—zero broken external images.
4. **Compact Excel-Style History Table + CSV Export:** Dense, sticky-header spreadsheet grid in the **Report** tab (`Pair | Side | Entry | SL | TP | MFE/MAE | Status`) with 1-tap **Export CSV** for Excel.
5. **1-Tap Strategy Presets:** Quick **Scalp / Intraday / Swing** preset buttons inside **Settings**.

## Deploy / Update on GitHub Pages
1. Extract `mtf-hub-pwa-v4.zip`.
2. In your GitHub repository (`Code` tab), click **Add file -> Upload files**.
3. Drag and drop all 4 extracted files (`index.html`, `sw.js`, `manifest.json`, `README.md`) into the root folder to overwrite the previous files and click **Commit changes**.
4. Wait 1–2 minutes for GitHub Pages to deploy, then reopen MTF Hub on your phone.
