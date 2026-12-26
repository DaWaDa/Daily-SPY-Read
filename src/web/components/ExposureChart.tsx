import { useEffect, useMemo, useRef, useState } from 'react';
import { useWidth } from '../useWidth';
import { formatExposure, type StrikeExposure } from '../../analysis/greeks';
import {
  axisMoney,
  chartSides,
  exposureDomain,
  exposurePlot,
  formatCount,
  formatRange,
  indexAtY,
  labeledStrikes,
  nearestStrikeIndex,
  RANGE_CHOICES,
  rowCenterY,
  splitBar,
  strikesInRange,
  xFor,
  yForPrice,
} from '../exposureChart';

export function ExposureChart({
  title,
  side,
  rows,
  spot,
  flip,
  callWall,
  putWall,
}: {
  title: string;
  side: 'gex' | 'dex';
  rows: StrikeExposure[];
  spot: number;
  flip: number | null;
  callWall: number | null;
  putWall: number | null;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useWidth(boxRef, 680);
  const [range, setRange] = useState(0.08);
  const visible = useMemo(() => strikesInRange(rows, spot, range), [rows, spot, range]);
  const strikes = visible.map((row) => row.strike);
  const [selected, setSelected] = useState(0);
  useEffect(() => {
    setSelected(nearestStrikeIndex(strikes, spot));
  }, [range, spot, rows]);

  const rowHeight = width < 520 ? 6 : 5;
  const sides = visible.map((row) => chartSides(side === 'gex' ? row.callGex : row.callDex, side === 'gex' ? row.putGex : row.putDex));
  const domain = exposureDomain(sides);
  const plot = exposurePlot(visible.length, width, rowHeight, domain);
  const active = visible[selected] ?? null;
  const activeSide = sides[selected] ?? null;
  const labelSet = new Set(labeledStrikes(strikes));
  const zero = xFor(plot, 0);
  const kind = side === 'gex' ? 'GEX' : 'DEX';
  const levels = [
    { id: 'spot', price: spot, color: '#38BDF8' },
    flip === null ? null : { id: 'flip', price: flip, color: '#FB923C' },
    callWall === null ? null : { id: 'call', price: callWall, color: '#4ADE80' },
    putWall === null ? null : { id: 'put', price: putWall, color: '#F87171' },
  ].filter((level): level is { id: string; price: number; color: string } => level !== null);

  return (
    <section className="card" ref={boxRef}>
      <div className="row">
        <h2>{title}</h2>
        <div className="toggle">
          {RANGE_CHOICES.map((choice) => (
            <button key={choice} className={choice === range ? 'active' : ''} onClick={() => setRange(choice)}>
              {formatRange(choice)}
            </button>
          ))}
        </div>
      </div>
      {active && activeSide ? (
        <p className="muted">
          Strike {active.strike.toFixed(0)} · Call {kind} {formatExposure(activeSide.call)} · Put {kind}{' '}
          {formatExposure(activeSide.put)} · Net {formatExposure(activeSide.net)} · OI {formatCount(active.callOi)} C ·{' '}
          {formatCount(active.putOi)} P
        </p>
      ) : (
        <p className="muted">No strikes in this window.</p>
      )}
      {visible.length > 0 ? (
        <div className="chart-wrap">
        <svg
          width={width}
          height={plot.height}
          viewBox={`0 0 ${width} ${plot.height}`}
          onMouseMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const y = ((event.clientY - bounds.top) / bounds.height) * plot.height;
            const index = indexAtY(y, plot, visible.length);
            if (index !== null) setSelected(index);
          }}
        >
          {domain.ticks.map((tick) => (
            <line key={`grid-${tick}`} x1={xFor(plot, tick)} y1={plot.padTop} x2={xFor(plot, tick)} y2={plot.height - plot.padBottom} stroke="#1F2937" />
          ))}
          <line x1={zero} y1={plot.padTop} x2={zero} y2={plot.height - plot.padBottom} stroke="#64748B" />
          {levels.map((level) => {
            const y = yForPrice(plot, strikes, level.price);
            if (y === null) return null;
            return <line key={level.id} x1={plot.plotLeft} y1={y} x2={width - 2} y2={y} stroke={level.color} strokeWidth={1.25} />;
          })}
          {visible.map((row, index) => {
            const y = rowCenterY(plot, index, visible.length);
            const sideValues = sides[index];
            const bar = splitBar(plot, y, sideValues.call, sideValues.put, sideValues.net);
            return (
              <g key={row.strike}>
                {index === selected ? (
                  <rect x={plot.plotLeft} y={y - plot.rowHeight / 2} width={plot.plotRight - plot.plotLeft} height={plot.rowHeight} fill="#172033" />
                ) : null}
                {bar.put.width > 0.4 ? <rect x={bar.put.x} y={bar.put.y} width={bar.put.width} height={bar.put.height} fill="#F87171" /> : null}
                {bar.call.width > 0.4 ? <rect x={bar.call.x} y={bar.call.y} width={bar.call.width} height={bar.call.height} fill="#4ADE80" /> : null}
                <circle cx={bar.dot.cx} cy={bar.dot.cy} r={Math.max(1.15, plot.rowHeight * 0.34)} fill="#F8FAFC" />
                {labelSet.has(row.strike) ? (
                  <text x={plot.plotLeft - 4} y={y + 3} fill={index === selected ? '#F8FAFC' : '#94A3B8'} fontSize={10} textAnchor="end">
                    {row.strike.toFixed(0)}
                  </text>
                ) : null}
              </g>
            );
          })}
          {domain.ticks.map((tick) => (
            <text key={`tick-${tick}`} x={xFor(plot, tick)} y={12} fill="#94A3B8" fontSize={10} textAnchor="middle">
              {axisMoney(tick)}
            </text>
          ))}
        </svg>
        </div>
      ) : null}
    </section>
  );
}
