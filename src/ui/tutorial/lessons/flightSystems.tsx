import { Fragment, useMemo, useRef, useState } from 'react';
import { ASCENT_PRESSURE_LIMIT, ascentAir, ascentParameters, ascentStart, autopilot, inOrbit, stepAscent } from '../../../engine/ascent';
import { flightAtmosphere } from '../../../engine/atmosphere';
import { DAY, DEG } from '../../../engine/constants';
import { commandedBurn, correctionCue, correctionStart, estimatedSeparation, stepCorrection, type CorrectionCraft } from '../../../engine/cruiseCorrection';
import { fitNavigation } from '../../../engine/cruiseNavigation';
import { trainingNavigationModel as correctionModel, trainingOpticalSource, trainingWatches } from '../../../engine/cruiseTraining';
import { arrivalRoutes, descentHandoff, entryCondition, entryLoads, stepEntry, type EntryPlanet, type EntryState } from '../../../engine/entry';
import { celestialPoleAltitude } from '../../../engine/flightSites';
import { eqToEcl, localFrame, toHorizontal } from '../../../engine/sky';
import { propagate } from '../../../engine/orbits';
import { add } from '../../../engine/vec';
import { fmt } from '../../../game/format';
import { opticalPlate } from '../../../game/cruiseNavigation';
import { currentWorld } from '../../../game/sim';
import { starRGB } from '../../../render/paint';
import { buildScene } from '../../../render/scene';
import { drawSky } from '../../../render/skyDraw';
import { CorrectionControls } from '../../launch/CorrectionControls';
import { CanvasView } from '../../common/CanvasView';
import { useLessonArtifact } from '../lessonArtifact';

const trainingMarks = trainingWatches.map(({at, body}) => {
  const plate = opticalPlate(trainingOpticalSource, at, body, 195);
  return { at, body, bearing: plate.center + plate.bodyOffset, bearingSigma: plate.bearingSigma,
    ...(plate.resolved && { disk: { angle: plate.diameter, sigma: plate.diskSigma } }) };
});
const burnAt = correctionModel.arrivalAt / 2;
const knownFix = fitNavigation(correctionModel, trainingMarks, burnAt);
const wrongModel = { ...correctionModel, positionAt: ((body, at) => body === 'target'
  ? add(correctionModel.positionAt(body, at), [2.8e9, -2.4e9, 0]) : correctionModel.positionAt(body, at)) as typeof correctionModel.positionAt };
const wrongFix = fitNavigation(wrongModel, trainingMarks, burnAt);
const [flownPosition, flownVelocity] = propagate(trainingOpticalSource.coast.position, trainingOpticalSource.coast.velocity, burnAt, trainingOpticalSource.mu);
const flownFix = { at: burnAt, position: flownPosition, velocity: flownVelocity };
const goodCue = correctionCue(correctionModel, knownFix)!;
const wrongCue = correctionCue(wrongModel, wrongFix)!;
const trial = (heading: number, dv: number) => stepCorrection(correctionStart(heading), dv / 5, heading, 1, dv).vector;
const separation = (vector: ReturnType<typeof trial>) => fmt(estimatedSeparation(correctionModel, flownFix, vector) / 1000, 0);

export function CorrectionLesson() {
  const [compare, setCompare] = useState(false);
  const [fired, setFired] = useState<CorrectionCraft>();
  const artifact = useMemo(() => compare && fired ? { summary: [{ label: 'Correction trial', value: `${separation(fired.vector)} km separation in the practice flight` }] } : undefined, [compare, fired]);
  useLessonArtifact(artifact);
  return <div className="stack">
    <h2>Fly a course correction</h2>
    <p>Use the practice telescope fix to aim and fly the burn. The practice flight reveals where the actual delivered thrust takes the ship. Fuel is charged for all thrust.</p>
    <div className="cruise-grid">
      {fired ? <section className="panel panel-pad stack">
        <h3>Your practice burn</h3><p>{fmt(fired.spent, 1)} m/s spent. Separation at planned arrival {separation(fired.vector)} km.</p>
        <button className="btn" onClick={() => setFired(undefined)}>Try the cockpit again</button>
      </section> : <CorrectionControls initial={correctionStart(goodCue.heading + 10 * DEG)} heading={goodCue.heading} dv={goodCue.dv} budget={goodCue.dv * 1.5}
        onCommit={setFired} />}
      <section className="panel panel-pad stack"><h3>Run two comparisons</h3>
        <p>Compare a burn flown 15° off-heading with a precisely flown burn planned from the wrong destination orbit.</p>
        <button className="btn" onClick={() => setCompare(true)}>Compare the burns</button>
        {compare && <dl className="kv">
          <dt>Accurate plan, accurate burn</dt><dd>{separation(trial(goodCue.heading, goodCue.dv))} km</dd>
          <dt>Same worksheet, off-heading burn</dt><dd>{separation(trial(goodCue.heading + 15 * DEG, goodCue.dv))} km</dd>
          <dt>Wrong target orbit, accurate burn</dt><dd>{separation(commandedBurn(wrongCue.heading, wrongCue.dv).vector)} km</dd>
        </dl>}
      </section>
    </div>
  </div>;
}

