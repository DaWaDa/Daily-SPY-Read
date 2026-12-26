import { existsSync, unlinkSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Candle, ConfluenceRow, IntradayBar, KeyLevel } from '../types/trading';
import { aggregateDailySessions, aggregateTenMinuteBars, type DailySession } from './aggregate';
import { listArchiveTickers, readTickerArchive } from './archive';

export const DB_PATH = 'market.db';

const SCHEMA = `
CREATE TABLE bars_5m (
  ticker TEXT NOT NULL,
  ts INTEGER NOT NULL,
  date TEXT NOT NULL,
  open REAL NOT NULL,
  high REAL NOT NULL,
  low REAL NOT NULL,
  close REAL NOT NULL,
  volume INTEGER NOT NULL,
  PRIMARY KEY (ticker, ts)
);
CREATE INDEX idx_bars_5m_ticker_date ON bars_5m (ticker, date);

CREATE TABLE bars_10m (
  ticker TEXT NOT NULL,
  ts INTEGER NOT NULL,
  date TEXT NOT NULL,
  open REAL NOT NULL,
  high REAL NOT NULL,
  low REAL NOT NULL,
  close REAL NOT NULL,
  volume INTEGER NOT NULL,
  PRIMARY KEY (ticker, ts)
);
CREATE INDEX idx_bars_10m_ticker_date ON bars_10m (ticker, date);

CREATE TABLE daily_sessions (
  ticker TEXT NOT NULL,
  date TEXT NOT NULL,
  open REAL NOT NULL,
  high REAL NOT NULL,
  low REAL NOT NULL,
  close REAL NOT NULL,
  volume INTEGER NOT NULL,
  vwap REAL,
  PRIMARY KEY (ticker, date)
);

CREATE TABLE daily_levels (
  ticker TEXT NOT NULL,
  date TEXT NOT NULL,
  price REAL NOT NULL,
  side TEXT NOT NULL,
  label TEXT,
  touches INTEGER NOT NULL,
  strength REAL NOT NULL,
  confluence_score REAL NOT NULL,
  hold_rate REAL,
  PRIMARY KEY (ticker, date, price)
);

CREATE TABLE confluences (
  ticker TEXT NOT NULL,
  date TEXT NOT NULL,
  price REAL NOT NULL,
  sources TEXT NOT NULL,
  score INTEGER NOT NULL,
  PRIMARY KEY (ticker, date, price)
);

CREATE TABLE published_reports (
  ticker TEXT NOT NULL,
  forecast_date TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  path TEXT NOT NULL,
  direction TEXT,
  confidence INTEGER,
  payload TEXT NOT NULL,
  PRIMARY KEY (ticker, forecast_date, generated_at)
);
`;

export function openDatabase(path = DB_PATH): DatabaseSync {
  return new DatabaseSync(path);
}

export function rebuildDatabase(root: string, dbPath = DB_PATH): { tickers: string[]; bars5m: number } {
  if (existsSync(dbPath)) unlinkSync(dbPath);
  const db = openDatabase(dbPath);
  db.exec(SCHEMA);
  const insert5 = db.prepare(
    'INSERT INTO bars_5m (ticker, ts, date, open, high, low, close, volume) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const insert10 = db.prepare(
    'INSERT INTO bars_10m (ticker, ts, date, open, high, low, close, volume) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const insertDaily = db.prepare(
    'INSERT INTO daily_sessions (ticker, date, open, high, low, close, volume, vwap) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );

  const tickers = listArchiveTickers(root);
  let bars5m = 0;
  db.exec('BEGIN');
  try {
    for (const ticker of tickers) {
      const bars = readTickerArchive(root, ticker);
      for (const bar of bars) {
        insert5.run(ticker, bar.time, bar.date, bar.open, bar.high, bar.low, bar.close, bar.volume);
        bars5m += 1;
      }
      for (const bar of aggregateTenMinuteBars(bars)) {
        insert10.run(ticker, bar.time, bar.date, bar.open, bar.high, bar.low, bar.close, bar.volume);
      }
      for (const session of aggregateDailySessions(bars)) {
        insertDaily.run(
          ticker,
          session.date,
          session.open,
          session.high,
          session.low,
          session.close,
          session.volume,
          session.vwap
        );
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    db.close();
    throw error;
  }
  db.close();
  return { tickers, bars5m };
}

function mapBar(row: Record<string, unknown>): IntradayBar {
  return {
    time: Number(row.ts),
    date: String(row.date),
    open: Number(row.open),
    high: Number(row.high),
    low: Number(row.low),
    close: Number(row.close),
    volume: Number(row.volume),
  };
}

export function loadBars(db: DatabaseSync, table: 'bars_5m' | 'bars_10m', ticker: string): IntradayBar[] {
  const rows = db.prepare(`SELECT ts, date, open, high, low, close, volume FROM ${table} WHERE ticker = ? ORDER BY ts`).all(ticker) as Array<
    Record<string, unknown>
  >;
  return rows.map(mapBar);
}

export function loadDailySessions(db: DatabaseSync, ticker: string): DailySession[] {
  const rows = db
    .prepare('SELECT date, open, high, low, close, volume, vwap FROM daily_sessions WHERE ticker = ? ORDER BY date')
    .all(ticker) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    date: String(row.date),
    open: Number(row.open),
    high: Number(row.high),
    low: Number(row.low),
    close: Number(row.close),
    volume: Number(row.volume),
    vwap: row.vwap === null || row.vwap === undefined ? null : Number(row.vwap),
  }));
}

