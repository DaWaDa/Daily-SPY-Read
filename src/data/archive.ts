import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { IntradayBar } from '../types/trading';
import { sessionDateEt } from '../utils/dates';

export const ARCHIVE_HEADER = 'timestamp,open,high,low,close,volume';

export function monthKey(date: string): string {
  return date.slice(0, 7);
}

export function archivePath(root: string, ticker: string, month: string): string {
  return join(root, 'data', 'bars_5m', ticker, `${month}.csv`);
}

export function formatBarCsv(bar: IntradayBar): string {
  return [new Date(bar.time).toISOString(), bar.open, bar.high, bar.low, bar.close, bar.volume].join(',');
}

export function parseBarCsvLine(line: string): IntradayBar | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('timestamp')) return null;
  const [timestamp, open, high, low, close, volume] = trimmed.split(',');
  const time = Date.parse(timestamp);
  const values = [open, high, low, close, volume].map(Number);
  if (!Number.isFinite(time) || values.some((value) => !Number.isFinite(value))) return null;
  return {
    time,
    date: sessionDateEt(time),
    open: values[0],
    high: values[1],
    low: values[2],
    close: values[3],
    volume: Math.round(values[4]),
  };
}

export function readMonthFile(path: string): IntradayBar[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .map(parseBarCsvLine)
    .filter((bar): bar is IntradayBar => bar !== null);
}

export function writeMonthFile(path: string, bars: IntradayBar[]): void {
  mkdirSync(dirname(path), { recursive: true });
  const ordered = [...bars].sort((a, b) => a.time - b.time);
  const body = [ARCHIVE_HEADER, ...ordered.map(formatBarCsv)].join('\n') + '\n';
  writeFileSync(path, body);
}

/**
 * Merge incoming bars into the monthly archive.
 * Previously stored timestamps are never overwritten.
 */
export function appendBars(root: string, ticker: string, bars: IntradayBar[]): { added: number; kept: number } {
  const byMonth = new Map<string, IntradayBar[]>();
  for (const bar of bars) {
    const month = monthKey(bar.date);
    const group = byMonth.get(month) ?? [];
    group.push(bar);
    byMonth.set(month, group);
  }

  let added = 0;
  let kept = 0;
  for (const [month, incoming] of byMonth) {
    const path = archivePath(root, ticker, month);
    const existing = readMonthFile(path);
    const byTime = new Map<number, IntradayBar>();
    for (const bar of existing) byTime.set(bar.time, bar);
    kept += existing.length;
    for (const bar of incoming) {
      if (byTime.has(bar.time)) continue;
      byTime.set(bar.time, bar);
      added += 1;
    }
    writeMonthFile(path, Array.from(byTime.values()));
  }
  return { added, kept };
}

export function listArchiveTickers(root: string): string[] {
  const dir = join(root, 'data', 'bars_5m');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export function readTickerArchive(root: string, ticker: string): IntradayBar[] {
  const dir = join(root, 'data', 'bars_5m', ticker);
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.csv'))
    .sort();
  const bars: IntradayBar[] = [];
  for (const file of files) bars.push(...readMonthFile(join(dir, file)));
  const byTime = new Map<number, IntradayBar>();
  for (const bar of bars) {
    if (!byTime.has(bar.time)) byTime.set(bar.time, bar);
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

export function latestArchiveDate(root: string, ticker: string): string | null {
  const bars = readTickerArchive(root, ticker);
  return bars.length > 0 ? bars[bars.length - 1].date : null;
}
