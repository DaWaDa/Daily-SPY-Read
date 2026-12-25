import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCboeChain, parseOccSymbol } from './cboe';
import { buildOptionsPositioning } from '../analysis/greeks';

test('parseOccSymbol reads root, expiry, right, and strike', () => {
  const parsed = parseOccSymbol('SPY261218C00740000');
  assert.deepEqual(parsed, { root: 'SPY', expiration: '2026-12-18', type: 'call', strike: 740 });
});

test('parseCboeChain keeps near-dated contracts and feeds GEX/DEX', () => {
  const now = new Date('2026-12-17T18:00:00Z');
  const chain = parseCboeChain(
    {
      data: {
        current_price: 740,
        options: [
          { option: 'SPY261218C00740000', iv: 0.14, open_interest: 12000 },
          { option: 'SPY261218P00735000', iv: 0.16, open_interest: 11000 },
          { option: 'SPY270617C00740000', iv: 0.18, open_interest: 9000 },
        ],
      },
    },
    'SPY',
    now
  );
  assert.equal(chain.contracts.length, 2);
  const positioning = buildOptionsPositioning({
    contracts: chain.contracts,
    spot: chain.spot,
    now,
    rate: chain.rate,
    dividendYield: chain.dividendYield,
    todayEt: '2026-12-17',
  });
  assert.ok(positioning);
  assert.ok(positioning?.nearest);
});
