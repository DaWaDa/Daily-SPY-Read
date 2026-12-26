import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countDirectionalLevels } from '../analysis/levels';
import { buildScenarioCard } from '../analysis/scenarios';
import { buildSampleReport } from './sample';

test('sample report generation includes levels, scenarios, options, and a directional call', async () => {
  const report = await buildSampleReport('SPY', new Date('2026-12-24T22:00:00Z'));
  assert.equal(report.symbol, 'SPY');
  assert.equal(report.chartLevels.length, 8);
  const counts = countDirectionalLevels(report.chartLevels, report.referencePrice);
  assert.equal(counts.above, 4);
  assert.equal(counts.below, 4);
  assert.ok(report.dailyAssessments[0]?.direction);
  assert.ok(report.dailyAssessments[0]?.reasons.length);
  assert.ok(report.options?.aggregate || report.options?.nearest);
  assert.ok(report.marketBriefing);
  assert.ok(report.indicators);
  const scenarios = buildScenarioCard({
    daily: report.candles,
    intraday: report.intraday5m,
    sessionDate: report.dailyAssessments[0].forecastDate,
    direction: report.dailyAssessments[0].direction,
    confidence: report.dailyAssessments[0].confidence,
    vixClose: report.vixClose,
  });
  assert.ok(scenarios);
  assert.equal(scenarios?.paths.length, 3);
});
