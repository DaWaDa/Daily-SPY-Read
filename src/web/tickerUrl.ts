export const DEFAULT_TICKERS = ['SPY', 'QQQ'] as const;

const RESERVED_TAB_HASHES = new Set([
  'report',
  'scenarios',
  'scenario',
  'triggers',
  'scenarios-triggers',
  'scenarios-and-triggers',
  'scenario-and-triggers',
  'patterns',
  'levels',
  'key-levels',
  'news',
  'archive',
]);

export function normalizeTicker(value: string | null | undefined): string | null {
  if (!value) return null;
  const ticker = value.trim().toUpperCase().replace(/^#/, '');
  return /^[A-Z][A-Z0-9.]{0,9}$/.test(ticker) ? ticker : null;
}

function hashTickerCandidate(hash: string): string | null {
  const parts = hash
    .replace(/^#/, '')
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (RESERVED_TAB_HASHES.has(part.toLowerCase().replace(/_/g, '-'))) continue;
    const ticker = normalizeTicker(part);
    if (ticker) return ticker;
  }
  return null;
}

export function readTickerFromLocation(location: { search: string; hash: string }): string {
  const params = new URLSearchParams(location.search.startsWith('?') ? location.search.slice(1) : location.search);
  return normalizeTicker(params.get('ticker')) ?? hashTickerCandidate(location.hash) ?? 'SPY';
}

export function tickerSearch(ticker: string, currentSearch = ''): string {
  const params = new URLSearchParams(currentSearch.startsWith('?') ? currentSearch.slice(1) : currentSearch);
  params.set('ticker', ticker);
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function mergeTickerTabs(extra: string[] = []): string[] {
  const seen = new Set<string>();
  const tabs: string[] = [];
  for (const raw of [...DEFAULT_TICKERS, ...extra]) {
    const ticker = normalizeTicker(raw);
    if (!ticker || seen.has(ticker)) continue;
    seen.add(ticker);
    tabs.push(ticker);
  }
  return tabs;
}
