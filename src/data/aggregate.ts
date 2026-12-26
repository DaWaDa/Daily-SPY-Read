import type { Candle, IntradayBar } from '../types/trading';
import { etMinutes, instantAtZone, NEW_YORK_ZONE } from '../utils/dates';

function sessionBucketStart(bar: IntradayBar, minutes: number): number | null {
  const clock = etMinutes(bar.time);
  if (clock < 9 * 60 + 30 || clock >= 16 * 60) return null;
  const offset = clock - (9 * 60 + 30);
  const bucket = 9 * 60 + 30 + Math.floor(offset / minutes) * minutes;
  const [year, month, day] = bar.date.split('-').map(Number);
  return instantAtZone(NEW_YORK_ZONE, year, month, day, Math.floor(bucket / 60), bucket % 60).getTime();
}

/** Deterministic 10-minute bars aligned to the 9:30 ET cash open. */
export function aggregateTenMinuteBars(bars: IntradayBar[]): IntradayBar[] {
  const groups = new Map<number, IntradayBar[]>();
  for (const bar of [...bars].sort((a, b) => a.time - b.time)) {
    const bucket = sessionBucketStart(bar, 10);
    if (bucket === null) continue;
    const group = groups.get(bucket) ?? [];
    group.push(bar);
    groups.set(bucket, group);
  }
  return Array.from(groups.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([time, group]) => ({
      time,
      date: group[0].date,
      open: group[0].open,
      high: Math.max(...group.map((bar) => bar.high)),
      low: Math.min(...group.map((bar) => bar.low)),
      close: group[group.length - 1].close,
      volume: group.reduce((sum, bar) => sum + bar.volume, 0),
    }));
}

export function sessionVwap(bars: IntradayBar[]): number | null {
  let traded = 0;
  let volume = 0;
  for (const bar of bars) {
    if (!(bar.volume > 0)) continue;
    traded += ((bar.high + bar.low + bar.close) / 3) * bar.volume;
    volume += bar.volume;
  }
  return volume > 0 ? traded / volume : null;
}

export interface DailySession extends Candle {
  vwap: number | null;
}

/** Regular-hours daily OHLCV aggregated from the 5-minute archive. */
export function aggregateDailySessions(bars: IntradayBar[]): DailySession[] {
  const byDate = new Map<string, IntradayBar[]>();
  for (const bar of [...bars].sort((a, b) => a.time - b.time)) {
    const group = byDate.get(bar.date) ?? [];
    group.push(bar);
    byDate.set(bar.date, group);
  }
  return Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, group]) => ({
      date,
      open: group[0].open,
      high: Math.max(...group.map((bar) => bar.high)),
      low: Math.min(...group.map((bar) => bar.low)),
      close: group[group.length - 1].close,
      volume: group.reduce((sum, bar) => sum + bar.volume, 0),
      vwap: sessionVwap(group),
    }));
}
