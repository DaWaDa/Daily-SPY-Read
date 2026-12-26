import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instantAtZone, NEW_YORK_ZONE } from '../utils/dates';
import { barsUrl, dedupeBars, extractBars, fetchAlpacaFiveMinuteBars, keepRegularHours, parseAlpacaBar } from './alpaca';

test('parseAlpacaBar accepts a valid 5-minute bar and rejects a broken range', () => {
  const time = instantAtZone(NEW_YORK_ZONE, 2026, 12, 24, 9, 30).toISOString();
  const parsed = parseAlpacaBar({ t: time, o: 100, h: 101, l: 99.5, c: 100.5, v: 1200 });
  assert.ok(parsed);
  assert.equal(parsed?.close, 100.5);
  assert.equal(parseAlpacaBar({ t: time, o: 100, h: 99, l: 98, c: 100.5, v: 1 }), null);
});

test('keepRegularHours drops premarket and after-hours bars', () => {
  const pre = instantAtZone(NEW_YORK_ZONE, 2026, 12, 24, 8, 0).getTime();
  const open = instantAtZone(NEW_YORK_ZONE, 2026, 12, 24, 9, 30).getTime();
  const late = instantAtZone(NEW_YORK_ZONE, 2026, 12, 24, 16, 0).getTime();
  const bars = [pre, open, late].map((time) => ({
    time,
    date: '2026-12-24',
    open: 1,
    high: 1,
    low: 1,
    close: 1,
    volume: 1,
  }));
  assert.deepEqual(
    keepRegularHours(bars).map((bar) => bar.time),
    [open]
  );
});

test('extractBars reads both single-symbol and multi-symbol payloads', () => {
  assert.equal(extractBars({ bars: [{ t: '2026-12-24T14:30:00Z' }] }, 'SPY').length, 1);
  assert.equal(extractBars({ bars: { SPY: [{ t: '2026-12-24T14:30:00Z' }, { t: '2026-12-24T14:35:00Z' }] } }, 'SPY').length, 2);
});

test('fetchAlpacaFiveMinuteBars follows next_page_token until it is empty', async () => {
  const open = instantAtZone(NEW_YORK_ZONE, 2026, 12, 24, 9, 30).toISOString();
  const next = instantAtZone(NEW_YORK_ZONE, 2026, 12, 24, 9, 35).toISOString();
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (!url.includes('page_token=')) {
      return new Response(JSON.stringify({ bars: [{ t: open, o: 10, h: 11, l: 9, c: 10.5, v: 100 }], next_page_token: 'abc' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ bars: [{ t: next, o: 10.5, h: 11, l: 10, c: 10.8, v: 90 }], next_page_token: null }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const bars = await fetchAlpacaFiveMinuteBars({
    ticker: 'SPY',
    start: '2026-12-24T00:00:00Z',
    end: '2026-12-25T00:00:00Z',
    credentials: { key: 'key', secret: 'secret' },
    fetchImpl,
  });
  assert.equal(calls.length, 2);
  assert.equal(bars.length, 2);
  assert.match(barsUrl('SPY', { timeframe: '5Min', adjustment: 'split' }), /timeframe=5Min/);
  assert.match(calls[0], /adjustment=split/);
});

test('dedupeBars keeps the last print for a timestamp', () => {
  const bars = dedupeBars([
    { time: 2, date: '2026-12-24', open: 1, high: 1, low: 1, close: 1, volume: 1 },
    { time: 1, date: '2026-12-24', open: 1, high: 1, low: 1, close: 1, volume: 1 },
    { time: 2, date: '2026-12-24', open: 2, high: 2, low: 2, close: 2, volume: 2 },
  ]);
  assert.equal(bars.length, 2);
  assert.equal(bars[1].close, 2);
});
