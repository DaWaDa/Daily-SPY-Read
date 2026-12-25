import { formatDisplayDate, formatPacificStamp } from '../../utils/dates';
import type { MarketBriefing } from '../../news/marketBriefing';

export function MarketNewsPanel({ briefing }: { briefing: MarketBriefing | null | undefined }) {
  if (!briefing) {
    return (
      <section className="card">
        <h2>Market news</h2>
        <p className="muted">This snapshot does not include the news briefing yet.</p>
      </section>
    );
  }
  const next = briefing.fomc[0];
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <p className="muted">Updated {formatPacificStamp(briefing.updatedAt)}</p>
      <section className="card">
        <h2>Upcoming Fed</h2>
        {next ? (
          <>
            <p className="eyebrow">NEXT FOMC</p>
            <h3>{next.label}</h3>
            <p className="muted">
              Decision {formatDisplayDate(next.decisionDate)} · {next.hasSep ? 'SEP' : 'No SEP'} ·{' '}
              {next.hasPressConference ? 'press conference' : 'no press conference'} · {next.timePt}
            </p>
          </>
        ) : (
          <p className="muted">No upcoming FOMC date was found.</p>
        )}
        {briefing.fomc.slice(1).map((meeting) => (
          <div key={meeting.decisionDate} className="list-item">
            <div>
              <strong>{meeting.label}</strong>
              <div className="muted">{meeting.timePt}</div>
            </div>
          </div>
        ))}
        <h3 style={{ marginTop: 12 }}>Speeches</h3>
        {briefing.speeches.length === 0 ? (
          <p className="muted">No speeches on this week's calendar.</p>
        ) : (
          briefing.speeches.map((speech) => (
            <div key={`${speech.date}-${speech.title}`} className="list-item">
              <div>
                <a href={speech.link} target="_blank" rel="noreferrer">
                  {speech.speaker}
                  {speech.scheduled ? '' : ' · recent'}
                </a>
                <div className="muted">{speech.title}</div>
                <div className="muted">
                  {speech.date} · {speech.timePt || 'time posted'}
                </div>
              </div>
            </div>
          ))
        )}
      </section>
      <section className="card">
        <h2>This week's releases</h2>
        <p className="muted">Times are Pacific. CPI, jobs, inflation, GDP, and claims are included.</p>
        {briefing.releases.length === 0 ? (
          <p className="muted">No key U.S. releases on this week's calendar.</p>
        ) : (
          briefing.releases.map((release) => (
            <div key={`${release.date}-${release.title}`} className="list-item">
              <div>
                <strong>
                  {release.today ? 'Today · ' : ''}
                  {release.title}
                </strong>
                <div className="muted">
                  {release.date} · {release.timePt} · {release.impact}
                  {release.forecast ? ` · fc ${release.forecast}` : ''}
                  {release.previous ? ` · prev ${release.previous}` : ''}
                </div>
              </div>
            </div>
          ))
        )}
      </section>
      <section className="card">
        <h2>Market headlines</h2>
        {briefing.headlines.length === 0 ? (
          <p className="muted">Headlines were not available.</p>
        ) : (
          briefing.headlines.map((item) => (
            <div key={item.link} className="list-item">
              <div>
                <a href={item.link} target="_blank" rel="noreferrer">
                  {item.title}
                </a>
                <div className="muted">
                  {item.source}
                  {item.timePt ? ` · ${item.timePt}` : ''}
                </div>
              </div>
            </div>
          ))
        )}
        <p className="muted">{briefing.sources.join(' · ')}</p>
      </section>
    </div>
  );
}
