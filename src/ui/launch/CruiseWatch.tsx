import { useState } from 'react';
import { DEG, ARCSEC, DAY } from '../../engine/constants';
import { fitNavigation, logSighting, type CruiseBody, type NavigationModel, type OpticalSighting } from '../../engine/cruiseNavigation';
import type { StarSystem } from '../../engine/types';
import { bodyName, cruiseSource, opticalPlate, watchTimes } from '../../game/cruiseNavigation';
import { fmt } from '../../game/format';
import { dayNumber } from '../../game/time';
import { useGame, type Outcome } from '../../game/store';
import { CruiseFixView, CruiseScope } from './CruiseInstruments';

export function CruiseWatch({ outcome, sys, model, onContinue, onPractice, onEcho }: {
  outcome: Outcome; sys: StarSystem; model: NavigationModel; onContinue?: () => void; onPractice: () => void; onEcho: () => void;
}) {
  const nav = outcome.navigation!;
  const times = watchTimes(nav.coast.at, model.arrivalAt, outcome.cruise!.elapsed);
  const [watch, setWatch] = useState(() => {
    const latest = nav.observations.at(-1)?.at;
    return latest === undefined ? 0 : Math.max(0, times.indexOf(latest));
  });
  const [selected, setSelected] = useState<CruiseBody>('home');
  const at = times[watch];
  const latest = nav.observations.at(-1)?.at ?? nav.coast.at;
  const saved = nav.observations.find((sighting) => sighting.at === at);
  const body = saved?.body ?? selected;
  const source = cruiseSource(sys, nav.coast);
  const plate = opticalPlate(source, at, body, sys.seed);
  const radius = model.radius[body];
  function save(sighting: OpticalSighting) {
    const current = useGame.getState().outcome;
    if (!current?.navigation || current.navigation.finished) return;
    const observations = logSighting(current.navigation.observations, sighting);
    const fix = fitNavigation(model, observations, observations.at(-1)!.at);
    useGame.setState({ outcome: { ...current, navigation: { ...current.navigation, observations, fix } } });
  }
  return <main className="screen cruise-workspace">
    <div className="cruise-console stack">
      <div className="row between cruise-wrap">
        <h2>Cruise optical navigation</h2>
        <div className="row cruise-wrap"><button className="btn" onClick={onPractice}>Practice in Flight School</button><button className="btn" onClick={onEcho}>Continue with ECHO →</button>{onContinue && <button className="btn primary" onClick={onContinue}>Plan correction →</button>}</div>
      </div>
      <p className="muted">Log bearings at up to three watches before the scheduled correction. Two separated sightings help constrain the ship’s motion. If the estimate still has a long uncertainty axis after Watch 2, try a later bearing to the other planet. These sightings update your estimate and are saved for the debrief.</p>
      <div className="row cruise-wrap" aria-label="Observation watches">
        {times.map((time, i) => {
          const logged = nav.observations.some((s) => s.at === time);
          const passed = time < latest && !logged;
          return <button key={time} className={`btn small ${i === watch ? 'primary' : ''}`} aria-pressed={i === watch} disabled={passed}
            onClick={() => { setWatch(i); setSelected(i === 1 ? 'target' : 'home'); }}>
            Watch {i + 1} · day {dayNumber(time)}{logged && ' ✓'}{passed && ' · passed'}
          </button>;
        })}
      </div>
      <div className="row cruise-wrap">
        <span>Watch {watch + 1} · {fmt((at - nav.coast.at) / DAY, 2)} days since escape</span>
        {saved ? <span className="muted">Re-aiming this exposure replaces its reading.</span> :
          <label className="row">Sight <select className="input" value={body} onChange={(e) => setSelected(e.target.value as CruiseBody)}>
            <option value="home">{bodyName('home')}</option><option value="target">{bodyName('target')}</option>
          </select></label>}
      </div>
      <div className="cruise-grid">
        <div className="stack">
          <CruiseScope key={`${at}-${body}`} at={at} body={body} plate={plate} saved={saved} radius={radius} onSave={save} />
          {nav.observations.length > 0 && <section className="panel panel-pad stack" aria-label="Saved sightings">
            <strong>Saved sightings</strong>
            <ul className="muted">
              {nav.observations.map((s) => <li key={s.at}>Day {dayNumber(s.at)} · {bodyName(s.body)} · {fmt(s.bearing / DEG, 4)}°{s.disk && ` · disk ${fmt(s.disk.angle / ARCSEC, 1)}″`}</li>)}
            </ul>
          </section>}
        </div>
        <CruiseFixView model={model} at={at} log={nav.observations} />
      </div>
    </div>
  </main>;
}
