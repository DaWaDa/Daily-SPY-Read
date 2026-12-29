# Changelog

All notable changes to Daily SPY Read are documented in this file.

## [1.1.1] - 2026-12-28

### Automation

- Pass the daily publish result to the Pages deployment job so new reports reach the live site.
- Generate the forecast for the next trading session 30 minutes after the NYSE close, matching the post-close schedule.
- Add backup scheduled runs and skip duplicate publication when reports are already current.
- Preserve earlier reports in the archive index.

## [1.1.0] - 2026-12-25

### Web app

- Places Scenarios & Triggers in the main Report view, directly under the Predictions / directional call.
- Moves Report, Patterns, Key Levels, News, and Archive into a top navigation bar on mobile and desktop, and removes the bottom tab bar.
- Pins a compact sticky header with the SPY/QQQ switcher, current price and change, and the top view tabs so they stay visible while scrolling, including iPhone safe-area padding.
- Bookmarkable view URLs such as `?ticker=QQQ&tab=levels`, with hash aliases still accepted. Older `tab=scenarios` links open the Report view.
- Keyboard-accessible view tabs sized for a 390px iPhone layout.

## [1.0.0] - 2026-12-25

Initial release of Daily SPY Read.

### Data archive

- Persistent Alpaca Market Data API v2 archive of regular-hours 5-minute bars, stored as git-friendly monthly files under `data/bars_5m/<TICKER>/YYYY-MM.csv`.
- Deterministic 10-minute and daily OHLCV aggregation from the 5-minute archive.
- Local SQLite database (`market.db`) rebuilt from `data/`, with `bars_5m`, `bars_10m`, `daily_sessions`, `daily_levels`, `confluences`, and `published_reports`.
- Default tickers are `SPY` and `QQQ`. Additional symbols can be added through config or `--tickers`.

### Analysis and report

- Database-backed technical analysis from the 1-year 5-minute and 10-minute archive, including EMA 8/21 alignment, VWAP, ATR, opening range, swing/volume levels, and historical level reaction stats.
- Confluence-scored key levels with 4 levels above and 4 below the reference price.
- Levels Map, daily directional call with confidence and rationale, and intraday bull/chop/bear scenarios.
- Options panel with dealer gamma and delta exposure (GEX/DEX), using Cboe with Yahoo fallback.
- Market news and macro briefing, plus archived reports and prediction history.

### Web app

- Standalone React + Vite GitHub Pages app at `/Daily-SPY-Read/`.
- Dedicated SPY and QQQ top-level tabs, synced with `?ticker=` so each tab can be bookmarked.
- iPhone and mobile PWA support, including Add to Home Screen metadata, app icons, safe-area padding, and a 390px layout.
- Sample report JSON so the app renders before the first live Alpaca backfill.

### Automation

- `.github/workflows/backfill.yml` for the initial 1-year scan.
- `.github/workflows/daily-report.yml` for weekday post-close archive updates and report generation.
- `.github/workflows/deploy-web.yml` for GitHub Pages builds and deploys.
