# Daily SPY Read

Version `1.1.1`. See [CHANGELOG.md](CHANGELOG.md) for release notes.

Standalone daily trade report for SPY, with a persistent 1-year Alpaca 5-minute archive, 10-minute and daily aggregations, and a GitHub Pages web app.

The published site is [https://DaWaDa.github.io/Daily-SPY-Read/](https://DaWaDa.github.io/Daily-SPY-Read/).

## What the app shows

- Price chart with 4 key levels above and 4 below the reference price, plus 5-minute / 10-minute toggles
- Levels Map
- Daily directional assessment: direction, confidence, and rationale
- Scenarios & Triggers directly under Predictions, with the selected ticker's intraday bull / chop / bear paths
- Options panel with dealer GEX and DEX charts
- Market news and macro briefing
- Archived reports and prediction history
- Dedicated SPY and QQQ tabs, with room for more ticker tabs later
- Sticky top header with price, ticker switcher, and view tabs for Report, Patterns, Key Levels, News, and Archive
- Bookmarkable ticker and view URLs such as `?ticker=QQQ&tab=levels`
- iPhone Add to Home Screen / PWA metadata

Until the first live backfill lands, the app renders committed sample report JSON.

On iPhone, open the Pages URL in Safari and use **Share → Add to Home Screen**.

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
2. Leave `tickers` as `SPY,QQQ` and `days` as `365`.
3. The workflow writes `data/bars_5m/<TICKER>/YYYY-MM.csv`, rebuilds `market.db`, generates `public/reports/`, commits to `main`, and deploys Pages.

Locally:

```bash
export ALPACA_API_KEY=...
export ALPACA_API_SECRET=...
npm run backfill -- --tickers SPY,QQQ --days 365
npm run generate-report -- --tickers SPY,QQQ
```

`market.db` is gitignored and rebuilt from `data/bars_5m/` in seconds.

## Daily updates

**Daily report** runs on weekday post-close cron and `workflow_dispatch`. Starting 30 minutes after the NYSE close, it forecasts the next trading session, appends new market data, rebuilds SQLite, commits the archive and report, and deploys GitHub Pages. Repeated and backup runs keep the existing report when it is already current. A manual run can select force to regenerate it.

```bash
npm run update -- --tickers SPY,QQQ
npm run generate-report -- --tickers SPY,QQQ
```

Previously stored bars are never overwritten.

## Add more tickers

SPY and QQQ are the default tabs and the default workflow ticker list.

1. Add the symbol to `config/tickers.json`, or pass `--tickers SPY,QQQ,IWM`.
2. Run the backfill workflow with the expanded ticker list.
3. Generate reports for the same list.

The web app turns each published ticker into a top-level tab. Open `?ticker=QQQ` to land on the QQQ tab directly.

## Data layout

- `data/bars_5m/<TICKER>/YYYY-MM.csv` — permanent 5-minute archive
- `market.db` — local SQLite rebuild with `bars_5m`, `bars_10m`, `daily_sessions`, `daily_levels`, `confluences`, `published_reports`
- `public/reports/latest.json` — default Pages snapshot
- `public/reports/<TICKER>/latest.json` and dated archive files

## Analysis

Reports are computed from the 1-year 5-minute and 10-minute database: EMA 8/21 alignment, VWAP, ATR, opening range, prior-day and multi-day swing/volume levels, and historical hold/follow-through stats. Options GEX/DEX come from the Cboe delayed chain, with Yahoo as fallback.
