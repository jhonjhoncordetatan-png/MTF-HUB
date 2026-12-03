# MTF Hub v5.6.1 — Grimes Playbook, Full Execution & 24/7 Sentinel

## What's Included in This Merged GitHub Package
- **Redesigned App Icons (Borderless `#0B0E14` Match):**
  - Replaced all old bordered icons (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) and added `icon-maskable-192.png` using the clean full-bleed redesigned waveform centered inside the 80% Android/iOS maskable safe zone.
  - Background matched exactly to `#0B0E14` so icons blend seamlessly into the launch splash, Android adaptive masks, and iOS home screen.
  - Bumped Service Worker cache to `mtf-hub-v5.6.1-r2` so phones automatically swap out the old cached icons.
- **Restored `.github/workflows/sentinel.yml`:**
  - Included the GitHub Actions workflow (15-minute cron + manual trigger + `.sentinel-state.json` cooldown cache) so the 24/7 Telegram Sentinel runs out of the box.
- **v5.6.1 Share & PNG Preview Fix:**
  - Tapping any Share or PNG button opens the **Liquid Glass PNG Preview & Confirmation Sheet** first—nothing downloads until you explicitly tap **Download PNG**.
- **24/7 GitHub Actions Cloud Sentinel (`sentinel.mjs`):**
  - Scans your watchlist every 15 minutes using the Adam Grimes `4H -> 1H -> 15m` playbook (`20 EMA +/- 2.25x ATR` Keltner, Modified MACD `3, 10, 16`, ADX/Free-Bar/Divergence vetoes, and `AB=CD` targets).

## GitHub Pages & 24/7 Telegram Setup
1. Extract all **11 files** from `mtf-hub-v5.6.1-redesign-github.zip` directly into the root folder of your GitHub repository (keep `.github/workflows/sentinel.yml` in place—uploading overwrites the old files cleanly with no duplicates).
2. Commit and push to `main`.
3. In GitHub, go to **Settings -> Secrets and variables -> Actions -> New repository secret** and add:
   - `TELEGRAM_BOT_TOKEN` (from `@BotFather`)
   - `TELEGRAM_CHAT_ID` (numeric ID from `@userinfobot`)
   - `MTF_HUB_URL` (your live GitHub Pages URL, e.g. `https://username.github.io/repo`)
4. Open **Actions -> MTF Hub 24/7 A+ Sentinel -> Run workflow** to verify.
5. Open MTF Hub on your phone and refresh (or tap **Settings -> Clear Cache**) to activate `mtf-hub-v5.6.1-r2` and the redesigned icons.
