import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appSearch, normalizeTab, readAppLocation, readTabFromLocation } from './appUrl';
import { readTickerFromLocation } from './tickerUrl';

test('normalizeTab maps scenarios aliases onto the report view', () => {
  assert.equal(normalizeTab('scenarios'), 'report');
  assert.equal(normalizeTab('#Scenarios-and-Triggers'), 'report');
  assert.equal(normalizeTab('triggers'), 'report');
  assert.equal(normalizeTab('news'), 'news');
  assert.equal(normalizeTab('unknown'), null);
});

test('readTabFromLocation prefers the query param and accepts a hash', () => {
  assert.equal(readTabFromLocation({ search: '?tab=news', hash: '' }), 'news');
  assert.equal(readTabFromLocation({ search: '', hash: '#levels' }), 'levels');
  assert.equal(readTabFromLocation({ search: '?ticker=QQQ&tab=news', hash: '#archive' }), 'news');
  assert.equal(readTabFromLocation({ search: '?tab=scenarios', hash: '' }), 'report');
  assert.equal(readTabFromLocation({ search: '', hash: '' }), 'report');
});

test('readAppLocation keeps ticker and view together', () => {
  assert.deepEqual(readAppLocation({ search: '?ticker=QQQ&tab=levels', hash: '' }), {
    ticker: 'QQQ',
    tab: 'levels',
  });
  assert.deepEqual(readAppLocation({ search: '', hash: '#QQQ/news' }), {
    ticker: 'QQQ',
    tab: 'news',
  });
  assert.deepEqual(readAppLocation({ search: '?ticker=QQQ&tab=scenarios', hash: '' }), {
    ticker: 'QQQ',
    tab: 'report',
  });
});

test('tab hashes are not treated as tickers', () => {
  assert.equal(readTickerFromLocation({ search: '', hash: '#scenarios' }), 'SPY');
  assert.equal(readTickerFromLocation({ search: '', hash: '#QQQ' }), 'QQQ');
  assert.equal(readTickerFromLocation({ search: '?ticker=SPY', hash: '#QQQ' }), 'SPY');
});

test('appSearch writes ticker and non-default tabs while preserving other params', () => {
  assert.equal(appSearch('QQQ', 'report'), '?ticker=QQQ');
  assert.equal(appSearch('SPY', 'report', '?foo=1&tab=news'), '?foo=1&ticker=SPY');
  assert.equal(appSearch('QQQ', 'levels', '?ticker=SPY'), '?ticker=QQQ&tab=levels');
});
