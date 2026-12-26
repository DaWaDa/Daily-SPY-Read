import type { OptionChainInput, OptionsPositioning } from '../analysis/greeks';
import type { MarketBriefing } from '../news/marketBriefing';

export type { OptionChainInput, OptionsPositioning };

export interface Candle {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Intraday bar. `time` is unix milliseconds and `date` is the New York session date. */
export interface IntradayBar {
  time: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type LevelType = 'support' | 'resistance';

export interface KeyLevel {
  id: string;
  price: number;
  type: LevelType;
  touches: number;
  strength: number; // 1 - 100
  lastTouchedDate: string;
  /** PDH, PDL, PDC, PMH, PML, VWAP, ORH, ORL, or a combination when they share a price. */
  label?: string;
  /** Count of independent signals that agree at this price. */
  confluenceScore?: number;
  /** Share of historical tests that reversed, 0-100. */
  holdRate?: number | null;
  tests?: number;
}

export type PatternType =
  | 'Double Top'
  | 'Double Bottom'
  | 'Head and Shoulders'
  | 'Inverse Head and Shoulders'
  | 'Ascending Triangle'
  | 'Descending Triangle'
  | 'Bull Flag'
  | 'Bear Flag';

export type PatternBias = 'bullish' | 'bearish';

export interface DetectedPattern {
  id: string;
  type: PatternType;
  bias: PatternBias;
  startDate: string;
  endDate: string;
  confidence: number; // 0 - 100
  keyPrice: number;
  description: string;
}

export interface PatternFrequency {
  type: PatternType;
  count: number;
  bias: PatternBias;
  lastSeenDate: string;
}

export type DirectionBias = 'BULLISH' | 'BEARISH' | 'NEUTRAL';

export type ForecastResult = 'correct' | 'wrong' | 'pending';

export interface DailyAssessment {
  date: string; // session the forecast is based on (last closed candle)
  forecastDate: string; // next trading day this direction applies to
  closePrice: number;
  dailyChangePct: number;
  direction: DirectionBias;
  confidence: number; // 0 - 100
  summary: string;
  reasons: string[];
  activePatterns: PatternType[];
  nearestSupport: number | null;
  nearestResistance: number | null;
  isIncremental: boolean;
  result: ForecastResult;
  actualClose: number | null;
  actualChangePct: number | null;
}

export type DataSourceMode = 'alpaca' | 'yahoo' | 'simulated' | 'sample';

export interface IndicatorSnapshot {
  ema8_5m: number | null;
  ema21_5m: number | null;
  ema8_10m: number | null;
  ema21_10m: number | null;
  vwap: number | null;
  atr14: number | null;
  openingRangeHigh: number | null;
  openingRangeLow: number | null;
  trend5m: 'up' | 'down' | 'flat';
  trend10m: 'up' | 'down' | 'flat';
  aligned: boolean;
}

export interface HistoricalLevelStats {
  price: number;
  tests: number;
  holds: number;
  breaks: number;
  holdRate: number | null;
  followThroughRate: number | null;
}

export interface ConfluenceRow {
  ticker: string;
  date: string;
  price: number;
  sources: string;
  score: number;
}

export interface ArchiveIndexEntry {
  ticker: string;
  forecastDate: string;
  generatedAt: string;
  direction: DirectionBias;
  confidence: number;
  path: string;
}

export interface SpyArchive {
  version: number;
  symbol: string;
  tickers?: string[];
  dataSource: DataSourceMode;
  initializedAt: string;
  baselineStartDate: string;
  baselineEndDate: string;
  lastUpdatedDate: string;
  totalIncrementalUpdates: number;
  generatedAt: string;
  /** Last traded price the chart levels are measured from. */
  referencePrice: number;
  candles: Candle[];
  hourly: IntradayBar[];
  intraday5m: IntradayBar[];
  /** Exactly four levels above referencePrice and four below. */
  chartLevels: KeyLevel[];
  keyLevels: KeyLevel[];
  /** Compact chain used to recompute dealer exposure at the latest spot. */
  optionChain?: OptionChainInput | null;
  options?: OptionsPositioning | null;
  marketBriefing?: MarketBriefing | null;
  /** Latest daily CBOE VIX close from Yahoo. Absent when the fetch failed. */
  vixClose?: number | null;
  patterns: DetectedPattern[];
  patternFrequencies: PatternFrequency[];
  dailyAssessments: DailyAssessment[]; // newest first
  indicators?: IndicatorSnapshot | null;
  historicalStats?: HistoricalLevelStats[];
  archiveIndex?: ArchiveIndexEntry[];
}
