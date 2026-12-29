import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  buildDailyAssessment,
  computePatternFrequencies,
  detectPatterns,
  scoreAssessments,
} from '../analysis/technicalAnalysis';
import { buildDatabaseLevels } from '../analysis/confluences';
import { buildIndicatorSnapshot } from '../analysis/indicators';
import { countDirectionalLevels } from '../analysis/levels';
import { buildOptionsPositioning, optionsBiasAdjustment } from '../analysis/greeks';
import type { ArchiveIndexEntry, Candle, DailyAssessment, IntradayBar, SpyArchive } from '../types/trading';
import { isRegularSessionClosed, predictionSessionDate } from '../utils/dates';
import { fetchMarketBriefing } from '../news/marketBriefing';
import { fetchOptionChain } from '../options/chain';
import { fetchVixClose } from '../data/quotes';
import {
  loadBars,
  loadDailyCandles,
  loadPublishedIndex,
  openDatabase,
  replaceConfluences,
  replaceDailyLevels,
  savePublishedReport,
  DB_PATH,
} from '../data/sqlite';

const REPORT_VERSION = 3;

function uniqueDates(bars: IntradayBar[]): string[] {
  const dates: string[] = [];
  for (const bar of bars) {
    if (dates[dates.length - 1] !== bar.date) dates.push(bar.date);
  }
  return dates;
}

function keepRecentSessions(bars: IntradayBar[], sessions: number): IntradayBar[] {
  const keep = new Set(uniqueDates(bars).slice(-sessions));
  return bars.filter((bar) => keep.has(bar.date));
}

function historicalForecasts(daily: Candle[], patterns: ReturnType<typeof detectPatterns>, levels: SpyArchive['chartLevels'], target: string, ticker: string): DailyAssessment[] {
  const sessions = daily.filter((candle) => candle.date < target).slice(-8);
  const history: DailyAssessment[] = [];
  for (const session of sessions) {
    const basis = daily.filter((candle) => candle.date < session.date);
    if (basis.length < 20) continue;
    history.push(
      buildDailyAssessment(
        basis,
        levels,
        patterns.filter((pattern) => pattern.endDate < session.date),
        true,
        session.date,
        undefined,
        ticker
      )
    );
  }
  return history;
}

export function readArchiveIndex(root: string): ArchiveIndexEntry[] {
  const indexPath = join(root, 'public', 'reports', 'index.json');
  if (!existsSync(indexPath)) return [];
  try {
    const parsed = JSON.parse(readFileSync(indexPath, 'utf8')) as { reports?: ArchiveIndexEntry[] };
    return Array.isArray(parsed.reports) ? parsed.reports : [];
  } catch {
    return [];
  }
}

export function writeArchiveIndex(root: string, entries: ArchiveIndexEntry[]): void {
  const path = join(root, 'public', 'reports', 'index.json');
  mkdirSync(dirname(path), { recursive: true });
  const unique = new Map<string, ArchiveIndexEntry>();
  for (const entry of entries) unique.set(`${entry.ticker}:${entry.forecastDate}:${entry.generatedAt}`, entry);
  const reports = Array.from(unique.values()).sort((a, b) => b.forecastDate.localeCompare(a.forecastDate) || b.generatedAt.localeCompare(a.generatedAt));
  writeFileSync(path, JSON.stringify({ reports }, null, 2));
}

