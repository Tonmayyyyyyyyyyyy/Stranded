// One instrument strip for the opening flight. Each stage shows only the
// numbers the player is acting on right now; everything else lives in the
// pause help. Presentation only: values come from the flight, nothing here
// changes it.
import type { ReactNode } from 'react';

type Stage = 'cabin' | 'tumble' | 'stabilize' | 'deorbit' | 'entry' | 'descent' | 'landed';

export interface OpeningHudProps {
  stage: Stage;
  spin: number; // deg/s, signed
  alignErr: number; // deg, signed: nose minus target
  aligned: boolean;
  burn: number; // 0..1
  gamma: number; // flight-path angle, deg
  corridor: [number, number];
  heat: number; // 0..100
  altKm: number;
  alt: number; // m above ground (descent)
  vs: number; // m/s, + up
  hs: number; // m/s drift
  tilt: number; // deg
  fuel: number; // 0..1
  chute: 'stowed' | 'open' | 'torn' | 'cut';
  chuteReady: boolean;
  limit: number; // safe touchdown speed
  brakeNow?: boolean;
  hold?: ReactNode; // the attitude-hold picker, when the stage has one
}

const fmt = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10_000 ? 0 : 1)} km` : `${Math.max(0, m).toFixed(0)} m`);

function Cell({ label, value, tone = '', big = false }: { label: string; value: ReactNode; tone?: string; big?: boolean }) {
  return <div className={`oh-cell ${big ? 'big' : ''}`}><span className="oh-label">{label}</span><span className={`oh-value mono ${tone}`}>{value}</span></div>;
}
function Bar({ value, tone = '' }: { value: number; tone?: string }) {
  return <div className={`oh-bar ${tone}`}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></div>;
}

export function OpeningHud(p: OpeningHudProps) {
  if (p.stage === 'stabilize') {
    const calm = Math.abs(p.spin) < 6;
    const k = Math.max(-1, Math.min(1, p.spin / 120));
    return (
      <div className="opening-hud" role="status" aria-label={`Spin ${Math.abs(p.spin).toFixed(0)} degrees per second`}>
        <Cell big label="Spin" value={<>{Math.abs(p.spin).toFixed(0)}<small>°/s</small></>} tone={calm ? 'green' : ''} />
        <div className="oh-wide">
          <div className="oh-center-track"><i style={{ left: `${50 + Math.min(0, k) * 50}%`, width: `${Math.abs(k) * 50}%` }} /></div>
          <span className="oh-hint">{calm ? 'Hold steady' : p.spin > 0 ? '◀ Tap left' : 'Tap right ▶'}</span>
        </div>
      </div>
    );
  }
  if (p.stage === 'deorbit') {
    return (
      <div className="opening-hud" role="status" aria-label={p.aligned ? 'Nose on the burn marker' : 'Turn onto the burn marker'}>
        <Cell big label="To marker" value={<>{Math.abs(p.alignErr).toFixed(0)}<small>°</small></>} tone={p.aligned ? 'green' : ''} />
        <div className="oh-wide">
          <span className="oh-label">Burn</span>
          <Bar value={p.burn} tone="amber" />
          <span className="oh-hint">{p.aligned ? 'On the marker · hold Burn' : p.alignErr < 0 ? '◀ Turn left' : 'Turn right ▶'}</span>
        </div>
        {p.hold}
      </div>
    );
  }
  if (p.stage === 'entry') {
    // Left = shallow (0°), right = steep (−14°): the left button moves the needle left.
    const x = (g: number) => Math.max(0, Math.min(100, (-g / 14) * 100));
    const inside = p.gamma <= p.corridor[1] && p.gamma >= p.corridor[0];
    return (
      <div className="opening-hud" role="status" aria-label={`Flight path ${p.gamma.toFixed(1)} degrees, ${inside ? 'inside' : 'outside'} the corridor`}>
        <div className="oh-wide oh-corridor">
          <div className="oh-corridor-labels"><span>Shallow</span><span className="oh-label">Flight path {p.gamma.toFixed(1)}°</span><span>Steep</span></div>
          <div className="oh-corridor-track">
            <b style={{ left: `${x(p.corridor[1])}%`, width: `${x(p.corridor[0]) - x(p.corridor[1])}%` }} />
            <i className={inside ? '' : 'out'} style={{ left: `${x(p.gamma)}%` }} />
          </div>
        </div>
        <div className="oh-cell">
          <span className="oh-label">Heat</span>
          <Bar value={p.heat / 100} tone={p.heat > 70 ? 'red' : 'amber'} />
        </div>
        <Cell label="Alt" value={`${p.altKm.toFixed(0)} km`} />
      </div>
    );
  }
  if (p.stage === 'descent') {
    const falling = -p.vs;
    const near = p.alt < 250;
    const fast = near && falling > p.limit;
    return (
      <div className="opening-hud" role="status" aria-label={`Altitude ${fmt(p.alt)}, falling ${falling.toFixed(1)} metres per second`}>
        <Cell big label="Altitude" value={fmt(p.alt)} />
        <Cell big label={p.vs > 0.05 ? 'Climbing' : 'Falling'} value={<>{Math.abs(p.vs).toFixed(1)}<small>m/s</small></>} tone={fast ? 'red' : near && falling <= p.limit ? 'green' : ''} />
        <Cell label="Drift" value={<>{p.hs.toFixed(1)}<small>m/s</small></>} tone={near && Math.abs(p.hs) > 3 ? 'amber' : ''} />
        <div className="oh-cell oh-tilt"><span className="oh-label">Tilt</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><g transform={`rotate(${p.tilt} 12 12)`}><path d="M12 3l4 9h-3v9h-2v-9H8z" /></g></svg>
        </div>
        <div className="oh-cell"><span className="oh-label">Fuel</span><Bar value={p.fuel} tone={p.fuel < 0.2 ? 'red' : 'blue'} /></div>
        {p.chute === 'stowed' && !p.brakeNow && <span className={`oh-chip ${p.chuteReady ? 'go' : ''}`}>{p.chuteReady ? 'Chute ready' : 'Chute: too fast'}</span>}
        {p.brakeNow && <span className="oh-chip brake">Brake now</span>}
        {p.hold}
      </div>
    );
  }
  return null;
}
