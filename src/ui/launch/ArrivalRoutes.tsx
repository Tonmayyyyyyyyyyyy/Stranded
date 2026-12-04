import { CanvasView } from '../common/CanvasView';
import { useMemo, useState } from 'react';
import { DEG } from '../../engine/constants';
import type { StarSystem } from '../../engine/types';
import { destinationTerrain, scanDestination, type DestinationPad } from '../../game/arrivalSites';
import { useMode } from '../../game/modes';
import type { EntryRoute } from '../../engine/entry';
import { ENTRY_HEAT_LIMIT } from '../../engine/entry';
import { fmt } from '../../game/format';
import { routeFits } from '../../game/arrivalFlight';
import type { Outcome } from '../../game/store';

export const ARRIVAL_NAME = { capture: 'Powered capture', direct: 'Direct entry', aerobrake: 'Aerobraking pass' };
const description = {
  capture: 'Brake into parking orbit, then deorbit for landing. Parking orbit gives you time to prepare.',
  direct: 'Aim for the atmosphere from the incoming trajectory. Once you enter, the ship is committed to the descent.',
  aerobrake: 'Brake into a high bound orbit, then skim the atmosphere to lower the next apoapsis. Raise the periapsis before setting up entry.',
};

export function ArrivalRoutes({ outcome, options, sys, onChoose, onClose }: {
  outcome: Outcome; options: EntryRoute[]; sys: StarSystem; onChoose: (option: EntryRoute, pad?: DestinationPad) => void; onClose: () => void;
}) {
  const [scanning, setScanning] = useState<EntryRoute>();
  const [padId, setPadId] = useState<string>();
  const mode = useMode();
  const pads = useMemo(() => scanning ? scanDestination(sys, outcome, scanning, mode.landingDv, mode.landingAssist) : [], [sys, outcome, scanning, mode]);
  const selected = pads.find(pad => pad.id === padId);
  const terrain = useMemo(() => destinationTerrain(sys), [sys]);
  return <main className="screen cruise-workspace">
    <div className="cruise-console stack">
      <div className="row between cruise-wrap"><h2>Destination approach</h2><button className="btn" onClick={onClose}>Back to transfer</button></div>
      <p className="muted">Arrival speed is {fmt(outcome.result.arrivalVInf / 1000, 2)} km/s relative to the planet at the encounter. These forecasts assume the nominal atmosphere and ECHO’s lift guidance.</p>
      <div className="arrival-options">
        {options.map(option => <section className="panel panel-pad stack" key={option.kind}>
          <h3>{ARRIVAL_NAME[option.kind]}</h3>
          <p>{description[option.kind]}</p>
          <dl className="kv"><dt>Approach fuel</dt><dd>{fmt(option.cost, 0)} m/s</dd>
            <dt>Predicted shield load</dt><dd>{fmt(option.forecast.state.heat / ENTRY_HEAT_LIMIT * 100, 0)}%</dd>
            <dt>Time before entry</dt><dd>{fmt(option.setupSeconds / 3600, 1)} hours</dd>
            {option.aero && <><dt>Apoapsis</dt><dd>{fmt(option.aero.apoBefore / 1000, 0)} → {fmt(option.aero.apoAfter / 1000, 0)} km</dd></>}
          </dl>
          <button className="btn primary" disabled={!routeFits(outcome, option)} onClick={() => { setScanning(option); setPadId(undefined); }}>Scan sites for {ARRIVAL_NAME[option.kind].toLowerCase()}</button>
          {!routeFits(outcome, option) && <p className="amber">{option.forecast.condition !== 'descent' ? 'The forecast misses the safe descent envelope.' : 'Insufficient fuel or cruise supplies for this route.'}</p>}
        </section>)}
      </div>
      {scanning && <section className="panel panel-pad stack" aria-label="Destination landing scan">
        <h3>{ARRIVAL_NAME[scanning.kind]} · landing scan</h3>
        <p>These pads are reachable in the nominal descent survey. You can land safely away from a pad. An accurate manual touchdown earns a precision medal.</p>
        {pads.length > 0 && <CanvasView className="arrival-pad-profile" role="img" aria-label="Landing terrain profile, vertically exaggerated, with named pads"
          draw={({ctx,w,h,dpr}) => {
            ctx.fillStyle = '#080e19'; ctx.fillRect(0,0,w,h);
            const from = Math.min(...pads.map(p => p.x)) - 1200, to = Math.max(...pads.map(p => p.x)) + 1200;
            const samples = Array.from({length:122}, (_,i) => terrain.height(from + (to-from)*i/121));
            const min = Math.min(...samples), max = Math.max(...samples);
            const x = (m: number) => w*.05 + w*.91*(m-from)/(to-from);
            const y = (m: number) => h*.78 - h*.34*(m-min)/Math.max(1,max-min);
            const g = ctx.createLinearGradient(0,h*.35,0,h);
            g.addColorStop(0,'#335574'); g.addColorStop(1,'#101929');
            ctx.fillStyle=g; ctx.strokeStyle='#638bab';ctx.lineWidth=1.2*dpr;
            ctx.beginPath();
            samples.forEach((m,i) => i ? ctx.lineTo(x(from+(to-from)*i/121),y(m)) : ctx.moveTo(x(from),y(m)));
            ctx.stroke();ctx.lineTo(x(to),h);ctx.lineTo(x(from),h);ctx.closePath();ctx.fill();
            ctx.font=`${11*dpr}px Inter, sans-serif`;ctx.textAlign='left';ctx.fillStyle='#bdd0df';
            const exaggeration=(h*.34/Math.max(1,max-min))/(w*.91/(to-from));
            ctx.fillText(`Survey profile · vertical scale ×${fmt(exaggeration,1)}`,9*dpr,16*dpr);
            ctx.fillText(`${fmt(from/1000,1)} km`,w*.05,h-8*dpr);ctx.textAlign='right';ctx.fillText(`${fmt(to/1000,1)} km`,w*.96,h-8*dpr);
            ctx.textAlign='center';
            pads.forEach((pad,index) => {
              const px=x(pad.x), py=y(terrain.height(pad.x));
              ctx.fillStyle=pad.id===padId?'#ffd68d':'#a5ddff';ctx.strokeStyle=ctx.fillStyle;
              ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px,py-16*dpr);ctx.stroke();
              ctx.fillText(String(index+1),Math.max(18*dpr,Math.min(w-18*dpr,px)),py-20*dpr);
            });
          }} />}
        <div className="arrival-options">
          {pads.map((pad,index) => <button className={`btn pad-choice ${padId === pad.id ? 'primary' : ''}`} key={pad.id} aria-pressed={padId === pad.id} onClick={() => setPadId(pad.id)}>
            <strong>{index+1} · {pad.label}</strong>
            <span>{pad.kind === 'flat' ? 'Broad, flat approach' : pad.kind === 'ice' ? 'Open horizon over ice' : 'Elevated site above the basin'}</span>
            <span>{fmt(Math.abs(pad.coordinate.lat / DEG), 2)}° {pad.coordinate.lat < 0 ? 'S' : 'N'} · {pad.daylight ? 'Daylight' : 'Night'} at forecast arrival</span>
          </button>)}
        </div>
        {!pads.length && <p className="muted">The survey couldn’t confirm a reachable named pad on this approach. Use the local terrain during descent.</p>}
        <div className="row cruise-wrap"><button className="btn primary" onClick={() => onChoose(scanning, selected)}>Commit to {ARRIVAL_NAME[scanning.kind].toLowerCase()}</button>
          {selected && <button className="btn" onClick={() => setPadId(undefined)}>Clear pad selection</button>}</div>
      </section>}
    </div>
  </main>;
}