export async function buildTickerReport(input: {
  ticker: string;
  tickers: string[];
  bars5m: IntradayBar[];
  bars10m: IntradayBar[];
  daily: Candle[];
  now: Date;
  dataSource: SpyArchive['dataSource'];
  optionChain?: SpyArchive['optionChain'];
  marketBriefing?: SpyArchive['marketBriefing'];
  vixClose?: number | null;
  archiveIndex?: ArchiveIndexEntry[];
}): Promise<SpyArchive> {
  const target = predictionSessionDate(input.now);
  const daily = [...input.daily].sort((a, b) => a.date.localeCompare(b.date));
  const bars5m = [...input.bars5m].sort((a, b) => a.time - b.time);
  const bars10m = [...input.bars10m].sort((a, b) => a.time - b.time);
  const lastPrice = bars5m[bars5m.length - 1]?.close ?? daily[daily.length - 1]?.close ?? 0;
  const indicators = buildIndicatorSnapshot({ bars5m, bars10m, daily });
  const built = buildDatabaseLevels({
    bars5m,
    bars10m,
    daily,
    lastPrice,
    indicators,
    sessionDate: target,
  });
  const counts = countDirectionalLevels(built.levels, lastPrice);
  if (counts.above !== 4 || counts.below !== 4) {
    throw new Error(`${input.ticker}: expected 4 levels above and 4 below, got ${counts.above} and ${counts.below}.`);
  }

  const patternCandles = daily.filter((candle) => candle.date < target || isRegularSessionClosed(candle.date, input.now));
  const patterns = detectPatterns(patternCandles);
  const basis = daily.filter((candle) => candle.date < target);
  const basisCandles = basis.length > 0 ? basis : daily.slice(0, Math.min(60, daily.length));
  const positioning = input.optionChain
    ? buildOptionsPositioning({
        contracts: input.optionChain.contracts,
        spot: lastPrice,
        now: input.now,
        rate: input.optionChain.rate,
        dividendYield: input.optionChain.dividendYield,
        todayEt: daily[daily.length - 1]?.date ?? target,
      })
    : null;
  const regimeBook = positioning?.aggregate ?? positioning?.nearest ?? null;
  const extraReasons: string[] = [];
  if (indicators.aligned) {
    extraReasons.push(
      `5-minute and 10-minute EMA 8/21 are aligned ${indicators.trend5m === 'up' ? 'higher' : 'lower'}.`
    );
  } else {
    extraReasons.push(`5-minute trend is ${indicators.trend5m}; 10-minute trend is ${indicators.trend10m}.`);
  }
  if (indicators.vwap !== null) {
    extraReasons.push(`Last session VWAP is $${indicators.vwap.toFixed(2)}.`);
  }

  const current = buildDailyAssessment(
    basisCandles,
    built.levels,
    patterns.filter((pattern) => pattern.endDate < target),
    false,
    target,
    positioning ? { adjustment: optionsBiasAdjustment(lastPrice, regimeBook), narrative: positioning.narrative } : undefined,
    input.ticker
  );
  current.reasons = [...current.reasons, ...extraReasons].slice(0, 8);

  const history = historicalForecasts(daily, patterns, built.levels, target, input.ticker).reverse();
  const chartBars = keepRecentSessions(bars5m, 5);
  const hourly = keepRecentSessions(bars10m, 10);

  return {
    version: REPORT_VERSION,
    symbol: input.ticker,
    tickers: input.tickers,
    dataSource: input.dataSource,
    initializedAt: input.now.toISOString(),
    generatedAt: input.now.toISOString(),
    referencePrice: lastPrice,
    baselineStartDate: daily[0]?.date ?? target,
    baselineEndDate: daily[daily.length - 1]?.date ?? target,
    lastUpdatedDate: daily[daily.length - 1]?.date ?? target,
    totalIncrementalUpdates: Math.max(0, daily.length - 1),
    candles: daily,
    hourly,
    intraday5m: chartBars,
    chartLevels: built.levels,
    keyLevels: built.levels,
    optionChain: input.optionChain ?? null,
    options: positioning,
    marketBriefing: input.marketBriefing ?? null,
    vixClose: input.vixClose ?? null,
    patterns,
    patternFrequencies: computePatternFrequencies(patterns),
    dailyAssessments: scoreAssessments([current, ...history], daily, input.now),
    indicators,
    historicalStats: built.stats,
    archiveIndex: input.archiveIndex ?? [],
  };
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value));
}

