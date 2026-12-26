import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeTickerTabs, readTickerFromLocation, tickerSearch } from './tickerUrl';

test('readTickerFromLocation prefers the query param and accepts a hash', () => {
  assert.equal(readTickerFromLocation({ search: '?ticker=QQQ', hash: '' }), 'QQQ');
  assert.equal(readTickerFromLocation({ search: '', hash: '#QQQ' }), 'QQQ');
  assert.equal(readTickerFromLocation({ search: '?ticker=spy', hash: '#QQQ' }), 'SPY');
  assert.equal(readTickerFromLocation({ search: '', hash: '' }), 'SPY');
  assert.equal(readTickerFromLocation({ search: '', hash: '#scenarios' }), 'SPY');
  assert.equal(readTickerFromLocation({ search: '', hash: '#QQQ/scenarios' }), 'QQQ');
});

test('tickerSearch writes a bookmarkable query param', () => {
  assert.equal(tickerSearch('QQQ'), '?ticker=QQQ');
  assert.equal(tickerSearch('SPY', '?foo=1'), '?foo=1&ticker=SPY');
});

test('mergeTickerTabs keeps SPY and QQQ first and can add later symbols', () => {
  assert.deepEqual(mergeTickerTabs(['IWM', 'QQQ']), ['SPY', 'QQQ', 'IWM']);
});