const earth: EntryPlanet = { ...flightAtmosphere(true, true), radius: 6.371e6, mu: 3.986e14 };
const mars: EntryPlanet = { ...flightAtmosphere(true), radius: 3.3895e6, mu: 4.28284e13 };
const practiceRoutes = [earth, mars].map(planet => arrivalRoutes(planet, 2600, planet.radius + 250000, 0, 900).find(route => route.kind === 'capture')!);

export function EntryLesson() {
  const [world, setWorld] = useState(0);
  const [lift, setLift] = useState(0);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Record<number, EntryState>>({});
  const [telemetry, setTelemetry] = useState(practiceRoutes[0].start);
  const live = useRef(telemetry);
  const last = useRef(0);
  const p = [earth, mars][world];
  const route = practiceRoutes[world];
  const condition = entryCondition(p, telemetry);
  const loads = entryLoads(p, telemetry);
  const artifact = useMemo(() => results[0] && results[1] ? { summary: [{ label: 'Entry comparison', value: 'Flew both Earth and Mars atmosphere profiles' }] } : undefined, [results]);
  useLessonArtifact(artifact);
  function reset(next: number) {
    setWorld(next); setRunning(false); setLift(0);
    live.current = practiceRoutes[next].start; setTelemetry(live.current);
  }
  return <div className="stack">
    <h2>From entry to descent</h2>
    <p>Choose a planet and fly its atmospheric pass. Move the lift control to make the path shallower or steeper. Compare peak air pressure and shield heating, then inspect the speed passed to descent.</p>
    <div className="row cruise-wrap">
      <button className="btn" aria-pressed={!world} onClick={() => reset(0)}>Earth</button>
      <button className="btn" aria-pressed={!!world} onClick={() => reset(1)}>Mars</button>
      <button className="btn primary" disabled={condition !== 'active'} onClick={() => setRunning(!running)}>{running ? 'Pause entry' : 'Fly entry'}</button>
      <button className="btn" onClick={() => reset(world)}>Reset pass</button>
    </div>
    <CanvasView className="correction-view" role="img" aria-label="Simulated altitude and flight-path angle during the entry pass" draw={({ctx,w,h,dpr,dt,now}) => {
      if (running) {
        let state = live.current;
        const steps = Math.max(1, Math.ceil(dt * 35 / .2));
        for (let i = 0; i < steps && entryCondition(p, state) === 'active'; i++) state = stepEntry(p, state, lift, dt * 35 / steps);
        live.current = state;
        if (entryCondition(p, state) !== 'active') {
          setRunning(false); setTelemetry(state); setResults(items => ({ ...items, [world]: state }));
        } else if (now - last.current > 100) { last.current = now; setTelemetry(state); }
      }
      const s = live.current;
      const x = w * (.10 + .76 * Math.min(1,s.seconds / route.forecast.state.seconds));
      const y = h * (.82 - .66 * Math.min(1,s.altitude / route.start.altitude));
      ctx.fillStyle = '#080e19'; ctx.fillRect(0,0,w,h);
      const atm = ctx.createLinearGradient(0, 0, 0, h);
      atm.addColorStop(0,'#080e19'); atm.addColorStop(1,world ? '#85513c' : '#326d9e');
      ctx.fillStyle = atm; ctx.fillRect(0,0,w,h);
      ctx.strokeStyle = '#b0d4ed'; ctx.setLineDash([5*dpr,4*dpr]); ctx.beginPath(); ctx.moveTo(0,h*.82); ctx.lineTo(w,h*.82); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffc46b'; ctx.beginPath(); ctx.arc(x,y,5*dpr,0,2*Math.PI); ctx.fill();
    }} />
    <label className="field">Lift · {lift > .05 ? 'shallower' : lift < -.05 ? 'steeper' : 'neutral'}<input type="range" min="-1" max="1" step=".05" value={lift} onChange={e => setLift(e.target.valueAsNumber)} /></label>
    <dl className="kv">
      <dt>Altitude and speed</dt><dd>{fmt(telemetry.altitude / 1000, 1)} km · {fmt(loads.speed / 1000, 2)} km/s</dd>
      <dt>Peak pressure</dt><dd>{fmt(telemetry.peakPressure / 1000, 1)} kPa</dd>
      <dt>Shield heat accumulated</dt><dd>{fmt(telemetry.heat / 1e6, 1)} MJ/m²</dd>
      <dt>Outcome</dt><dd>{condition === 'descent' ? `Descent at ${fmt(Math.hypot(descentHandoff(telemetry).vx, descentHandoff(telemetry).vy), 0)} m/s`
        : condition === 'skip' ? 'Exited the atmosphere' : condition === 'overload' ? 'Exceeded the entry envelope' : 'In the entry corridor'}</dd>
    </dl>
    {Object.keys(results).length > 0 && <p>Mars’s thinner air gives much less chute drag at the same speed. In Mars descent, leave enough height to finish braking with the engine.</p>}
  </div>;
}

