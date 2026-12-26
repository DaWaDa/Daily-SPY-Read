import { addDays, previousTradingDay, sessionDateEt } from '../utils/dates';
import { appendBars, latestArchiveDate, readTickerArchive } from './archive';
import { alpacaCredentialsFromEnv, fetchAlpacaFiveMinuteBars, type AlpacaCredentials } from './alpaca';
import { loadConfig, parseTickers } from './config';
import { rebuildDatabase } from './sqlite';

export interface PipelineOptions {
  root?: string;
  tickers?: string[];
  days?: number;
  feed?: string;
  credentials?: AlpacaCredentials;
  now?: Date;
  fetchImpl?: typeof fetch;
}

function windowStart(days: number, now: Date): string {
  const end = sessionDateEt(now.getTime());
  return `${addDays(end, -Math.max(1, days))}T00:00:00Z`;
}

export async function backfill(options: PipelineOptions = {}): Promise<{ tickers: string[]; added: number }> {
  const root = options.root ?? process.cwd();
  const config = loadConfig(root);
  const tickers = parseTickers(options.tickers?.join(','), config.tickers);
  const days = options.days ?? config.days;
  const now = options.now ?? new Date();
  const credentials = options.credentials ?? alpacaCredentialsFromEnv();
  const feed = options.feed ?? process.env.ALPACA_DATA_FEED ?? config.feed;
  let added = 0;
  for (const ticker of tickers) {
    const bars = await fetchAlpacaFiveMinuteBars({
      ticker,
      start: windowStart(days, now),
      end: now.toISOString(),
      feed,
      credentials,
      fetchImpl: options.fetchImpl,
    });
    const result = appendBars(root, ticker, bars);
    added += result.added;
    console.log(`${ticker}: fetched ${bars.length} regular-hours 5m bars, added ${result.added}.`);
  }
  const rebuilt = rebuildDatabase(root);
  console.log(`Rebuilt market.db from ${rebuilt.bars5m} archived 5m bars across ${rebuilt.tickers.join(', ') || 'no tickers'}.`);
  return { tickers, added };
}

export async function updateArchive(options: PipelineOptions = {}): Promise<{ tickers: string[]; added: number }> {
  const root = options.root ?? process.cwd();
  const config = loadConfig(root);
  const tickers = parseTickers(options.tickers?.join(','), config.tickers);
  const now = options.now ?? new Date();
  const credentials = options.credentials ?? alpacaCredentialsFromEnv();
  const feed = options.feed ?? process.env.ALPACA_DATA_FEED ?? config.feed;
  let added = 0;
  for (const ticker of tickers) {
    const latest = latestArchiveDate(root, ticker);
    if (!latest) {
      console.log(`${ticker}: archive is empty, running a ${options.days ?? config.days}-day backfill.`);
      const nested = await backfill({ ...options, tickers: [ticker] });
      added += nested.added;
      continue;
    }
    const startDate = latest;
    const bars = await fetchAlpacaFiveMinuteBars({
      ticker,
      start: `${startDate}T00:00:00Z`,
      end: now.toISOString(),
      feed,
      credentials,
      fetchImpl: options.fetchImpl,
    });
    const fresh = bars.filter((bar) => bar.date >= startDate);
    const result = appendBars(root, ticker, fresh);
    added += result.added;
    const stored = readTickerArchive(root, ticker);
    console.log(
      `${ticker}: latest stored ${latest}, fetched ${fresh.length} bars from ${startDate}, added ${result.added}, archive ${stored.length}.`
    );
  }
  const rebuilt = rebuildDatabase(root);
  console.log(`Rebuilt market.db from ${rebuilt.bars5m} archived 5m bars.`);
  return { tickers, added };
}

export function previousSessionStart(now = new Date()): string {
  return previousTradingDay(sessionDateEt(now.getTime()));
}
