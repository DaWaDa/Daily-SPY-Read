import type { ArchiveIndexEntry, SpyArchive } from '../types/trading';

export interface LoadedReport {
  report: SpyArchive;
  source: 'published' | 'sample';
  message: string;
}

function isReport(value: unknown): value is SpyArchive {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<SpyArchive>;
  return typeof record.symbol === 'string' && Array.isArray(record.candles) && Array.isArray(record.chartLevels);
}

async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const response = await fetch(`${url}${url.includes('?') ? '&' : '?'}ts=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export function reportUrl(ticker: string, dated?: string): string {
  const base = import.meta.env.BASE_URL;
  if (dated) return `${base}reports/${ticker}/${dated}.json`;
  return `${base}reports/${ticker}/latest.json`;
}

export async function loadPublishedReport(ticker: string, dated?: string): Promise<SpyArchive | null> {
  const specific = await fetchJson(reportUrl(ticker, dated));
  if (isReport(specific)) return specific;
  if (!dated && ticker === 'SPY') {
    const latest = await fetchJson(`${import.meta.env.BASE_URL}reports/latest.json`);
    if (isReport(latest)) return latest;
  }
  return null;
}

export async function loadArchiveIndex(): Promise<ArchiveIndexEntry[]> {
  const json = await fetchJson(`${import.meta.env.BASE_URL}reports/index.json`);
  if (!json || typeof json !== 'object') return [];
  const reports = (json as { reports?: ArchiveIndexEntry[] }).reports;
  return Array.isArray(reports) ? reports : [];
}

export async function loadReport(ticker: string, dated?: string): Promise<LoadedReport> {
  const published = await loadPublishedReport(ticker, dated);
  if (published) {
    return {
      report: published,
      source: published.dataSource === 'sample' ? 'sample' : 'published',
      message:
        published.dataSource === 'sample'
          ? 'Showing sample report data until the first Alpaca backfill is published.'
          : `Published snapshot for ${published.symbol}.`,
    };
  }
  const fallbackTicker = ticker === 'QQQ' ? 'QQQ' : 'SPY';
  const fallback = await loadPublishedReport(fallbackTicker);
  if (fallback) {
    return {
      report: fallback,
      source: 'sample',
      message: `No published ${ticker} snapshot yet. Showing the ${fallback.symbol} sample report.`,
    };
  }
  throw new Error('No report JSON is available.');
}