const ascent = { ...ascentParameters({ mu: earth.mu, R: earth.radius }, true), ...flightAtmosphere(true, true), wind: -12 };
function ascentTrial(cap: number) {
  let state = ascentStart(ascent);
  const trace: number[] = [];
  for (let i = 0; i < 14000 && !inOrbit(ascent, state); i++) {
    const control = autopilot({ ...ascent, wind: undefined }, state);
    if (state.r - ascent.R > 1200 && state.r - ascent.R < 32_000) control.throttle = Math.min(control.throttle, cap);
    state = stepAscent(ascent, state, control, .1);
    if (i % 60 === 0) trace.push(ascentAir(ascent, state).pressure);
  }
  return { state, trace, orbit: inOrbit(ascent, state) };
}

export function MaxQLesson() {
  const [cap, setCap] = useState(75);
  const [first, setFirst] = useState<ReturnType<typeof ascentTrial>>();
  const [second, setSecond] = useState<ReturnType<typeof ascentTrial>>();
  const artifact = useMemo(() => first && second ? { summary: [{ label: 'Peak load', value: `${fmt(first.state.peakQ! / 1000, 1)} → ${fmt(second.state.peakQ! / 1000, 1)} kPa` }] } : undefined, [first, second]);
  useLessonArtifact(artifact);
  return <div className="stack">
    <h2>Throttle through max‑Q</h2>
    <p>Dynamic pressure is half the air density times airspeed squared. Fly the same ascent with the same weather and automated pitch, then set a lower throttle through the dense air.</p>
    <div className="row cruise-wrap"><button className="btn" onClick={() => setFirst(ascentTrial(1))}>Fly the baseline ascent</button>
      <button className="btn primary" disabled={!first} onClick={() => setSecond(ascentTrial(cap / 100))}>Fly with the throttle cap</button></div>
    <label className="field">Dense-air throttle cap · {cap}%<input type="range" min="50" max="100" step="5" value={cap} onChange={e => setCap(e.target.valueAsNumber)} /></label>
    {(first || second) && <CanvasView className="correction-view" role="img" aria-label="Dynamic pressure over the baseline and throttled ascent" draw={({ctx,w,h,dpr}) => {
      ctx.fillStyle = '#080e19'; ctx.fillRect(0,0,w,h);
      const limit = Math.max(ASCENT_PRESSURE_LIMIT, ...first?.trace ?? [], ...second?.trace ?? []) * 1.12;
      const count = Math.max(first?.trace.length ?? 0, second?.trace.length ?? 0);
      for (const [run,color] of [[first,'#bc9ef2'],[second,'#79c4ff']] as const) {
        if (!run) continue;
        ctx.strokeStyle = color; ctx.lineWidth = 2*dpr; ctx.beginPath();
        run.trace.forEach((q, i) => { const x = w*.04+w*.92*i/Math.max(1,count-1), y = h*.92 - h*.83*q/limit; if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); }); ctx.stroke();
      }
    }} />}
    <dl className="kv">
      {[[first,'Baseline'], [second,'Throttled']].map(([run,name]) => typeof run === 'object' && <Fragment key={String(name)}>
        <dt>{String(name)}</dt><dd>{fmt(run.state.peakQ! / 1000, 1)} kPa peak · {fmt(run.state.t, 0)} s {run.orbit ? 'to orbit' : 'without reaching orbit'} · {fmt(run.state.dv, 0)} m/s used</dd>
      </Fragment>)}
    </dl>
    <p className="muted">A lower peak can cost extra fuel and flight time. Try different caps to see where the tradeoff changes.</p>
  </div>;
}

