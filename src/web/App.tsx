import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { summarizeForecasts } from '../analysis/technicalAnalysis';
import type { ArchiveIndexEntry, DirectionBias, ForecastResult, SpyArchive } from '../types/trading';
import { formatDisplayDate, formatPacificStamp } from '../utils/dates';
import { LevelsMap } from './components/LevelsMap';
import { MarketNewsPanel } from './components/MarketNewsPanel';
import { OptionsPanel } from './components/OptionsPanel';
import { PriceChart } from './components/PriceChart';
import { ScenariosCard } from './components/ScenariosCard';
import { appUrl, readAppLocation, type AppTab } from './appUrl';
import { loadArchiveIndex, loadReport } from './loadReport';
import { mergeTickerTabs } from './tickerUrl';

type TabKey = AppTab;

const VIEW_TABS: Array<[TabKey, string]> = [
  ['report', 'Report'],
  ['scenarios', 'Scenarios & Triggers'],
  ['patterns', 'Patterns'],
  ['levels', 'Key Levels'],
  ['news', 'News'],
  ['archive', 'Archive'],
];

function directionColor(direction: DirectionBias): string {
  if (direction === 'BULLISH') return '#22C55E';
  if (direction === 'BEARISH') return '#EF4444';
  return '#F59E0B';
}

function resultLabel(result: ForecastResult): string {
  if (result === 'correct') return 'CORRECT';
  if (result === 'wrong') return 'WRONG';
  return 'PENDING';
}

function readInitialLocation() {
  if (typeof window === 'undefined') return { ticker: 'SPY', tab: 'report' as TabKey };
  return readAppLocation(window.location);
}

