import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { OptionChainInput, OptionContract } from '../analysis/greeks';
import type { IntradayBar, SpyArchive } from '../types/trading';
import {
  instantAtZone,
  isNyseTradingDay,
  NEW_YORK_ZONE,
  previousTradingDay,
  sessionDateEt,
} from '../utils/dates';
import { aggregateDailySessions, aggregateTenMinuteBars } from '../data/aggregate';
import type { MarketBriefing } from '../news/marketBriefing';
import { buildTickerReport, writeArchiveIndex } from './buildReport';

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function tradingDates(count: number, end: Date): string[] {
  const dates: string[] = [];
  let cursor = sessionDateEt(end.getTime());
  if (!isNyseTradingDay(cursor)) cursor = previousTradingDay(cursor);
  while (dates.length < count) {
    dates.push(cursor);
    cursor = previousTradingDay(cursor);
  }
  return dates.reverse();
}

export function synthesizeFiveMinuteArchive(ticker: string, sessions = 80, end = new Date()): IntradayBar[] {
  const dates = tradingDates(sessions, end);
  const bars: IntradayBar[] = [];
  let price = ticker === 'QQQ' ? 520 : 668;
  for (const date of dates) {
    const [year, month, day] = date.split('-').map(Number);
    const drift = ((hashString(`${ticker}:${date}`) % 100) - 48) / 100;
    const open = Number(price.toFixed(2));
    const close = Number((open * (1 + drift * 0.012)).toFixed(2));
    const high = Number((Math.max(open, close) + 1.4 + (hashString(date) % 8) * 0.15).toFixed(2));
    const low = Number((Math.min(open, close) - 1.3 - (hashString(`${date}:low`) % 7) * 0.12).toFixed(2));
    for (let i = 0; i < 78; i += 1) {
      const minutes = 9 * 60 + 30 + i * 5;
      const time = instantAtZone(NEW_YORK_ZONE, year, month, day, Math.floor(minutes / 60), minutes % 60).getTime();
      const t = i / 77;
      const curve = t < 0.3 ? open + (low - open) * (t / 0.3) : t < 0.7 ? low + (high - low) * ((t - 0.3) / 0.4) : high + (close - high) * ((t - 0.7) / 0.3);
      const wobble = ((hashString(`${date}:${i}`) % 9) - 4) * 0.03;
      const barClose = Number((curve + wobble).toFixed(2));
      const barOpen = i === 0 ? open : bars[bars.length - 1].close;
      bars.push({
        time,
        date,
        open: barOpen,
        high: Number(Math.max(barOpen, barClose, Math.min(high, Math.max(barOpen, barClose) + 0.08)).toFixed(2)),
        low: Number(Math.min(barOpen, barClose, Math.max(low, Math.min(barOpen, barClose) - 0.08)).toFixed(2)),
        close: barClose,
        volume: Math.round(180000 + (hashString(`${ticker}:${date}:${i}`) % 220000)),
      });
    }
    price = close;
  }
  return bars;
}

function sampleChain(spot: number, now: Date): OptionChainInput {
  const expirationDate = new Date(now.getTime() + 2 * 86400000);
  const expiration = sessionDateEt(expirationDate.getTime());
  const [year, month, day] = expiration.split('-').map(Number);
  const expirationMs = instantAtZone(NEW_YORK_ZONE, year, month, day, 16, 0).getTime();
  const contracts: OptionContract[] = [];
  const base = Math.round(spot);
  for (let strike = base - 20; strike <= base + 20; strike += 1) {
    const distance = Math.abs(strike - spot);
    const iv = 0.12 + distance * 0.002;
    const callOi = Math.round(8000 / (1 + distance) + (strike === base + 5 ? 18000 : 0));
    const putOi = Math.round(7600 / (1 + distance) + (strike === base - 5 ? 17000 : 0));
    contracts.push({ expiration, expirationMs, strike, type: 'call', iv, openInterest: callOi });
    contracts.push({ expiration, expirationMs, strike, type: 'put', iv, openInterest: putOi });
  }
  return { contracts, rate: 0.04, dividendYield: 0.012, fetchedAt: now.toISOString(), spot };
}

