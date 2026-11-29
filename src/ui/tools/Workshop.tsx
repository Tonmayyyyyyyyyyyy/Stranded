import { useState } from 'react';
import { DAY } from '../../engine/constants';
import { sfx } from '../../game/audio';
import { clock } from '../../game/clock';
import { fmt } from '../../game/format';
import { spendTime } from '../../game/sim';
import { useGame } from '../../game/store';
import { useMode } from '../../game/modes';
import { UPGRADES, inStorm, o2Rate, salvage } from '../../game/survival';
import { ToolHeader } from '../common/sheetBits';
import { MotionControl } from './ResourceWorkshop';
import { toast, useGameTime } from '../common/widgets';

export function Workshop() {
  const s = useGame();
  const t = useGameTime(3);
  const sv = s.survival;
  const [busy, setBusy] = useState(false);
  const [probe, setProbe] = useState(0);
  const [seal, setSeal] = useState(0);
  const [pry, setPry] = useState(0);
  const leakJoint = 25 + (s.seed % 50 + 50) % 50;
  const leakSignal = Math.max(0, 100 - Math.abs(leakJoint - probe) * 5);
  const mode = useMode();
  if (!s.settings.survival) return null;
  const today = Math.floor(t / DAY);
  const storm = inStorm(s.seed, today);
  // Easier modes get a storm forecast; the hard modes don't.
  let stormIn = 0;
  for (let d = 1; d <= mode.stormForecast && !stormIn; d++) if (inStorm(s.seed, today + d)) stormIn = d;
  const forecast = mode.stormForecast > 0 ? (stormIn ? `storm in ${stormIn} day${stormIn > 1 ? 's' : ''}` : `clear for ${mode.stormForecast} day${mode.stormForecast > 1 ? 's' : ''}`) : null;

  const doSalvage = () => {
    if (busy || Number.isFinite(clock.stopAt) || sv.salvageLeft <= 0) return;
    setBusy(true);
    spendTime(0.5 * DAY, () => {
      const live = useGame.getState();
      if (live.phase !== 'play') { setBusy(false); return; }
      const r = salvage(live);
      useGame.setState({ survival: r.survival });
      toast(r.found);
      sfx('good');
      setBusy(false);
    });
  };
  const repair = () => {
    if (busy || Number.isFinite(clock.stopAt)) return;
    if (sv.parts < 1) return toast('Need 1 part to patch the tank.');
    setBusy(true);
    spendTime(0.5 * DAY, () => {
      const live = useGame.getState();
      const cur = live.survival;
      if (live.phase !== 'play' || !cur.leak || cur.parts < 1) { setBusy(false); return; }
      setSeal(0);
      useGame.setState({ survival: { ...cur, leak: false, parts: cur.parts - 1, log: [`Day ${Math.floor(clock.t / DAY) + 1}: oxygen tank patched.`, ...cur.log] } });
      toast('Leak repaired');
      setBusy(false);
    });
  };
  const build = (id: string, cost: number) => {
    if (sv.parts < cost) return toast(`Needs ${cost} parts.`);
    setBusy(true);
    spendTime(1 * DAY, () => {
      const cur = useGame.getState().survival;
      useGame.setState({
        survival: { ...cur, parts: cur.parts - cost, upgrades: [...cur.upgrades, id], greenhouseSince: id === 'greenhouse' ? clock.t : cur.greenhouseSince },
      });
      sfx('unlock');
      toast('Built!');
      setBusy(false);
    });
  };

  const Bar = ({ label, v, max, unit, color }: { label: string; v: number; max: number; unit: string; color: string }) => (
    <div>
      <div className="row between" style={{ fontSize: 13 }}>
        <span>{label}</span>
        <span className="mono">
          {fmt(v, 0)} {unit}
        </span>
      </div>
      <div className="meter" style={{ width: '100%', height: 8 }}>
        <i style={{ width: `${Math.max(0, Math.min(100, (100 * v) / max))}%`, background: color }} />
      </div>
    </div>
  );

  return (
    <div className="tool">
      <div className="tool-stage" style={{ background: 'radial-gradient(ellipse at 50% 60%, #2a1d12 0%, #05070f 70%)' }}>
        <div style={{ position: 'absolute', inset: 'calc(80px + var(--safe-top)) 16px 90px', display: 'grid', placeItems: 'center' }}>
          <div className="panel panel-pad" style={{ width: 'min(520px, 100%)' }}>
            <h2 style={{ fontSize: 18, marginBottom: 8 }}>Camp status</h2>
            <div className="stack">
              <Bar label="Oxygen" v={sv.o2} max={Math.max(sv.o2, 400)} unit="days" color="var(--blue)" />
              <Bar label="Food" v={sv.food} max={Math.max(sv.food, 400)} unit="days" color="var(--green)" />
              <Bar label="Battery" v={sv.power} max={100} unit="%" color="var(--amber)" />
            </div>
            <dl className="kv" style={{ marginTop: 10 }}>
              <dt>Oxygen use</dt>
              <dd>{fmt(o2Rate(sv), 2)} days/day</dd>
              <dt>Weather</dt>
              <dd>{storm ? 'dust storm' : 'clear-ish'}</dd>
              {forecast && (
                <>
                  <dt>Forecast</dt>
                  <dd className={stormIn ? 'amber' : ''}>{forecast}</dd>
                </>
              )}
              <dt>Spare parts</dt>
              <dd>{sv.parts}</dd>
              <dt>Wreck salvage left</dt>
              <dd>{sv.salvageLeft} loads</dd>
            </dl>
            {sv.leak && <p className="red">Oxygen line leaking. Find and seal it at the repair station.</p>}
            <hr className="sep" />
            <b>Log</b>
            <div className="stack" style={{ maxHeight: 180, overflow: 'auto', fontSize: 13, marginTop: 6 }}>
              {sv.log.length ? sv.log.map((l, i) => <div key={i} className="muted">{l}</div>) : <div className="faint">Quiet so far.</div>}
            </div>
          </div>
        </div>
      </div>
      <div className="tool-side">
        <ToolHeader title="Workshop" sub="Keep the camp alive. Every job costs time — and time costs air." />
        {sv.leak && (
          <section className="panel panel-pad stack" aria-label="Life support repair">
            <strong className="red">Oxygen line leak</strong>
            <label className="field">Sweep the probe along the line · signal {fmt(leakSignal, 0)}%
              <input aria-label="Sweep for oxygen leak" className="resource-slider" type="range" min="0" max="100" step="1"
                disabled={busy} value={probe} onChange={event => setProbe(event.target.valueAsNumber)} />
            </label>
            <MotionControl label="Tighten the repair sleeve" disabled={busy || leakSignal < 88 || sv.parts < 1}
              onMotion={travel => {
                const next = Math.min(1, seal + travel); setSeal(next);
                if (next >= .95) repair();
              }} />
            <small className="muted">{sv.parts < 1 ? 'Salvage a spare part for the repair.' : busy ? 'Pressure test underway.' : 'Find the strongest signal, then seat the sleeve. Uses one spare part and half a day.'}</small>
          </section>
        )}
        <div className="panel panel-pad stack">
          <button className="btn small" onClick={() => s.go('resources')}>Open camp resources</button>
          <b>Salvage the wreck</b>
          <div className="muted" style={{ fontSize: 13 }}>Half a day of work. Finds parts — and occasionally supplies.</div>
          {sv.salvageLeft === 12 ? <MotionControl label="Pry open the first wreck panel" disabled={busy}
            onMotion={travel => {
              const progress = Math.min(1, pry + travel);
              setPry(progress);
              if (progress >= .95) doSalvage();
            }} /> : <button className="btn primary" disabled={busy || sv.salvageLeft <= 0} onClick={doSalvage}>
              {busy ? 'Working…' : 'Salvage another load (½ day)'}
            </button>}
        </div>
        <div className="panel panel-pad stack">
          <b>Build upgrades (1 day each)</b>
          {UPGRADES.map((u) => {
            const owned = sv.upgrades.includes(u.id);
            return (
              <div key={u.id} className="row between" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{u.name}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{u.text}</div>
                </div>
                <button className={`btn small ${owned ? '' : 'primary'}`} disabled={owned || busy || sv.parts < u.cost} onClick={() => build(u.id, u.cost)}>
                  {owned ? 'Built' : `${u.cost} parts`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
