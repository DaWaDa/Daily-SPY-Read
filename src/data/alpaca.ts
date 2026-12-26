import type { IntradayBar } from '../types/trading';
import { isRegularSessionEt, sessionDateEt } from '../utils/dates';

export const ALPACA_BARS_URL = 'https://data.alpaca.markets/v2/stocks';

export interface AlpacaBar {
  t?: string;
  o?: number;
  h?: number;
  l?: number;
  c?: number;
  v?: number;
}

export interface AlpacaBarsResponse {
  bars?: AlpacaBar[] | Record<string, AlpacaBar[]>;
  symbol?: string;
  next_page_token?: string | null;
}

export interface AlpacaCredentials {
  key: string;
  secret: string;
}

export interface FetchBarsOptions {
  ticker: string;
  start: string;
  end: string;
  feed?: string;
  credentials: AlpacaCredentials;
  fetchImpl?: typeof fetch;
  pageLimit?: number;
}

export function alpacaCredentialsFromEnv(env: NodeJS.ProcessEnv = process.env): AlpacaCredentials {
  const key = env.ALPACA_API_KEY?.trim() ?? '';
  const secret = env.ALPACA_API_SECRET?.trim() ?? '';
  if (!key || !secret) {
    throw new Error('ALPACA_API_KEY and ALPACA_API_SECRET must be set.');
  }
  return { key, secret };
}

export function barsUrl(ticker: string, params: Record<string, string>): string {
  const search = new URLSearchParams(params);
  return `${ALPACA_BARS_URL}/${encodeURIComponent(ticker)}/bars?${search.toString()}`;
}

export function parseAlpacaBar(raw: AlpacaBar): IntradayBar | null {
  if (!raw.t) return null;
  const time = Date.parse(raw.t);
  const open = raw.o;
  const high = raw.h;
  const low = raw.l;
  const close = raw.c;
  const volume = raw.v ?? 0;
  if (![time, open, high, low, close, volume].every((value) => typeof value === 'number' && Number.isFinite(value))) {
    return null;
  }
  if (!(high! >= low!) || !(high! >= Math.max(open!, close!)) || !(low! <= Math.min(open!, close!))) {
    return null;
  }
  if (volume < 0) return null;
  return {
    time,
    date: sessionDateEt(time),
    open: Number(open!.toFixed(4)),
    high: Number(high!.toFixed(4)),
    low: Number(low!.toFixed(4)),
    close: Number(close!.toFixed(4)),
    volume: Math.round(volume),
  };
}

export function extractBars(payload: AlpacaBarsResponse, ticker: string): AlpacaBar[] {
  const bars = payload.bars;
  if (!bars) return [];
  if (Array.isArray(bars)) return bars;
  return bars[ticker] ?? bars[ticker.toUpperCase()] ?? [];
}

export function keepRegularHours(bars: IntradayBar[]): IntradayBar[] {
  return bars.filter((bar) => isRegularSessionEt(bar.time));
}

export function dedupeBars(bars: IntradayBar[]): IntradayBar[] {
  const byTime = new Map<number, IntradayBar>();
  for (const bar of bars) byTime.set(bar.time, bar);
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

export async function fetchAlpacaFiveMinuteBars(options: FetchBarsOptions): Promise<IntradayBar[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const collected: IntradayBar[] = [];
  let pageToken: string | undefined;
  let pages = 0;
  do {
    const params: Record<string, string> = {
      timeframe: '5Min',
      adjustment: 'split',
      start: options.start,
      end: options.end,
      limit: String(options.pageLimit ?? 10000),
      feed: options.feed ?? 'iex',
      sort: 'asc',
    };
    if (pageToken) params.page_token = pageToken;
    const response = await fetchImpl(barsUrl(options.ticker, params), {
      headers: {
        'APCA-API-KEY-ID': options.credentials.key,
        'APCA-API-SECRET-KEY': options.credentials.secret,
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Alpaca bars HTTP ${response.status} for ${options.ticker}: ${body.slice(0, 240)}`);
    }
    const payload = (await response.json()) as AlpacaBarsResponse;
    for (const raw of extractBars(payload, options.ticker)) {
      const parsed = parseAlpacaBar(raw);
      if (parsed) collected.push(parsed);
    }
    pageToken = payload.next_page_token || undefined;
    pages += 1;
    if (pages > 200) throw new Error(`Alpaca pagination exceeded 200 pages for ${options.ticker}`);
  } while (pageToken);

  return dedupeBars(keepRegularHours(collected));
}