export function LatitudeLesson() {
  const { system, catalog } = currentWorld();
  const [high, setHigh] = useState(false);
  const [answer, setAnswer] = useState<boolean>();
  const at = 30 * DAY;
  const site = { lat: (high ? 55 : 10) * DEG, lon: 0 };
  const pole = celestialPoleAltitude(system, at, site);
  const reference = eqToEcl([.5, 0, Math.sqrt(.75)], system.home.obliquity);
  const lowest = -30 * DEG + site.lat;
  const artifact = useMemo(() => answer ? { summary: [{ label: 'Site comparison', value: 'Found the circumpolar star at 55° north' }] } : undefined, [answer]);
  useLessonArtifact(artifact);
  return <div className="stack">
    <h2>One planet, two skies</h2>
    <p>Keep the date and time fixed. Switch between sites to see how latitude changes the celestial pole and the path of a star 60° north of the celestial equator.</p>
    <div className="row cruise-wrap"><button className="btn" aria-pressed={!high} onClick={() => setHigh(false)}>10° north</button>
      <button className="btn" aria-pressed={high} onClick={() => setHigh(true)}>55° north</button></div>
    <CanvasView className="correction-view" role="img" aria-label="The northern sky with the marked celestial pole and reference star"
      draw={({ctx, w, h, dpr}) => {
        const scene = buildScene(system, catalog, at, site);
        const projection = drawSky(ctx,{ az: 0, alt: 28*DEG, fov: 92*DEG,w,h},scene,catalog,null,
          {realTime:0, starColor:starRGB(system), starAngularRadius:Math.asin(system.star.radius/scene.sunDist),dpr,reduceFlicker:true});
        const pts = [[0, Math.cos(pole), Math.sin(pole)], (() => {
          const direction = toHorizontal(reference, localFrame(system, at, site));
          return [Math.sin(direction.az)*Math.cos(direction.alt), Math.cos(direction.az)*Math.cos(direction.alt), Math.sin(direction.alt)];
        })()] as [number,number,number][];
        for (let i = 0; i < pts.length; i++) {
          if (pts[i][2] < 0) continue;
          const pixel = projection.project(pts[i]);
          if (!pixel) continue;
          ctx.fillStyle = i ? '#ffc46b' : '#79c4ff'; ctx.beginPath(); ctx.arc(pixel.x,pixel.y,4*dpr,0,2*Math.PI); ctx.fill();
        }
      }} />
    <p>Blue marks the pole at {fmt(pole / DEG, 0)}°. The reference star’s lowest altitude over a rotation is {fmt(lowest / DEG, 0)}°.</p>
    <p>Where could you track the reference star through a whole rotation if the sky stayed clear and dark?</p>
    <div className="row cruise-wrap"><button className="btn" onClick={() => setAnswer(false)}>Use the 10° site</button>
      <button className="btn" onClick={() => setAnswer(true)}>Use the 55° site</button></div>
    {answer !== undefined && <p role="status">{answer ? 'Correct. At 55° north the star stays above the horizon.' : 'At 10° north the star dips 20° below the horizon. Compare the higher-latitude site.'}</p>}
  </div>;
}
