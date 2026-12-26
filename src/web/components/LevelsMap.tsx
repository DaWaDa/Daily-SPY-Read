import { useMemo, useRef, useState } from 'react';
import { buildLevelsMap, layoutMapLevels, type MapRole } from '../../analysis/levelsMap';
import type { Candle, IntradayBar } from '../../types/trading';
import { useWidth } from '../useWidth';

const ROLE_COLOR: Record<MapRole, string> = {
  resistance: '#FB7185',
  support: '#4ADE80',
  open: '#F59E0B',
  pivot: '#94A3B8',
};

export function LevelsMap({
  ticker,
  daily,
  intraday,
  sessionDate,
  vixClose,
}: {
  ticker: string;
  daily: Candle[];
  intraday: IntradayBar[];
  sessionDate: string;
  vixClose?: number | null;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useWidth(boxRef, 720);
  const [openId, setOpenId] = useState<string | null>(null);
  const levels = useMemo(() => buildLevelsMap({ daily, intraday, sessionDate, vixClose }), [daily, intraday, sessionDate, vixClose]);
  const height = Math.max(320, levels.length * 48 + 28);
  const placed = useMemo(() => layoutMapLevels(levels, height, 44), [levels, height]);
  if (placed.length === 0) return null;

  return (
    <section className="card">
      <h2>Levels map</h2>
      <p className="muted">
        Prior-day marks, the 10-day range, and price zones that stopped {ticker} at least twice in the last ~3 months.
      </p>
      <div ref={boxRef} className="plot" style={{ position: 'relative', height, marginTop: 12 }}>
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
          {placed.map((level) => (
            <g key={level.id}>
              <line
                x1={8}
                y1={level.lineY}
                x2={58}
                y2={level.lineY}
                stroke={ROLE_COLOR[level.role]}
                strokeWidth={level.role === 'open' ? 2.5 : 2}
                strokeDasharray={level.dashed ? '3 3' : undefined}
              />
              {Math.abs(level.labelY - level.lineY) > 6 ? (
                <line x1={58} y1={level.lineY} x2={74} y2={level.labelY} stroke="#334155" strokeWidth={1} />
              ) : null}
            </g>
          ))}
        </svg>
        {placed.map((level) => {
          const expanded = openId === level.id;
          return (
            <button
              key={level.id}
              onClick={() => setOpenId(expanded ? null : level.id)}
              style={{
                position: 'absolute',
                left: 80,
                right: 0,
                top: level.labelY - 18,
                background: 'none',
                border: 0,
                color: 'inherit',
                textAlign: 'left',
                cursor: 'pointer',
                padding: 0,
                minHeight: 44,
              }}
            >
              <div>
                <strong style={{ color: ROLE_COLOR[level.role] }}>{level.price.toFixed(2)} </strong>
                <strong>{level.name}</strong>
              </div>
              <div className="muted">{level.detail}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
