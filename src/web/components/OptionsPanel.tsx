import { useState } from 'react';
import { formatExposure, type OptionsPositioning } from '../../analysis/greeks';
import { ExposureChart } from './ExposureChart';

function money(value: number | null): string {
  return value === null ? '—' : `$${value.toFixed(2)}`;
}

export function OptionsPanel({ positioning, ticker }: { positioning: OptionsPositioning | null | undefined; ticker: string }) {
  const [scope, setScope] = useState<'nearest' | 'aggregate'>('aggregate');
  if (!positioning) {
    return (
      <section className="card">
        <h2>Options positioning</h2>
        <p className="muted">The options chain was not available for this snapshot.</p>
      </section>
    );
  }
  const book = scope === 'nearest' ? positioning.nearest : positioning.aggregate;
  const regimeColor = positioning.regime === 'positive' ? '#4ADE80' : positioning.regime === 'negative' ? '#F87171' : '#FBBF24';
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <section className="card">
        <div className="row">
          <div>
            <h2>Dealer gamma and delta</h2>
            <div style={{ color: regimeColor, fontWeight: 800, fontSize: 12 }}>
              {positioning.regime === 'positive' ? 'POSITIVE GAMMA' : positioning.regime === 'negative' ? 'NEGATIVE GAMMA' : 'FLAT GAMMA'}
            </div>
          </div>
          <div className="toggle">
            <button className={scope === 'nearest' ? 'active' : ''} onClick={() => setScope('nearest')}>
              Front
            </button>
            <button className={scope === 'aggregate' ? 'active' : ''} onClick={() => setScope('aggregate')}>
              30 DTE
            </button>
          </div>
        </div>
        <p className="muted">{positioning.convention}</p>
        {book ? (
          <>
            <div className="stats" style={{ marginTop: 10 }}>
              <div className="stat">
                <div className="label">Net GEX</div>
                <div className="value" style={{ color: book.netGex >= 0 ? '#4ADE80' : '#F87171' }}>
                  {formatExposure(book.netGex)}
                </div>
              </div>
              <div className="stat">
                <div className="label">Net DEX</div>
                <div className="value">{formatExposure(book.netDex)}</div>
              </div>
              <div className="stat">
                <div className="label">Gamma flip</div>
                <div className="value">{money(book.gammaFlip)}</div>
              </div>
            </div>
            <div className="stats" style={{ marginTop: 8 }}>
              <div className="stat">
                <div className="label">Put wall</div>
                <div className="value">{money(book.putWall)}</div>
              </div>
              <div className="stat">
                <div className="label">Call wall</div>
                <div className="value">{money(book.callWall)}</div>
              </div>
              <div className="stat">
                <div className="label">Max pain</div>
                <div className="value">{money(book.maxPain)}</div>
              </div>
            </div>
            <p className="muted">
              {scope === 'nearest' ? `Front expiry ${book.expiration} · ${book.dte} DTE` : `Through ${book.expiration} · ${book.dte} DTE`}
              {` · ${ticker} · r ${(positioning.rate * 100).toFixed(2)}% · q ${(positioning.dividendYield * 100).toFixed(2)}%`}
            </p>
          </>
        ) : (
          <p className="muted">No listed {ticker} expirations inside this window.</p>
        )}
      </section>
      {book ? (
        <>
          <ExposureChart title="GEX by strike" side="gex" rows={book.byStrike} spot={positioning.spot} flip={book.gammaFlip} callWall={book.callWall} putWall={book.putWall} />
          <ExposureChart title="DEX by strike" side="dex" rows={book.byStrike} spot={positioning.spot} flip={book.gammaFlip} callWall={book.callWall} putWall={book.putWall} />
        </>
      ) : null}
    </div>
  );
}
