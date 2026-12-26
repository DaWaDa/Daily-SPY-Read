import { normalizeTicker } from './tickerUrl';

export const APP_TABS = ['report', 'scenarios', 'patterns', 'levels', 'news', 'archive'] as const;

export type AppTab = (typeof APP_TABS)[number];

export const DEFAULT_TAB: AppTab = 'report';

const TAB_ALIASES: Record<string, AppTab> = {
  report: 'report',
  scenarios: 'scenarios',
  scenario: 'scenarios',
  triggers: 'scenarios',
  'scenarios-triggers': 'scenarios',
  'scenarios-and-triggers': 'scenarios',
  'scenario-and-triggers': 'scenarios',
  patterns: 'patterns',
  levels: 'levels',
  'key-levels': 'levels',
  news: 'news',
  archive: 'archive',
};

function searchParams(search: string): URLSearchParams {
  return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
}

function hashParts(hash: string): string[] {
  return hash
    .replace(/^#/, '')
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function normalizeTab(value: string | null | undefined): AppTab | null {
  if (!value) return null;
  const key = value.trim().toLowerCase().replace(/^#/, '').replace(/_/g, '-').replace(/\s+/g, '-');
  return TAB_ALIASES[key] ?? null;
}

export function readTabFromLocation(location: { search: string; hash: string }): AppTab {
  const params = searchParams(location.search);
  const fromQuery = normalizeTab(params.get('tab'));
  if (fromQuery) return fromQuery;
  for (const part of hashParts(location.hash)) {
    const tab = normalizeTab(part);
    if (tab) return tab;
  }
  return DEFAULT_TAB;
}

export function readAppLocation(location: { search: string; hash: string }): { ticker: string; tab: AppTab } {
  const params = searchParams(location.search);
  const queryTicker = normalizeTicker(params.get('ticker'));
  let hashTicker: string | null = null;
  for (const part of hashParts(location.hash)) {
    if (normalizeTab(part)) continue;
    hashTicker = normalizeTicker(part);
    if (hashTicker) break;
  }
  return {
    ticker: queryTicker ?? hashTicker ?? 'SPY',
    tab: readTabFromLocation(location),
  };
}

export function appSearch(ticker: string, tab: AppTab, currentSearch = ''): string {
  const params = searchParams(currentSearch);
  params.set('ticker', ticker);
  if (tab === DEFAULT_TAB) params.delete('tab');
  else params.set('tab', tab);
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function appUrl(pathname: string, ticker: string, tab: AppTab, currentSearch = ''): string {
  return `${pathname}${appSearch(ticker, tab, currentSearch)}`;
}
