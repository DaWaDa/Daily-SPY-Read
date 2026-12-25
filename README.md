# Daily SPY Read

Standalone daily trade report for SPY, with a persistent 1-year Alpaca 5-minute archive, 10-minute and daily aggregations, and a GitHub Pages web app.

The published site is [https://DaWaDa.github.io/Daily-SPY-Read/](https://DaWaDa.github.io/Daily-SPY-Read/).

## What the app shows

- Price chart with 4 key levels above and 4 below the reference price, plus 5-minute / 10-minute toggles
- Levels Map
- Daily directional assessment: direction, confidence, and rationale
- Intraday bull / chop / bear scenarios
- Options panel with dealer GEX and DEX charts
- Market news and macro briefing
- Archived reports and prediction history
- Ticker selector, defaulting to SPY and ready for QQQ

Until the first live backfill lands, the app renders committed sample report JSON.

## Setup

```bash
npm ci
npm test
npm run build
npm run dev
```

Node 22 is required.

## Alpaca secrets

Add these GitHub Actions repository secrets:

- `ALPACA_API_KEY`
- `ALPACA_API_SECRET`

The data jobs call Alpaca Market Data API v2 with `timeframe=5Min` and `adjustment=split`, then keep regular-hours bars in America/New_York.

Optional: set `ALPACA_DATA_FEED` to `sip` if the account has consolidated tape access. The default feed is `iex`.

## First 1-year backfill

1. Open **Actions → Backfill 5-minute archive → Run workflow**.
2. Leave `tickers` as `SPY` and `days` as `365`.
3. The workflow writes `data/bars_5m/SPY/YYYY-MM.csv`, rebuilds `market.db`, generates `public/reports/`, commits to `main`, and deploys Pages.

Locally:

```bash
export ALPACA_API_KEY=...
export ALPACA_API_SECRET=...
npm run backfill -- --tickers SPY --days 365
npm run generate-report -- --tickers SPY
```

`market.db` is gitignored and rebuilt from `data/bars_5m/` in seconds.

## Daily updates

**Daily report** runs on weekday post-close cron and `workflow_dispatch`. It appends sessions newer than the latest stored date, rebuilds SQLite, regenerates the report, and commits the archive.

```bash
npm run update -- --tickers SPY
npm run generate-report -- --tickers SPY
```

Previously stored bars are never overwritten.

## Add tickers such as QQQ

1. Add the symbol to `config/tickers.json`, or pass `--tickers SPY,QQQ`.
2. Run the backfill workflow with `tickers=SPY,QQQ`.
3. Generate reports for the same list.

The web ticker selector already includes QQQ. After QQQ has a published `public/reports/QQQ/latest.json`, the selector loads that snapshot.

## Data layout

- `data/bars_5m/<TICKER>/YYYY-MM.csv` — permanent 5-minute archive
- `market.db` — local SQLite rebuild with `bars_5m`, `bars_10m`, `daily_sessions`, `daily_levels`, `confluences`, `published_reports`
- `public/reports/latest.json` — default Pages snapshot
- `public/reports/<TICKER>/latest.json` and dated archive files

## Analysis

Reports are computed from the 1-year 5-minute and 10-minute database: EMA 8/21 alignment, VWAP, ATR, opening range, prior-day and multi-day swing/volume levels, and historical hold/follow-through stats. Options GEX/DEX come from the Cboe delayed chain, with Yahoo as fallback.
