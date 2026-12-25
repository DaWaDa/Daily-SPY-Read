import type { Candle, ConfluenceRow, HistoricalLevelStats, IndicatorSnapshot, IntradayBar, KeyLevel } from '../types/trading';
import { findSwings } from './technicalAnalysis';
import { roundToHalfDollar, sanitizeBars } from './levels';

export interface NamedSignal {
  price: number;
  source: string;
}

interface Candidate {
  price: number;
  sources: Set<string>;
  touches: number;
  lastDate: string;
}

function cents(price: number): number {
  return Math.round(roundToHalfDollar(price) * 100);
}

function addSignal(map: Map<number, Candidate>, price: number, source: string, date: string, touches = 1): void {
  if (!Number.isFinite(price) || price <= 0) return;
  const rounded = roundToHalfDollar(price);
  const key = cents(rounded);
  const existing = map.get(key);
  if (existing) {
    existing.sources.add(source);
    existing.touches += touches;
    if (date > existing.lastDate) existing.lastDate = date;
    return;
  }
  map.set(key, { price: rounded, sources: new Set([source]), touches, lastDate: date });
}

function swingSignals(bars: IntradayBar[], source: string, lookback: number): NamedSignal[] {
  const window = sanitizeBars(bars);
  const candles: Candle[] = window.map((bar) => ({
    date: bar.date,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume,
  }));
  return findSwings(candles, lookback).map((swing) => ({ price: swing.price, source }));
}

function volumeNodes(daily: Candle[], buckets = 24): NamedSignal[] {
  if (daily.length === 0) return [];
  const low = Math.min(...daily.map((candle) => candle.low));
  const high = Math.max(...daily.map((candle) => candle.high));
  const span = Math.max(0.5, high - low);
  const width = span / buckets;
  const volumes = new Array<number>(buckets).fill(0);
  for (const candle of daily) {
    const typical = (candle.high + candle.low + candle.close) / 3;
    const index = Math.min(buckets - 1, Math.max(0, Math.floor((typical - low) / width)));
    volumes[index] += candle.volume;
  }
  const ranked = volumes
    .map((volume, index) => ({ volume, price: low + (index + 0.5) * width }))
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 4);
  return ranked.map((node) => ({ price: node.price, source: 'HVN' }));
}

/** Measure how often price tested a level and then reversed versus closed through it. */
export function measureLevelReactions(bars: IntradayBar[], price: number, tolerance = 0.12): HistoricalLevelStats {
  let tests = 0;
  let holds = 0;
  let breaks = 0;
  let follow = 0;
  const ordered = [...bars].sort((a, b) => a.time - b.time);
  for (let i = 1; i < ordered.length - 3; i += 1) {
    const bar = ordered[i];
    const touched = bar.low <= price + tolerance && bar.high >= price - tolerance;
    if (!touched) continue;
    const fromBelow = ordered[i - 1].close < price;
    tests += 1;
    const future = ordered.slice(i + 1, i + 4);
    const closedThrough = fromBelow
      ? future.some((item) => item.close > price + tolerance)
      : future.some((item) => item.close < price - tolerance);
    const reversed = fromBelow
      ? future.some((item) => item.close < price - tolerance)
      : future.some((item) => item.close > price + tolerance);
    if (closedThrough && !reversed) breaks += 1;
    else {
      holds += 1;
      if (reversed) follow += 1;
    }
  }
  return {
    price,
    tests,
    holds,
    breaks,
    holdRate: tests > 0 ? Math.round((holds / tests) * 100) : null,
    followThroughRate: holds > 0 ? Math.round((follow / holds) * 100) : null,
  };
}

function pickSide(candidates: Candidate[], lastPrice: number, side: 'above' | 'below'): Candidate[] {
  const filtered = candidates
    .filter((item) => (side === 'above' ? item.price > lastPrice : item.price < lastPrice))
    .sort((a, b) => {
      const distance = Math.abs(a.price - lastPrice) - Math.abs(b.price - lastPrice);
      if (distance !== 0) return distance;
      return b.sources.size - a.sources.size || b.touches - a.touches;
    });

  const picked: Candidate[] = [];
  const used = new Set<number>();
  const add = (item: Candidate) => {
    if (picked.length >= 4) return;
    const key = cents(item.price);
    if (used.has(key)) return;
    if (side === 'above' && !(item.price > lastPrice)) return;
    if (side === 'below' && !(item.price < lastPrice)) return;
    used.add(key);
    picked.push(item);
  };

  const named = filtered.filter((candidate) =>
    Array.from(candidate.sources).some((source) => !source.endsWith('swing') && source !== 'grid' && source !== 'HVN')
  );
  for (const item of named) add(item);
  for (const item of filtered) add(item);

  let price = roundToHalfDollar(lastPrice);
  const step = side === 'above' ? 0.5 : -0.5;
  if (side === 'above' && price <= lastPrice) price += 0.5;
  if (side === 'below' && price >= lastPrice) price -= 0.5;
  for (let guard = 0; picked.length < 4 && guard < 80; guard += 1) {
    add({ price, sources: new Set(['grid']), touches: 0, lastDate: '' });
    price = roundToHalfDollar(price + step);
  }
  return picked;
}

