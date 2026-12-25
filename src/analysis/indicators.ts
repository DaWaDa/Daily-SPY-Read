import type { Candle, IndicatorSnapshot, IntradayBar } from '../types/trading';
import { etMinutes, isRegularSessionEt } from '../utils/dates';
import { averageTrueRange } from './scenarios';

function sessionVwap(bars: IntradayBar[]): number | null {
  let traded = 0;
  let volume = 0;
  for (const bar of bars) {
    if (!(bar.volume > 0)) continue;
    traded += ((bar.high + bar.low + bar.close) / 3) * bar.volume;
    volume += bar.volume;
  }
  return volume > 0 ? traded / volume : null;
}

export function ema(values: number[], period: number): number | null {
  if (values.length < period || period <= 0) return null;
  const k = 2 / (period + 1);
  let current = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  for (let i = period; i < values.length; i += 1) {
    current = values[i] * k + current * (1 - k);
  }
  return Number(current.toFixed(4));
}

export function emaSeries(bars: IntradayBar[], period: number): number | null {
  return ema(
    bars.map((bar) => bar.close),
    period
  );
}

export function trendFromEmas(fast: number | null, slow: number | null): 'up' | 'down' | 'flat' {
  if (fast === null || slow === null) return 'flat';
  if (fast > slow * 1.0004) return 'up';
  if (fast < slow * 0.9996) return 'down';
  return 'flat';
}

export function openingRange(bars: IntradayBar[], sessionDate: string): { high: number; low: number } | null {
  const opening = bars.filter((bar) => {
    if (bar.date !== sessionDate || !isRegularSessionEt(bar.time)) return false;
    const minutes = etMinutes(bar.time);
    return minutes >= 9 * 60 + 30 && minutes < 10 * 60;
  });
  if (opening.length === 0) return null;
  return {
    high: Math.max(...opening.map((bar) => bar.high)),
    low: Math.min(...opening.map((bar) => bar.low)),
  };
}

export function latestSessionVwap(bars: IntradayBar[]): number | null {
  if (bars.length === 0) return null;
  const date = bars[bars.length - 1].date;
  return sessionVwap(bars.filter((bar) => bar.date === date));
}

export function buildIndicatorSnapshot(input: {
  bars5m: IntradayBar[];
  bars10m: IntradayBar[];
  daily: Candle[];
}): IndicatorSnapshot {
  const ema8_5m = emaSeries(input.bars5m, 8);
  const ema21_5m = emaSeries(input.bars5m, 21);
  const ema8_10m = emaSeries(input.bars10m, 8);
  const ema21_10m = emaSeries(input.bars10m, 21);
  const trend5m = trendFromEmas(ema8_5m, ema21_5m);
  const trend10m = trendFromEmas(ema8_10m, ema21_10m);
  const lastDate = input.bars5m[input.bars5m.length - 1]?.date ?? input.daily[input.daily.length - 1]?.date ?? '';
  const range = lastDate ? openingRange(input.bars5m, lastDate) : null;
  return {
    ema8_5m,
    ema21_5m,
    ema8_10m,
    ema21_10m,
    vwap: latestSessionVwap(input.bars5m),
    atr14: averageTrueRange(input.daily),
    openingRangeHigh: range?.high ?? null,
    openingRangeLow: range?.low ?? null,
    trend5m,
    trend10m,
    aligned: trend5m !== 'flat' && trend5m === trend10m,
  };
}