export async function generateReports(options: {
  root?: string;
  tickers?: string[];
  now?: Date;
  skipNetwork?: boolean;
} = {}): Promise<SpyArchive[]> {
  const root = options.root ?? process.cwd();
  const dbPath = join(root, DB_PATH);
  if (!existsSync(dbPath)) {
    throw new Error('market.db is missing. Run backfill or rebuild-db first.');
  }
  const db = openDatabase(dbPath);
  const now = options.now ?? new Date();
  const available = (options.tickers && options.tickers.length > 0
    ? options.tickers
    : (db.prepare('SELECT DISTINCT ticker FROM bars_5m ORDER BY ticker').all() as Array<{ ticker: string }>).map((row) => row.ticker));
  if (available.length === 0) {
    db.close();
    throw new Error('No tickers are stored in market.db.');
  }

  const briefing = options.skipNetwork ? null : await fetchMarketBriefing(now).catch(() => null);
  const vixClose = options.skipNetwork ? null : await fetchVixClose();
  const reports: SpyArchive[] = [];
  const index = readArchiveIndex(root);

  for (const ticker of available) {
    const bars5m = loadBars(db, 'bars_5m', ticker);
    const bars10m = loadBars(db, 'bars_10m', ticker);
    const daily = loadDailyCandles(db, ticker);
    if (daily.length < 20 || bars5m.length < 50) {
      throw new Error(`${ticker}: need at least 20 daily sessions and 50 five-minute bars, got ${daily.length} and ${bars5m.length}.`);
    }
    const optionChain = options.skipNetwork ? null : await fetchOptionChain(ticker, now);
    const report = await buildTickerReport({
      ticker,
      tickers: available,
      bars5m,
      bars10m,
      daily,
      now,
      dataSource: 'alpaca',
      optionChain,
      marketBriefing: briefing,
      vixClose,
      archiveIndex: index,
    });
    const forecastDate = report.dailyAssessments[0]?.forecastDate ?? predictionSessionDate(now);
    const tickerLatest = join(root, 'public', 'reports', ticker, 'latest.json');
    const dated = join(root, 'public', 'reports', ticker, `${forecastDate}.json`);
    writeJson(tickerLatest, report);
    writeJson(dated, report);
    if (ticker === 'SPY' || available[0] === ticker) {
      writeJson(join(root, 'public', 'reports', 'latest.json'), report);
    }
    replaceDailyLevels(db, ticker, forecastDate, report.chartLevels);
    replaceConfluences(
      db,
      ticker,
      forecastDate,
      report.chartLevels.map((level) => ({
        ticker,
        date: forecastDate,
        price: level.price,
        sources: level.label ?? 'swing',
        score: level.confluenceScore ?? 1,
      }))
    );
    savePublishedReport(db, {
      ticker,
      forecastDate,
      generatedAt: report.generatedAt,
      path: `reports/${ticker}/${forecastDate}.json`,
      direction: report.dailyAssessments[0]?.direction ?? 'NEUTRAL',
      confidence: report.dailyAssessments[0]?.confidence ?? 0,
      payload: JSON.stringify(report),
    });
    index.push({
      ticker,
      forecastDate,
      generatedAt: report.generatedAt,
      direction: report.dailyAssessments[0]?.direction ?? 'NEUTRAL',
      confidence: report.dailyAssessments[0]?.confidence ?? 0,
      path: `reports/${ticker}/${forecastDate}.json`,
    });
    reports.push(report);
    console.log(
      `Wrote ${ticker} ${forecastDate} ${report.dailyAssessments[0]?.direction} (${report.dailyAssessments[0]?.confidence}%) from ${daily.length} sessions.`
    );
  }

  const published = loadPublishedIndex(db);
  // The database is rebuilt on every run, so retain earlier entries from the committed index.
  const current = published.map((row) => ({
    ticker: row.ticker,
    forecastDate: row.forecastDate,
    generatedAt: row.generatedAt,
    direction: (row.direction as ArchiveIndexEntry['direction']) || 'NEUTRAL',
    confidence: row.confidence,
    path: row.path,
  }));
  const currentPaths = new Set(current.map((entry) => entry.path));
  writeArchiveIndex(root, [
    ...index.filter(
      (entry) =>
        !currentPaths.has(entry.path) &&
        existsSync(join(root, 'public', entry.path))
    ),
    ...current,
  ]);
  db.close();
  return reports;
}

/** True when every requested ticker already has a report for this forecast and these bars. */
export function reportsAreCurrent(options: { root?: string; tickers: string[]; now?: Date }): boolean {
  const root = options.root ?? process.cwd();
  const now = options.now ?? new Date();
  const target = predictionSessionDate(now);
  const db = openDatabase(join(root, DB_PATH));
  try {
    const read = (path: string): SpyArchive | null => {
      try {
        return JSON.parse(readFileSync(path, 'utf8')) as SpyArchive;
      } catch {
        return null;
      }
    };
    const reportsDir = join(root, 'public', 'reports');
    for (const ticker of options.tickers) {
      const existing = read(join(reportsDir, ticker, 'latest.json'));
      const dated = read(join(reportsDir, ticker, `${target}.json`));
      if (!existing || !dated || !isDeepStrictEqual(existing, dated)) return false;
      const daily = loadDailyCandles(db, ticker);
      const bars5m = loadBars(db, 'bars_5m', ticker);
      if (
        existing.version !== REPORT_VERSION ||
        existing.symbol !== ticker ||
        existing.dataSource !== 'alpaca' ||
        !isDeepStrictEqual(existing.tickers, options.tickers) ||
        existing.dailyAssessments?.[0]?.forecastDate !== target ||
        !isDeepStrictEqual(existing.candles, daily) ||
        !isDeepStrictEqual(existing.intraday5m, keepRecentSessions(bars5m, 5))
      ) {
        return false;
      }
      if (ticker === 'SPY' || (!options.tickers.includes('SPY') && options.tickers[0] === ticker)) {
        const latest = read(join(reportsDir, 'latest.json'));
        if (!latest || !isDeepStrictEqual(existing, latest)) return false;
      }
    }
    return options.tickers.length > 0;
  } finally {
    db.close();
  }
}

export function listDatedReports(root: string, ticker: string): string[] {
  const dir = join(root, 'public', 'reports', ticker);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name))
    .sort();
}
