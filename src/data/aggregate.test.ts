import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instantAtZone, NEW_YORK_ZONE } from '../utils/dates';
import { aggregateDailySessions, aggregateTenMinuteBars } from './aggregate';

function bar(hour: number, minute: number, open: number, high: number, low: number, close: number, volume: number) {
  return {
    time: instantAtZone(NEW_YORK_ZONE, 2026, 12, 24, hour, minute).getTime(),
    date: '2026-12-24',
    open,
    high,
    low,
    close,
    volume,
  };
}

test('aggregateTenMinuteBars pairs 9:30 and 9:35 into one 10-minute bar', () => {
  const bars = [
    bar(9, 30, 100, 101, 99.5, 100.4, 10),
    bar(9, 35, 100.4, 102, 100.2, 101.5, 20),
    bar(9, 40, 101.5, 101.8, 101.1, 101.2, 5),
  ];
  const ten = aggregateTenMinuteBars(bars);
  assert.equal(ten.length, 2);
  assert.equal(ten[0].open, 100);
  assert.equal(ten[0].high, 102);
  assert.equal(ten[0].low, 99.5);
  assert.equal(ten[0].close, 101.5);
  assert.equal(ten[0].volume, 30);
  assert.equal(ten[1].open, 101.5);
});

test('aggregateDailySessions builds OHLCV and VWAP from the 5-minute archive', () => {
  const daily = aggregateDailySessions([
    bar(9, 30, 100, 101, 99, 100.5, 10),
    bar(15, 55, 100.5, 103, 100, 102, 30),
  ]);
  assert.equal(daily.length, 1);
  assert.equal(daily[0].open, 100);
  assert.equal(daily[0].high, 103);
  assert.equal(daily[0].low, 99);
  assert.equal(daily[0].close, 102);
  assert.equal(daily[0].volume, 40);
  assert.ok((daily[0].vwap ?? 0) > 100);
});
