import { useMemo } from 'react';
import { buildScenarioCard } from '../../analysis/scenarios';
import type { Candle, DirectionBias, IntradayBar } from '../../types/trading';

const RULE: Record<'bull' | 'chop' | 'bear', string> = {
  bull: '#4ADE80',
  chop: '#F59E0B',
  bear: '#FB7185',
};

export function ScenariosCard({
  daily,
  intraday,
  sessionDate,
  direction,
  confidence,
  releases,
  fomcDecisionDates,
  vixClose,
}: {
  daily: Candle[];
  intraday: IntradayBar[];
  sessionDate: string;
  direction: DirectionBias;
  confidence: number;
  releases?: Array<{ title: string; date: string; timePt: string }>;
  fomcDecisionDates?: string[];
  vixClose?: number | null;
}) {
  const card = useMemo(
    () =>
      buildScenarioCard({
        daily,
        intraday,
        sessionDate,
        direction,
        confidence,
        releases,
        fomcDecisionDates,
        vixClose,
      }),
    [daily, intraday, sessionDate, direction, confidence, releases, fomcDecisionDates, vixClose]
  );
  if (!card) {
    return (
      <section className="card">
        <h2>Scenarios and triggers</h2>
        <p className="muted">Scenarios and triggers are not available for this session yet.</p>
      </section>
    );
  }
  return (
    <section className="card">
      <h2>Scenarios and triggers</h2>
      <p className="muted">{card.subtitle}</p>
      {card.paths.map((path) => (
        <div key={path.id} style={{ marginTop: 14 }}>
          <div style={{ height: 3, borderRadius: 2, background: RULE[path.id], marginBottom: 8 }} />
          <strong>
            {path.label} · {path.probability}%
          </strong>
          <p className="muted">Trigger: {path.trigger}</p>
          <p className="muted">Targets: {path.targets}</p>
          {path.note ? <p className="muted">Note: {path.note}</p> : null}
        </div>
      ))}
    </section>
  );
}
