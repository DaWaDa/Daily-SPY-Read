import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { appendBars } from '../data/archive';
import { rebuildDatabase } from '../data/sqlite';
import { generateReports, readArchiveIndex, reportsAreCurrent } from './buildReport';
import { synthesizeFiveMinuteArchive } from './sample';

test('repeated daily runs keep current reports and regenerate for new bars or a new forecast', async () => {
  const root = mkdtempSync(join(tmpdir(), 'spy-repeat-'));
  try {
    const first = new Date('2026-12-28T21:30:00Z');
    const bars = synthesizeFiveMinuteArchive('SPY', 80, first);
    const ticks = ['SPY', 'QQQ'];
    for (const ticker of ticks) appendBars(root, ticker, bars);
    rebuildDatabase(root, join(root, 'market.db'));
    assert.equal(reportsAreCurrent({ root, tickers: ticks, now: first }), false);

    const generated = await generateReports({ root, tickers: ticks, now: first, skipNetwork: true });
    assert.equal(generated[0].dailyAssessments[0].forecastDate, '2026-12-29');
    assert.equal(generated[0].lastUpdatedDate, '2026-12-28');

    rebuildDatabase(root, join(root, 'market.db'));
    const second = new Date('2026-12-28T22:30:00Z');
    assert.equal(reportsAreCurrent({ root, tickers: ticks, now: second }), true);

    const qqqPath = join(root, 'public', 'reports', 'QQQ', 'latest.json');
    const qqq = readFileSync(qqqPath, 'utf8');
    rmSync(qqqPath);
    assert.equal(reportsAreCurrent({ root, tickers: ticks, now: second }), false);
    writeFileSync(qqqPath, qqq);

    const next = new Date('2026-12-29T21:30:00Z');
    assert.equal(reportsAreCurrent({ root, tickers: ticks, now: next }), false);
    const nextBars = synthesizeFiveMinuteArchive('SPY', 1, next);
    for (const ticker of ticks) appendBars(root, ticker, nextBars);
    rebuildDatabase(root, join(root, 'market.db'));
    assert.equal(reportsAreCurrent({ root, tickers: ticks, now: second }), false);

    await generateReports({ root, tickers: ticks, now: next, skipNetwork: true });
    assert.equal(reportsAreCurrent({ root, tickers: ticks, now: next }), true);
    const index = readArchiveIndex(root);
    for (const ticker of ticks) {
      assert.deepEqual(
        index.filter((entry) => entry.ticker === ticker).map((entry) => entry.forecastDate).sort(),
        ['2026-12-29', '2026-12-30']
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