export function loadDailyCandles(db: DatabaseSync, ticker: string): Candle[] {
  return loadDailySessions(db, ticker).map(({ vwap: _vwap, ...candle }) => candle);
}

export function listDbTickers(db: DatabaseSync): string[] {
  const rows = db.prepare('SELECT DISTINCT ticker FROM bars_5m ORDER BY ticker').all() as Array<{ ticker: string }>;
  return rows.map((row) => row.ticker);
}

export function replaceDailyLevels(db: DatabaseSync, ticker: string, date: string, levels: KeyLevel[]): void {
  db.prepare('DELETE FROM daily_levels WHERE ticker = ? AND date = ?').run(ticker, date);
  const insert = db.prepare(
    'INSERT INTO daily_levels (ticker, date, price, side, label, touches, strength, confluence_score, hold_rate) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const level of levels) {
    insert.run(
      ticker,
      date,
      level.price,
      level.price > 0 && level.type === 'resistance' ? 'above' : 'below',
      level.label ?? null,
      level.touches,
      level.strength,
      level.confluenceScore ?? 0,
      level.holdRate ?? null
    );
  }
}

export function replaceConfluences(db: DatabaseSync, ticker: string, date: string, rows: ConfluenceRow[]): void {
  db.prepare('DELETE FROM confluences WHERE ticker = ? AND date = ?').run(ticker, date);
  const insert = db.prepare('INSERT INTO confluences (ticker, date, price, sources, score) VALUES (?, ?, ?, ?, ?)');
  for (const row of rows) insert.run(ticker, date, row.price, row.sources, row.score);
}

export function savePublishedReport(
  db: DatabaseSync,
  input: {
    ticker: string;
    forecastDate: string;
    generatedAt: string;
    path: string;
    direction: string;
    confidence: number;
    payload: string;
  }
): void {
  db.prepare(
    `INSERT OR REPLACE INTO published_reports
      (ticker, forecast_date, generated_at, path, direction, confidence, payload)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.ticker,
    input.forecastDate,
    input.generatedAt,
    input.path,
    input.direction,
    input.confidence,
    input.payload
  );
}

export function loadPublishedIndex(db: DatabaseSync, ticker?: string): Array<{
  ticker: string;
  forecastDate: string;
  generatedAt: string;
  path: string;
  direction: string;
  confidence: number;
}> {
  const sql = ticker
    ? 'SELECT ticker, forecast_date, generated_at, path, direction, confidence FROM published_reports WHERE ticker = ? ORDER BY forecast_date DESC, generated_at DESC'
    : 'SELECT ticker, forecast_date, generated_at, path, direction, confidence FROM published_reports ORDER BY forecast_date DESC, generated_at DESC';
  const rows = (ticker ? db.prepare(sql).all(ticker) : db.prepare(sql).all()) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    ticker: String(row.ticker),
    forecastDate: String(row.forecast_date),
    generatedAt: String(row.generated_at),
    path: String(row.path),
    direction: String(row.direction ?? ''),
    confidence: Number(row.confidence ?? 0),
  }));
}
