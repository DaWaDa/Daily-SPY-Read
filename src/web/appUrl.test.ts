import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appSearch, normalizeTab, readAppLocation, readTabFromLocation } from './appUrl';
import { readTickerFromLocation } from './tickerUrl';

test('normalizeTab accepts scenarios aliases', () => {
  assert.equal(normalizeTab('scenarios'), 'scenarios');
  assert.equal(normalizeTab('#Scenarios-and-Triggers'), 'scenarios');
  assert.equal(normalizeTab('triggers'), 'scenarios');
  assert.equal(normalizeTab('unknown'), null);
});

test('readTabFromLocation prefers the query param and accepts a hash', () => {
  assert.equal(readTabFromLocation({ search: '?tab=scenarios', hash: '' }), 'scenarios');
  assert.equal(readTabFromLocation({ search: '', hash: '#scenarios' }), 'scenarios');
  assert.equal(readTabFromLocation({ search: '?ticker=QQQ&tab=news', hash: '#scenarios' }), 'news');
  assert.equal(readTabFromLocation({ search: '', hash: '' }), 'report');
});

test('readAppLocation keeps ticker and scenarios tab together', () => {
  assert.deepEqual(readAppLocation({ search: '?ticker=QQQ&tab=scenarios', hash: '' }), {
    ticker: 'QQQ',
    tab: 'scenarios',
  });
  assert.deepEqual(readAppLocation({ search: '', hash: '#QQQ/scenarios' }), {
    ticker: 'QQQ',
    tab: 'scenarios',
  });
  assert.deepEqual(readAppLocation({ search: '', hash: '#scenarios' }), {
    ticker: 'SPY',
    tab: 'scenarios',
  });
});

test('tab hashes are not treated as tickers', () => {
  assert.equal(readTickerFromLocation({ search: '', hash: '#scenarios' }), 'SPY');
  assert.equal(readTickerFromLocation({ search: '', hash: '#QQQ' }), 'QQQ');
  assert.equal(readTickerFromLocation({ search: '?ticker=SPY', hash: '#QQQ' }), 'SPY');
});

test('appSearch writes ticker and non-default tabs while preserving other params', () => {
  assert.equal(appSearch('QQQ', 'scenarios'), '?ticker=QQQ&tab=scenarios');
  assert.equal(appSearch('SPY', 'report', '?foo=1&tab=scenarios'), '?foo=1&ticker=SPY');
  assert.equal(appSearch('QQQ', 'levels', '?ticker=SPY'), '?ticker=QQQ&tab=levels');
});