export function App() {
  const initial = readInitialLocation();
  const [ticker, setTicker] = useState(initial.ticker);
  const [dated, setDated] = useState<string | undefined>(undefined);
  const [report, setReport] = useState<SpyArchive | null>(null);
  const [index, setIndex] = useState<ArchiveIndexEntry[]>([]);
  const [tab, setTab] = useState<TabKey>(initial.tab);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [sample, setSample] = useState(false);
  const viewTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [loaded, archive] = await Promise.all([loadReport(ticker, dated), loadArchiveIndex()]);
      setReport(loaded.report);
      setMessage(loaded.message);
      setSample(loaded.source === 'sample');
      setIndex(archive);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load the report.');
    } finally {
      setLoading(false);
    }
  }, [ticker, dated]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const writeLocation = useCallback((nextTicker: string, nextTab: TabKey, mode: 'push' | 'replace') => {
    const url = appUrl(window.location.pathname, nextTicker, nextTab, window.location.search);
    if (`${window.location.pathname}${window.location.search}` === url && !window.location.hash) return;
    if (mode === 'push') window.history.pushState({}, '', url);
    else window.history.replaceState({}, '', url);
  }, []);

  useEffect(() => {
    const next = readAppLocation(window.location);
    writeLocation(next.ticker, next.tab, 'replace');
  }, [writeLocation]);

  useEffect(() => {
    const syncFromUrl = () => {
      const next = readAppLocation(window.location);
      setTicker((current) => (current === next.ticker ? current : next.ticker));
      setTab((current) => (current === next.tab ? current : next.tab));
      setDated(undefined);
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, []);

  const selectTicker = (next: string) => {
    setDated(undefined);
    setTicker(next);
    writeLocation(next, tab, 'push');
  };

  const selectTab = (next: TabKey) => {
    setTab(next);
    writeLocation(ticker, next, 'push');
  };

  const onViewTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = VIEW_TABS.length - 1;
    let nextIndex = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = index === 0 ? last : index - 1;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = last;
    else return;
    event.preventDefault();
    const next = VIEW_TABS[nextIndex]?.[0];
    if (!next) return;
    selectTab(next);
    viewTabRefs.current[nextIndex]?.focus();
  };

  const tickers = useMemo(() => mergeTickerTabs([...(report?.tickers ?? []), ticker]), [report, ticker]);

  if (!report) {
    return (
      <div className="loading">
        <div>
          <h1>{loading ? 'Loading the daily read…' : 'The report could not be loaded.'}</h1>
          <p className="muted">{message ?? 'Fetching the published snapshot.'}</p>
          {!loading ? (
            <button className="btn primary" type="button" onClick={() => void refresh()}>
              Try again
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const latest = report.dailyAssessments[0];
  const previousClose = report.candles.length > 1 ? report.candles[report.candles.length - 2]?.close : null;
  const movePct =
    previousClose && previousClose > 0
      ? ((report.referencePrice - previousClose) / previousClose) * 100
      : latest.dailyChangePct;
  const record = summarizeForecasts(report.dailyAssessments);
  const topPattern = report.patternFrequencies[0];
  const tickerArchive = index.filter((entry) => entry.ticker === ticker);

  return (
    <div className="app">
      <header className="header">
        <div className="header-top">
          <div>
            <div className="eyebrow">DAILY TRADE REPORT</div>
            <h1 className="title">{report.symbol}</h1>
            <div className="price-row">
              <span className="price">${report.referencePrice.toFixed(2)}</span>
              <span style={{ color: movePct >= 0 ? '#22C55E' : '#EF4444', fontWeight: 700 }}>
                {movePct >= 0 ? '+' : ''}
                {movePct.toFixed(2)}%
              </span>
            </div>
          </div>
          <button className="btn primary" type="button" onClick={() => void refresh()}>
            Refresh
          </button>
        </div>
        <nav className="ticker-tabs" aria-label="Ticker">
          {tickers.map((item) => (
            <button
              key={item}
              type="button"
              className={`ticker-tab ${item === ticker ? 'active' : ''}`}
              aria-current={item === ticker ? 'page' : undefined}
              onClick={() => selectTicker(item)}
            >
              {item}
            </button>
          ))}
        </nav>
        <div className="view-tabs" role="tablist" aria-label="Report views">
          {VIEW_TABS.map(([key, label], index) => (
            <button
              key={key}
              ref={(node) => {
                viewTabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`view-tab-${key}`}
              className={`view-tab ${tab === key ? 'active' : ''}`}
              aria-selected={tab === key}
              aria-controls={`view-panel-${key}`}
              tabIndex={tab === key ? 0 : -1}
              onClick={() => selectTab(key)}
              onKeyDown={(event) => onViewTabKeyDown(event, index)}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {message ? <div className={`banner ${sample ? 'sample' : ''}`}>{message}</div> : null}

      <main className="main">
        {tab === 'report' && latest ? (
          <div role="tabpanel" id="view-panel-report" aria-labelledby="view-tab-report">
            {report.marketBriefing?.banner ? <div className="alert">{report.marketBriefing.banner}</div> : null}
            <section className={`card signal ${latest.direction}`}>
              <div className="row">
                <span className="muted">PREDICTION FOR</span>
                <strong>{formatDisplayDate(latest.forecastDate)}</strong>
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                <div className="direction" style={{ color: directionColor(latest.direction) }}>
                  {latest.direction}
                </div>
                <div className="pill">{latest.confidence}% confidence</div>
              </div>
              <p className="muted">Based on the {formatDisplayDate(latest.date)} close. Data as of {formatPacificStamp(report.generatedAt)}</p>
              <p>{latest.summary}</p>
            </section>

            <PriceChart ticker={report.symbol} bars={report.intraday5m} levels={report.chartLevels} lastPrice={report.referencePrice} options={report.options} />
            <OptionsPanel positioning={report.options} ticker={report.symbol} />

            <div className="stats">
              <div className="stat">
                <div className="label">Nearest Support</div>
                <div className="value" style={{ color: '#22C55E' }}>
                  {latest.nearestSupport ? `$${latest.nearestSupport.toFixed(2)}` : '—'}
                </div>
              </div>
              <div className="stat">
                <div className="label">Nearest Resistance</div>
                <div className="value" style={{ color: '#EF4444' }}>
                  {latest.nearestResistance ? `$${latest.nearestResistance.toFixed(2)}` : '—'}
                </div>
              </div>
              <div className="stat">
                <div className="label">Most Common Pattern</div>
                <div className="value">{topPattern ? `${topPattern.type} (${topPattern.count}x)` : 'None yet'}</div>
              </div>
            </div>

            {report.indicators ? (
              <section className="card">
                <h2>Intraday structure</h2>
                <p className="muted">
                  5m EMA 8/21 {report.indicators.ema8_5m?.toFixed(2) ?? '—'} / {report.indicators.ema21_5m?.toFixed(2) ?? '—'} ({report.indicators.trend5m}
                  ) · 10m EMA 8/21 {report.indicators.ema8_10m?.toFixed(2) ?? '—'} / {report.indicators.ema21_10m?.toFixed(2) ?? '—'} (
                  {report.indicators.trend10m}) · VWAP {report.indicators.vwap?.toFixed(2) ?? '—'} · ATR {report.indicators.atr14?.toFixed(2) ?? '—'} ·
                  Opening range {report.indicators.openingRangeLow?.toFixed(2) ?? '—'}–{report.indicators.openingRangeHigh?.toFixed(2) ?? '—'}
                </p>
              </section>
            ) : null}

            <LevelsMap
              ticker={report.symbol}
              daily={report.candles}
              intraday={report.intraday5m.length > 0 ? report.intraday5m : report.hourly}
              sessionDate={latest.forecastDate}
              vixClose={report.vixClose}
            />

            <section className="card">
              <h2>Next-session forecast</h2>
              {latest.reasons.map((reason) => (
                <p key={reason} className="muted">
                  • {reason}
                </p>
              ))}
            </section>
          </div>
        ) : null}

        {tab === 'scenarios' ? (
          <div role="tabpanel" id="view-panel-scenarios" aria-labelledby="view-tab-scenarios">
            {latest ? (
              <ScenariosCard
                daily={report.candles}
                intraday={report.intraday5m}
                sessionDate={latest.forecastDate}
                direction={latest.direction}
                confidence={latest.confidence}
                releases={report.marketBriefing?.releases}
                fomcDecisionDates={report.marketBriefing?.fomc.map((meeting) => meeting.decisionDate)}
                vixClose={report.vixClose}
              />
            ) : (
              <section className="card">
                <h2>Scenarios and triggers</h2>
                <p className="muted">No {report.symbol} scenarios are available for this snapshot.</p>
              </section>
            )}
          </div>
        ) : null}

        {tab === 'patterns' ? (
          <div role="tabpanel" id="view-panel-patterns" aria-labelledby="view-tab-patterns">
            <section className="card">
              <h2>Most frequent chart patterns</h2>
              <p className="muted">Ranked across the archived 1-year baseline ({report.candles.length} sessions).</p>
              {report.patternFrequencies.length === 0 ? (
                <p className="muted">No classic chart patterns detected yet.</p>
              ) : (
                report.patternFrequencies.map((item) => (
                  <div key={item.type} className="list-item">
                    <strong>{item.type}</strong>
                    <span style={{ color: item.bias === 'bullish' ? '#22C55E' : '#EF4444' }}>
                      {item.count}x ({item.bias})
                    </span>
                  </div>
                ))
              )}
            </section>
            <section className="card">
              <h2>Detected pattern history ({report.patterns.length})</h2>
              {report.patterns.slice(0, 15).map((pattern) => (
                <div key={pattern.id} className="list-item">
                  <div>
                    <strong>{pattern.type}</strong>
                    <div className="muted">
                      {pattern.startDate} → {pattern.endDate} · ${pattern.keyPrice.toFixed(2)}
                    </div>
                    <div className="muted">{pattern.description}</div>
                  </div>
                  <span>
                    {pattern.bias.toUpperCase()} · {pattern.confidence}%
                  </span>
                </div>
              ))}
            </section>
          </div>
        ) : null}

        {tab === 'news' ? (
          <div role="tabpanel" id="view-panel-news" aria-labelledby="view-tab-news">
            <MarketNewsPanel briefing={report.marketBriefing} />
          </div>
        ) : null}

        {tab === 'levels' ? (
          <div role="tabpanel" id="view-panel-levels" aria-labelledby="view-tab-levels">
            <section className="card">
              <h2>{report.symbol} key support and resistance</h2>
              <p className="muted">
                Four levels above and four below last ${report.referencePrice.toFixed(2)}, scored from the 1-year 5-minute and 10-minute archive.
              </p>
              {report.chartLevels.map((level) => {
                const distPct = ((level.price - report.referencePrice) / report.referencePrice) * 100;
                return (
                  <div key={level.id} className="level-row">
                    <div>
                      <strong>
                        ${level.price.toFixed(2)}
                        {level.label ? `  ${level.label}` : ''}
                      </strong>
                      <div className="muted">
                        {level.touches} touches · confluence {level.confluenceScore ?? '—'}
                        {level.holdRate !== null && level.holdRate !== undefined ? ` · held ${level.holdRate}% of ${level.tests ?? 0} tests` : ''}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: level.price > report.referencePrice ? '#EF4444' : '#22C55E', fontWeight: 800 }}>
                        {level.price > report.referencePrice ? 'ABOVE' : 'BELOW'}
                      </div>
                      <div className="muted">
                        {distPct >= 0 ? '+' : ''}
                        {distPct.toFixed(2)}%
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
        ) : null}

        {tab === 'archive' ? (
          <div role="tabpanel" id="view-panel-archive" aria-labelledby="view-tab-archive">
            <section className="card">
              <h2>Archive status</h2>
              <p className="muted">
                Baseline {report.baselineStartDate} → {report.baselineEndDate}. Last session {report.lastUpdatedDate}. {report.candles.length} daily
                sessions from the persistent 5-minute archive.
              </p>
            </section>
            <section className="card">
              <h2>Prediction record</h2>
              <p className="muted">A move under 0.20% counts as flat, so only a Neutral call is correct.</p>
              <div className="stats">
                <div className="stat">
                  <div className="label">Correct</div>
                  <div className="value" style={{ color: '#22C55E' }}>
                    {record.correct}
                  </div>
                </div>
                <div className="stat">
                  <div className="label">Wrong</div>
                  <div className="value" style={{ color: '#EF4444' }}>
                    {record.wrong}
                  </div>
                </div>
                <div className="stat">
                  <div className="label">Accuracy</div>
                  <div className="value">{record.accuracy === null ? '—' : `${record.accuracy}%`}</div>
                </div>
              </div>
            </section>
            <section className="card">
              <h2>Archived reports</h2>
              {tickerArchive.length === 0 ? (
                <p className="muted">No dated archive files yet.</p>
              ) : (
                tickerArchive.map((entry) => (
                  <button
                    key={`${entry.ticker}-${entry.forecastDate}-${entry.generatedAt}`}
                    className="list-item"
                    type="button"
                    style={{ width: '100%', background: 'none', border: 0, color: 'inherit', cursor: 'pointer', textAlign: 'left' }}
                    onClick={() => {
                      setDated(entry.forecastDate);
                      selectTab('report');
                    }}
                  >
                    <div>
                      <strong>
                        {entry.ticker} · {formatDisplayDate(entry.forecastDate)}
                      </strong>
                      <div className="muted">{formatPacificStamp(entry.generatedAt)}</div>
                    </div>
                    <span>
                      {entry.direction} · {entry.confidence}%
                    </span>
                  </button>
                ))
              )}
            </section>
            <section className="card">
              <h2>Daily assessments ({report.dailyAssessments.length})</h2>
              {report.dailyAssessments.map((item) => (
                <div key={`${item.date}-${item.forecastDate}`} className="list-item">
                  <div>
                    <strong>Forecast {formatDisplayDate(item.forecastDate)}</strong>
                    <div className="muted">
                      Called {item.direction} ({item.confidence}%) from {formatDisplayDate(item.date)} close ${item.closePrice.toFixed(2)}
                    </div>
                    <div className="muted">
                      {item.result === 'pending' || item.actualClose === null
                        ? 'Waiting for that session to close.'
                        : `Closed $${item.actualClose.toFixed(2)} (${(item.actualChangePct ?? 0) >= 0 ? '+' : ''}${(item.actualChangePct ?? 0).toFixed(2)}%).`}
                    </div>
                  </div>
                  <span>{resultLabel(item.result)}</span>
                </div>
              ))}
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}
