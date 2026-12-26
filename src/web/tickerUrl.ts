export const DEFAULT_TICKERS = ['SPY', 'QQQ'] as const;

export function normalizeTicker(value: string | null | undefined): string | null {
  if (!value) return null;
  const ticker = value.trim().toUpperCase().replace(/^#/, '');
  return /^[A-Z][A-Z0-9.]{0,9}$/.test(ticker) ? ticker : null;
}

export function readTickerFromLocation(location: { search: string; hash: string }): string {
  const params = new URLSearchParams(location.search.startsWith('?') ? location.search.slice(1) : location.search);
  return normalizeTicker(params.get('ticker')) ?? normalizeTicker(location.hash) ?? 'SPY';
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
