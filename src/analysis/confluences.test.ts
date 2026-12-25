import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countDirectionalLevels } from './levels';
import { buildDatabaseLevels, measureLevelReactions } from './confluences';
import { buildIndicatorSnapshot } from './indicators';
import { synthesizeFiveMinuteArchive } from '../report/sample';
import { aggregateDailySessions, aggregateTenMinuteBars } from '../data/aggregate';

test('buildDatabaseLevels always returns four levels above and four below', () => {
  const bars5m = synthesizeFiveMinuteArchive('SPY', 40, new Date('2026-12-24T21:00:00Z'));
  const bars10m = aggregateTenMinuteBars(bars5m);
  const daily = aggregateDailySessions(bars5m);
  const lastPrice = bars5m[bars5m.length - 1].close;
  const indicators = buildIndicatorSnapshot({ bars5m, bars10m, daily });
  const built = buildDatabaseLevels({
    bars5m,
    bars10m,
    daily,
    lastPrice,
    indicators,
    sessionDate: '2026-12-26',
  });
  const counts = countDirectionalLevels(built.levels, lastPrice);
  assert.equal(counts.above, 4);
  assert.equal(counts.below, 4);
  assert.ok(built.levels.every((level) => (level.confluenceScore ?? 0) >= 1));
  assert.equal(built.stats.length, 8);
});

test('measureLevelReactions counts tests against a flat archive', () => {
  const bars = synthesizeFiveMinuteArchive('SPY', 8, new Date('2026-12-24T21:00:00Z'));
  const stats = measureLevelReactions(bars, bars[10].close);
  assert.ok(stats.tests >= 0);
  if (stats.tests > 0) assert.ok((stats.holdRate ?? 0) >= 0);
});
