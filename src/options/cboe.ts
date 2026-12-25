import type { OptionChainInput, OptionContract, OptionRight } from '../analysis/greeks';
import { instantAtZone, NEW_YORK_ZONE, sessionDateEt } from '../utils/dates';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

export interface CboeOptionRow {
  option?: string;
  iv?: number;
  open_interest?: number;
  delta?: number;
}

export interface CboeQuoteResponse {
  data?: {
    current_price?: number;
    close?: number;
    options?: CboeOptionRow[];
  };
}

export function parseOccSymbol(symbol: string): { root: string; expiration: string; type: OptionRight; strike: number } | null {
  const match = symbol.trim().toUpperCase().match(/^([A-Z]+)(\d{6})([CP])(\d{8})$/);
  if (!match) return null;
  const expiration = `20${match[2].slice(0, 2)}-${match[2].slice(2, 4)}-${match[2].slice(4, 6)}`;
  return {
    root: match[1],
    expiration,
    type: match[3] === 'C' ? 'call' : 'put',
    strike: Number(match[4]) / 1000,
  };
}

function expirationCloseMs(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return instantAtZone(NEW_YORK_ZONE, year, month, day, 16, 0).getTime();
}

function calendarDte(todayEt: string, expiration: string): number {
  const [y1, m1, d1] = todayEt.split('-').map(Number);
  const [y2, m2, d2] = expiration.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function parseCboeChain(payload: CboeQuoteResponse, ticker: string, now = new Date()): OptionChainInput {
  const spot = payload.data?.current_price ?? payload.data?.close;
  if (!(typeof spot === 'number') || !(spot > 0)) throw new Error('Cboe quote had no spot');
  const todayEt = sessionDateEt(now.getTime());
  const contracts: OptionContract[] = [];
  for (const row of payload.data?.options ?? []) {
    if (!row.option) continue;
    const parsed = parseOccSymbol(row.option);
    if (!parsed || parsed.root !== ticker.toUpperCase()) continue;
    const dte = calendarDte(todayEt, parsed.expiration);
    if (dte < 0 || dte > 30) continue;
    const iv = row.iv;
    const openInterest = row.open_interest ?? 0;
    if (typeof iv !== 'number' || !(openInterest > 0) || !(iv > 0.01) || iv > 3) continue;
    if (Math.abs(parsed.strike - spot) / spot > 0.25) continue;
    contracts.push({
      expiration: parsed.expiration,
      expirationMs: expirationCloseMs(parsed.expiration),
      strike: parsed.strike,
      type: parsed.type,
      iv,
      openInterest,
    });
  }
  if (contracts.length === 0) throw new Error('Cboe chain had no usable contracts');
  return {
    contracts,
    rate: 0.04,
    dividendYield: ticker.toUpperCase() === 'SPY' ? 0.012 : 0.006,
    fetchedAt: now.toISOString(),
    spot,
  };
}

export async function fetchCboeOptionChain(ticker: string, now = new Date()): Promise<OptionChainInput> {
  const urls = [
    `https://cdn.cboe.com/api/global/delayed_quotes/options/${encodeURIComponent(ticker)}.json`,
    `https://cdn-api.cboe.com/api/global/delayed_quotes/options/${encodeURIComponent(ticker)}.json`,
  ];
  let lastError: unknown;
  for (const url of urls) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error(`Cboe HTTP ${response.status}`);
      const payload = (await response.json()) as CboeQuoteResponse;
      return parseCboeChain(payload, ticker, now);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Cboe options fetch failed');
}