function sampleBriefing(now: Date): MarketBriefing {
  return {
    updatedAt: now.toISOString(),
    fomc: [
      {
        startDate: '2027-01-27',
        decisionDate: '2027-01-28',
        label: 'January 27–28',
        hasSep: false,
        hasPressConference: true,
        timePt: '11:00 AM PT',
        url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
      },
    ],
    nextFomcDate: '2027-01-28',
    speeches: [
      {
        speaker: 'Powell',
        title: 'Economic outlook',
        date: '2026-12-18',
        timePt: '10:00 AM PT',
        scheduled: false,
        link: 'https://www.federalreserve.gov/newsevents/speech.htm',
      },
    ],
    releases: [
      {
        title: 'Initial Jobless Claims',
        date: '2026-12-24',
        timePt: '5:30 AM PT',
        impact: 'Medium',
        forecast: '220K',
        previous: '224K',
        today: false,
      },
    ],
    headlines: [
      {
        title: 'Stocks hold near highs as traders weigh the next Fed meeting',
        source: 'Sample briefing',
        publishedAt: now.toISOString(),
        timePt: '',
        link: 'https://www.federalreserve.gov/',
      },
    ],
    banner: null,
    sources: ['Sample data for first paint before the Alpaca backfill'],
  };
}

export async function buildSampleReport(ticker = 'SPY', now = new Date()): Promise<SpyArchive> {
  const bars5m = synthesizeFiveMinuteArchive(ticker, 90, now);
  const bars10m = aggregateTenMinuteBars(bars5m);
  const daily = aggregateDailySessions(bars5m);
  const last = bars5m[bars5m.length - 1]?.close ?? 670;
  return buildTickerReport({
    ticker,
    tickers: ['SPY', 'QQQ'],
    bars5m,
    bars10m,
    daily,
    now,
    dataSource: 'sample',
    optionChain: sampleChain(last, now),
    marketBriefing: sampleBriefing(now),
    vixClose: 14.8,
  });
}

export async function writeSampleReports(root = process.cwd(), now = new Date()): Promise<void> {
  const spy = await buildSampleReport('SPY', now);
  const qqq = await buildSampleReport('QQQ', now);
  const write = (path: string, value: unknown) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(value));
  };
  write(join(root, 'public', 'reports', 'latest.json'), spy);
  write(join(root, 'public', 'reports', 'SPY', 'latest.json'), spy);
  write(join(root, 'public', 'reports', 'QQQ', 'latest.json'), qqq);
  const forecast = spy.dailyAssessments[0]?.forecastDate ?? sessionDateEt(now.getTime());
  write(join(root, 'public', 'reports', 'SPY', `${forecast}.json`), spy);
  write(join(root, 'public', 'reports', 'QQQ', `${qqq.dailyAssessments[0]?.forecastDate ?? forecast}.json`), qqq);
  writeArchiveIndex(root, [
    {
      ticker: 'SPY',
      forecastDate: forecast,
      generatedAt: spy.generatedAt,
      direction: spy.dailyAssessments[0]?.direction ?? 'NEUTRAL',
      confidence: spy.dailyAssessments[0]?.confidence ?? 0,
      path: `reports/SPY/${forecast}.json`,
    },
    {
      ticker: 'QQQ',
      forecastDate: qqq.dailyAssessments[0]?.forecastDate ?? forecast,
      generatedAt: qqq.generatedAt,
      direction: qqq.dailyAssessments[0]?.direction ?? 'NEUTRAL',
      confidence: qqq.dailyAssessments[0]?.confidence ?? 0,
      path: `reports/QQQ/${qqq.dailyAssessments[0]?.forecastDate ?? forecast}.json`,
    },
  ]);
}
