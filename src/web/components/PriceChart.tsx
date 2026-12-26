import { useMemo, useRef, useState } from 'react';
import { optionChartLevels, type OptionsPositioning } from '../../analysis/greeks';
import { formatLevelPrice } from '../../analysis/levels';
import type { IntradayBar, KeyLevel } from '../../types/trading';
import { separateLabelYs } from '../../utils/chartLayout';
import { formatDisplayDate, formatEtTime } from '../../utils/dates';
import { aggregateIntraday, latestSessionBars } from '../../utils/intraday';
import { useWidth } from '../useWidth';

export function PriceChart({
  ticker,
  bars,
  levels,
  lastPrice,
  options,
}: {
  ticker: string;
  bars: IntradayBar[];
  levels: KeyLevel[];
  lastPrice: number;
  options?: OptionsPositioning | null;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useWidth(boxRef, 720);
  const [timeframe, setTimeframe] = useState<5 | 10>(5);
  const session = useMemo(() => latestSessionBars(bars), [bars]);
  const visible = useMemo(() => (timeframe === 10 ? aggregateIntraday(session, 10) : session).slice(-160), [session, timeframe]);
  const above = levels.filter((level) => level.price > lastPrice);
  const below = levels.filter((level) => level.price < lastPrice);

  if (visible.length === 0 || !Number.isFinite(lastPrice)) {
    return (
      <section className="card">
        <h2>{ticker} chart</h2>
        <p className="muted">Intraday bars are not in this report yet.</p>
      </section>
    );
  }

  const height = Math.max(340, Math.min(460, Math.round(width * 0.72)));
  const compact = width < 520;
  const keyMarkers = levels.map((level) => ({
    id: level.id,
    price: level.price,
    text: level.label
      ? `${formatLevelPrice(level.price)} ${compact ? level.label.split('/')[0] : level.label}`
      : formatLevelPrice(level.price),
    color: level.price > lastPrice ? '#FCA5A5' : '#86EFAC',
  }));
  const optionMarkers = optionChartLevels(options ?? null).map((level) => ({
    id: level.id,
    price: level.price,
    text: `${level.price.toFixed(0)} ${level.label}`,
    color: level.color,
  }));
  const longestLabel = Math.max(
    12,
    ...keyMarkers.map((marker) => marker.text.length),
    ...optionMarkers.map((marker) => marker.text.length)
  );
  const fontSize = width < 520 ? 10 : 10;
  const gutter = Math.min(width * 0.5, Math.max(112, longestLabel * (fontSize * 0.62) + 16));
  const padLeft = 8;
  const padTop = 16;
  const padBottom = 24;
  const plotW = Math.max(80, width - padLeft - gutter);
  const plotH = height - padTop - padBottom;
  const prices = [...visible.flatMap((bar) => [bar.high, bar.low]), ...keyMarkers.map((marker) => marker.price), lastPrice];
  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  const rawSpan = Math.max(0.2, rawMax - rawMin);
  const minPrice = rawMin - rawSpan * 0.08;
  const maxPrice = rawMax + rawSpan * 0.08;
  const span = Math.max(0.2, maxPrice - minPrice);
  const yForPrice = (price: number) => padTop + ((maxPrice - price) / span) * plotH;
  const insideOptions = optionMarkers.filter((marker) => marker.price >= minPrice && marker.price <= maxPrice);
  const pinnedHigh = optionMarkers.filter((marker) => marker.price > maxPrice);
  const pinnedLow = optionMarkers.filter((marker) => marker.price < minPrice);
  const levelMarkers = [...keyMarkers, ...insideOptions];
  const labelYs = separateLabelYs(
    levelMarkers.map((marker) => yForPrice(marker.price)),
    15,
    padTop + 12 + pinnedHigh.length * 15,
    height - padBottom - 4 - pinnedLow.length * 15
  );
  const lastY = yForPrice(lastPrice);
  const stepX = plotW / visible.length;
  const candleW = Math.max(1.6, Math.min(7, stepX * 0.62));

  return (
    <section className="card">
      <div className="row">
        <div>
          <h2>
            {ticker} {timeframe}-minute · {formatDisplayDate(visible[visible.length - 1].date)}
          </h2>
          <p className="muted">
            {above.length} above · {below.length} below
            {options ? ' · CALL / PUT / FLIP' : ''}
          </p>
        </div>
        <div className="toggle">
          {([5, 10] as const).map((option) => (
            <button key={option} className={timeframe === option ? 'active' : ''} onClick={() => setTimeframe(option)}>
              {option}m
            </button>
          ))}
        </div>
      </div>
      <div ref={boxRef} className="chart-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`${ticker} price chart`}>
          <line x1={padLeft} y1={lastY} x2={padLeft + plotW} y2={lastY} stroke="#7DD3FC" strokeWidth={1.5} />
          <rect x={padLeft + 2} y={Math.max(padTop, lastY - 18)} width={78} height={14} rx={3} fill="#0B1120" stroke="#7DD3FC" strokeOpacity={0.7} />
          <text x={padLeft + 6} y={Math.max(padTop + 11, lastY - 7)} fontSize={fontSize} fill="#7DD3FC" fontWeight={700}>
            {`${lastPrice.toFixed(2)} LAST`}
          </text>
          {levelMarkers.map((marker, index) => {
            const y = yForPrice(marker.price);
            const labelY = labelYs[index];
            return (
              <g key={marker.id}>
                <line x1={padLeft} y1={y} x2={padLeft + plotW} y2={y} stroke={marker.color} strokeWidth={1} strokeDasharray="4,3" />
                {Math.abs(labelY - y) > 6 ? (
                  <line x1={padLeft + plotW} y1={y} x2={padLeft + plotW + 6} y2={labelY - 3} stroke={marker.color} strokeWidth={0.8} />
                ) : null}
                <text x={width - 6} y={labelY} fontSize={fontSize} fill={marker.color} fontWeight={700} textAnchor="end">
                  {marker.text}
                </text>
              </g>
            );
          })}
          {pinnedHigh.map((marker, index) => (
            <text key={marker.id} x={width - 6} y={padTop + 12 + index * 15} fontSize={fontSize} fill={marker.color} fontWeight={700} textAnchor="end">
              {marker.text}
            </text>
          ))}
          {pinnedLow.map((marker, index) => (
            <text
              key={marker.id}
              x={width - 6}
              y={height - padBottom - 2 - (pinnedLow.length - 1 - index) * 15}
              fontSize={fontSize}
              fill={marker.color}
              fontWeight={700}
              textAnchor="end"
            >
              {marker.text}
            </text>
          ))}
          {visible.map((bar, index) => {
            const xCenter = padLeft + index * stepX + stepX / 2;
            const up = bar.close >= bar.open;
            const color = up ? '#22C55E' : '#EF4444';
            const bodyTop = Math.min(yForPrice(bar.open), yForPrice(bar.close));
            const bodyHeight = Math.max(1.2, Math.abs(yForPrice(bar.close) - yForPrice(bar.open)));
            return (
              <g key={bar.time}>
                <line x1={xCenter} y1={yForPrice(bar.high)} x2={xCenter} y2={yForPrice(bar.low)} stroke={color} strokeWidth={1} />
                <rect x={xCenter - candleW / 2} y={bodyTop} width={candleW} height={bodyHeight} fill={color} />
              </g>
            );
          })}
          <text x={padLeft} y={height - 6} fontSize={fontSize} fill="#94A3B8">
            {formatEtTime(visible[0].time)}
          </text>
          <text x={padLeft + plotW - 40} y={height - 6} fontSize={fontSize} fill="#94A3B8">
            {formatEtTime(visible[visible.length - 1].time)}
          </text>
        </svg>
      </div>
    </section>
  );
}
