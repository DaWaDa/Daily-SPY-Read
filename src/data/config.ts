import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface AppConfig {
  tickers: string[];
  days: number;
  feed: string;
}

const DEFAULTS: AppConfig = { tickers: ['SPY'], days: 365, feed: 'iex' };

export function normalizeTicker(value: string): string {
  return value.trim().toUpperCase();
}

export function parseTickers(value: string | undefined, fallback: string[]): string[] {
  const source = value && value.trim() ? value.split(',') : fallback;
  const tickers = source.map(normalizeTicker).filter(Boolean);
  return tickers.length > 0 ? Array.from(new Set(tickers)) : ['SPY'];
}

export function loadConfig(cwd = process.cwd()): AppConfig {
  try {
    const raw = JSON.parse(readFileSync(resolve(cwd, 'config/tickers.json'), 'utf8')) as Partial<AppConfig>;
    return {
      tickers: parseTickers(undefined, raw.tickers ?? DEFAULTS.tickers),
      days: Number.isFinite(raw.days) && (raw.days ?? 0) > 0 ? Number(raw.days) : DEFAULTS.days,
      feed: typeof raw.feed === 'string' && raw.feed ? raw.feed : DEFAULTS.feed,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function argValue(argv: string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  const inline = argv.find((item) => item.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = argv.indexOf(`--${name}`);
  if (index >= 0) return argv[index + 1];
  return undefined;
}

export function hasFlag(argv: string[], name: string): boolean {
  return argv.includes(`--${name}`);
}