export function buildDatabaseLevels(input: {
  bars5m: IntradayBar[];
  bars10m: IntradayBar[];
  daily: Candle[];
  lastPrice: number;
  indicators: IndicatorSnapshot;
  sessionDate: string;
}): { levels: KeyLevel[]; confluences: ConfluenceRow[]; stats: HistoricalLevelStats[] } {
  const map = new Map<number, Candidate>();
  const prior = [...input.daily].reverse().find((candle) => candle.date < input.sessionDate) ?? input.daily[input.daily.length - 1];
  if (prior) {
    addSignal(map, prior.high, 'PDH', prior.date, 2);
    addSignal(map, prior.low, 'PDL', prior.date, 2);
    addSignal(map, prior.close, 'PDC', prior.date, 2);
  }
  if (input.indicators.vwap !== null) addSignal(map, input.indicators.vwap, 'VWAP', input.sessionDate, 2);
  if (input.indicators.openingRangeHigh !== null) addSignal(map, input.indicators.openingRangeHigh, 'ORH', input.sessionDate, 2);
  if (input.indicators.openingRangeLow !== null) addSignal(map, input.indicators.openingRangeLow, 'ORL', input.sessionDate, 2);
  if (input.indicators.ema21_5m !== null) addSignal(map, input.indicators.ema21_5m, 'EMA21-5m', input.sessionDate, 1);
  if (input.indicators.ema21_10m !== null) addSignal(map, input.indicators.ema21_10m, 'EMA21-10m', input.sessionDate, 1);

  const recent5 = input.bars5m.slice(-78 * 60);
  const recent10 = input.bars10m;
  for (const signal of swingSignals(recent5, '5m-swing', 2)) addSignal(map, signal.price, signal.source, input.sessionDate);
  for (const signal of swingSignals(recent10, '10m-swing', 2)) addSignal(map, signal.price, signal.source, input.sessionDate);
  for (const signal of swingSignals(
    input.daily.map((candle) => ({
      time: Date.parse(`${candle.date}T20:00:00Z`),
      date: candle.date,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: candle.volume,
    })),
    'daily-swing',
    3
  )) {
    addSignal(map, signal.price, signal.source, input.sessionDate);
  }
  for (const signal of volumeNodes(input.daily.slice(-63))) addSignal(map, signal.price, signal.source, input.sessionDate);

  const tenHigh = Math.max(...input.daily.slice(-10).map((candle) => candle.high));
  const tenLow = Math.min(...input.daily.slice(-10).map((candle) => candle.low));
  if (Number.isFinite(tenHigh)) addSignal(map, tenHigh, '10d-high', input.sessionDate, 2);
  if (Number.isFinite(tenLow)) addSignal(map, tenLow, '10d-low', input.sessionDate, 2);

  const candidates = Array.from(map.values());
  const above = pickSide(candidates, input.lastPrice, 'above');
  const below = pickSide(candidates, input.lastPrice, 'below');
  const chosen = [...above, ...below];
  const stats = chosen.map((item) => measureLevelReactions(input.bars5m, item.price));
  const statsByPrice = new Map(stats.map((item) => [item.price, item]));

  const levels: KeyLevel[] = chosen
    .map((item, index) => {
      const labels = Array.from(item.sources).filter((source) => !source.endsWith('swing') && source !== 'grid' && source !== 'HVN');
      const hist = statsByPrice.get(item.price);
      const confluenceScore = item.sources.size;
      const holdBoost = hist?.holdRate ? Math.round(hist.holdRate / 10) : 0;
      return {
        id: `lvl-${item.price.toFixed(2)}-${labels.join('/') || index}`,
        price: item.price,
        type: item.price <= input.lastPrice ? ('support' as const) : ('resistance' as const),
        touches: item.touches,
        strength: Math.min(100, 28 + item.touches * 4 + confluenceScore * 8 + holdBoost),
        lastTouchedDate: item.lastDate,
        label: labels.length > 0 ? labels.join('/') : undefined,
        confluenceScore,
        holdRate: hist?.holdRate ?? null,
        tests: hist?.tests ?? 0,
      };
    })
    .sort((a, b) => b.price - a.price);

  const confluences: ConfluenceRow[] = chosen.map((item) => ({
    ticker: '',
    date: input.sessionDate,
    price: item.price,
    sources: Array.from(item.sources).sort().join(','),
    score: item.sources.size,
  }));

  return { levels, confluences, stats };
}
