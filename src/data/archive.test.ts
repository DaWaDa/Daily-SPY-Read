import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { instantAtZone, NEW_YORK_ZONE } from '../utils/dates';
import { appendBars, archivePath, readTickerArchive } from './archive';
import { loadBars, loadDailySessions, openDatabase, rebuildDatabase } from './sqlite';

function bar(minute: number, close: number) {
  return {
    time: instantAtZone(NEW_YORK_ZONE, 2026, 12, 24, 9, minute).getTime(),
    date: '2026-12-24',
    open: close,
    high: close + 0.2,
    low: close - 0.2,
    close,
    volume: 1000,
  };
}

test('appendBars never overwrites a previously stored timestamp', () => {
  const root = mkdtempSync(join(tmpdir(), 'spy-archive-'));
  const first = appendBars(root, 'SPY', [bar(30, 100), bar(35, 101)]);
  assert.equal(first.added, 2);
  const second = appendBars(root, 'SPY', [bar(30, 999), bar(40, 102)]);
  assert.equal(second.added, 1);
  const stored = readTickerArchive(root, 'SPY');
  assert.equal(stored.length, 3);
  assert.equal(stored[0].close, 100);
  const csv = readFileSync(archivePath(root, 'SPY', '2026-12'), 'utf8');
  assert.match(csv, /^timestamp,open,high,low,close,volume/);
});

test('rebuildDatabase writes 5m, 10m, and daily tables from the archive', () => {
  const root = mkdtempSync(join(tmpdir(), 'spy-db-'));
  appendBars(root, 'SPY', [bar(30, 100), bar(35, 101), bar(40, 102)]);
  const dbPath = join(root, 'market.db');
  const rebuilt = rebuildDatabase(root, dbPath);
  assert.equal(rebuilt.bars5m, 3);
  const db = openDatabase(dbPath);
  assert.equal(loadBars(db, 'bars_5m', 'SPY').length, 3);
  assert.equal(loadBars(db, 'bars_10m', 'SPY').length, 2);
  assert.equal(loadDailySessions(db, 'SPY')[0]?.close, 102);
  db.close();

  appendBars(root, 'SPY', [bar(30, 100), bar(45, 103)]);
  const again = rebuildDatabase(root, dbPath);
  assert.equal(again.bars5m, 4);
});
