import { HandlingSummary } from '../common/HandlingSummary';
import { recordHandling } from '../../game/handlingRecords';
// Fly the ascent to parking orbit yourself (or hand it to ECHO at any time).
// The cockpit projects a coast from live telemetry and the launch model.
// Fuel you waste compared with ECHO's profile comes out of the ship's Δv budget.

import { useEffect, useMemo, useRef, useState } from 'react';
import { G } from '../../engine/constants';
import { ASCENT_PRESSURE_LIMIT, ascentAir, ascentParameters, ascentStart, ascentEscaped, autopilot, autopilotDv, estimateAscentCoast, inOrbit, minimumOrbitAltitude, stepAscent, type AscentOrbitModel } from '../../engine/ascent';
import { uncertaintyBudget } from '../../engine/chain';
import { flyTransfer } from '../../game/travelSupplies';
import { beginDeparture } from '../../game/departureFlight';
import { parkingOrbit, departureFromAscent } from '../../engine/departure';
import { setRumble, sfx, stopRumble } from '../../game/audio';
import { fmt } from '../../game/format';
import { useMode } from '../../game/modes';
import { currentWorld } from '../../game/sim';
import { useGame } from '../../game/store';
import { drawStarship } from '../../render/ship';
import { CanvasView } from '../common/CanvasView';
import { readFlightScene, useFlightDeckLayout } from '../common/useFlightDeckLayout';
import { FlightReadings } from './FlightReadings';
import { surfaceLightingAt } from '../../render/lighting';
import { clock } from '../../game/clock';
import './flightVisual.css';
import { ascentSurface } from '../../render/ascentScene';
import { FlightAssistDialog, FlightButton, FlightThrottle, FlightToolbar, useFlightControls } from '../common/FlightControls';
import { flightSensitivity } from '../../game/flightInput';
import { completeManualFlight, manualFlightRequired, markFlightAssisted } from '../../game/piloting';
import { AttitudeIndicator } from '../common/AttitudeIndicator';
import { leaveFlightPractice, startFlightPractice } from '../common/flightPractice';
import { recordTraining } from '../../game/training';

const SPEED = 20; // simulated seconds per real second
/** Pitch change while a control is held (rad per simulated second): ~23° per real second. */
const PITCH_RATE = 0.4 / SPEED;

function coastAltitude(meters: number) {
  return `${fmt(Math.round(meters / 1000), 0)} km`;
}

export function Ascent() {
  const s = useGame();
  const { system: sys } = currentWorld();
  const mode = useMode();
  const pending = s.pendingLaunch;
  const stillAir = useMemo(() => ascentParameters({ mu: G * sys.home.mass, R: sys.home.radius }, !!sys.features.real), [sys]);
  const params = useMemo(() => ({ ...stillAir, wind: pending?.wind }), [stillAir, pending?.wind]);
  const baseline = useMemo(() => autopilotDv(stillAir), [stillAir]);
  const savedAscent = s.runtimeSnapshots?.ascent as { state: ReturnType<typeof ascentStart>; auto: boolean; done: { dv: number; penalty: number; auto: boolean } | null } | undefined;
  const st = useRef(savedAscent?.state ?? ascentStart(params));
  const practice = !!s.settings.flightPractice;
  const [orbitModel] = useState<AscentOrbitModel | null>(() => {
    if (practice) return { R: params.R, mu: params.mu };
    if (pending?.ascentModel) return pending.ascentModel;
    // Older pending flights saved the worksheet alongside the plan.
    const mass = uncertaintyBudget(s.sheet, 'M1');
    const radius = s.sheet.R1;
    return mass && radius ? { mu: G * mass.value, R: radius.value } : null;
  });
  const coastParams = useMemo(() => orbitModel && { ...params, ...orbitModel, rho0: 0 }, [params, orbitModel]);
  const [auto, setAuto] = useState(savedAscent?.auto ?? false);
  const [done, setDone] = useState<null | { dv: number; penalty: number; auto: boolean }>(savedAscent?.done ?? null);
  const controls = useFlightControls({ initiallyPaused: true, thrustControl: auto || done ? 'off' : 'throttle' });
  const { input } = controls;
  const manualRequired = manualFlightRequired(s);
  const [assistDialog, setAssistDialog] = useState(false);
  const rescueOffered=useRef(false);
  const [rescueReason,setRescueReason]=useState('');
  const doneRef = useRef(done); doneRef.current = done;
  const autoRef = useRef(savedAscent?.auto ?? false);
  useEffect(() => {
    const save = () => {
      const g = useGame.getState();
      if (g.phase === 'ascent') g.set({ runtimeSnapshots: { ...g.runtimeSnapshots, ascent: { state: { ...st.current }, auto: autoRef.current, done: doneRef.current } } });
    };
    const id = setInterval(save, 500);
    window.addEventListener('pagehide', save); document.addEventListener('visibilitychange', save);
    return () => { clearInterval(id); window.removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', save); };
  }, []);
  autoRef.current = auto;
  const appliedThrust = useRef(0);
  const [telemetry, setTelemetry] = useState(st.current);
  const q = ascentAir(params, telemetry).pressure;
  const [qTrend, setQTrend] = useState('');
  const lastQ = useRef(0);
  const altitude = telemetry.r - params.R;
  const pitch = telemetry.pitch * 180 / Math.PI;
  const forecast = orbitModel && estimateAscentCoast(orbitModel, telemetry, altitude);
  const minimumOrbit = minimumOrbitAltitude(params);
  const escaped=ascentEscaped(params,telemetry);
  const canFlyDeparture = !!(done && pending && orbitModel && (escaped || !pending.plan.flyby && parkingOrbit(params, departureFromAscent(st.current))));
  const trail = useRef<{ r: number; th: number }[]>([]);
  // Wasted Δv is capped in the forgiving modes.
  const cap = mode.landingAssist ? (mode.rewinds === Infinity ? 300 : mode.rewinds > 0 ? 500 : 800) : Infinity;

  useEffect(() => {
    const id = setInterval(() => {
      setTelemetry({ ...st.current });
      const now = ascentAir(params, st.current).pressure;
      setQTrend(Math.abs(now - lastQ.current) < 100 ? '' : now > lastQ.current ? '↑' : '↓');
      lastQ.current = now;
    }, 100);
    return () => {
      clearInterval(id);
      stopRumble();
    };
  }, [params]);

  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __ascent: { state: st, input, controls, params, baseline, runId: s.runId } });
  });

  const takeOver = () => {
    markFlightAssisted('ascent');
    controls.release();
    setAuto(true);
    autoRef.current = true;
  };

  const finish = (usedAuto: boolean) => {
    const x = st.current;
    const penalty = Math.max(-150, Math.min(cap, x.dv - baseline));
    setTelemetry(x);
    setDone({ dv: x.dv, penalty, auto: usedAuto });
    recordHandling('ascent',`${s.runId}:ascent:${pending?.plan.departTime??0}`,100-Math.max(0,x.dv-baseline)/20-Math.max(0,(x.peakQ??0)/ASCENT_PRESSURE_LIMIT-1)*30,usedAuto,
      `${ascentEscaped(params,x)?'Escape trajectory reached':'Orbit reached'} · ${x.dv.toFixed(0)} m/s flown · ${(x.dv-baseline).toFixed(0)} m/s relative to reference · peak pressure ${((x.peakQ??0)/1000).toFixed(1)} kPa.`,
      'Keep the pressure below the marked limit and avoid climbing too steeply after clearing the dense air.',{params,baseline});
    if (s.settings.flightPractice) recordTraining('flight:ascent', ascentEscaped(params,x)?'skipped':'completed', usedAuto);
    if (!usedAuto) completeManualFlight('ascent');
    stopRumble();
    sfx(penalty < 200 ? 'unlock' : 'good');
  };

  const proceed = () => {
    if (s.settings.flightPractice) { leaveFlightPractice(); return; }
    if (!pending) return;
    const penalty = done?.penalty ?? 0;
    const g = useGame.getState();
    const budget = sys.fuelDv - g.penaltyDv - penalty;
    const outcome = flyTransfer(g, sys, budget, pending.plan);
    useGame.setState({ penaltyDv: g.penaltyDv + penalty, ascentPenalty: penalty, outcome, pendingLaunch: null, phase: 'flight' });
  };

  function update(dt: number) {
    if (done || controls.paused || assistDialog) return;
    let x = st.current;
    const n = Math.ceil((dt * SPEED) / 0.05);
    for (let i = 0; i < n; i++) {
      const u = autoRef.current
        ? autopilot(params, x)
        : { pitchRate: ((input.current.left ? PITCH_RATE : 0) - (input.current.right ? PITCH_RATE : 0)) * flightSensitivity(s.settings.flightSensitivity), throttle: controls.throttle };
      x = stepAscent(params, x, u, (dt * SPEED) / n);
      appliedThrust.current = u.throttle;
      if (inOrbit(params, x)||ascentEscaped(params,x)) break;
    }
    st.current = x;
    setRumble(appliedThrust.current * 0.7, 0.3);
    if (trail.current.length === 0 || Math.abs(trail.current[trail.current.length - 1].th - x.th) > 0.002) trail.current.push({ r: x.r, th: x.th });
    if (inOrbit(params, x)||ascentEscaped(params,x)) finish(autoRef.current);
    // Offer help once, paused. Control changes only after explicit acceptance.
    else if (!autoRef.current && !rescueOffered.current && ((x.t > 60 && x.vr < -50 && x.r - params.R < 30e3) || x.dv > baseline * 1.8)) {
      rescueOffered.current=true;controls.pause(true);
      setRescueReason(x.dv>baseline*1.8?'Fuel use is well above the reference climb.':'The ship is falling toward the lower atmosphere.');
      setAssistDialog(true);
      sfx('bad');
    }
  }

  const deck = useFlightDeckLayout(done);
  const lighting = useMemo(() => surfaceLightingAt(sys,(pending?.plan.departTime??clock.t)+telemetry.t,sys.site,Math.PI/2), [sys,pending?.plan.departTime,telemetry.t]);
  return (
    <div ref={deck} className="screen flight-screen ascent-screen" role="region" aria-label="Ascent flight" tabIndex={-1}>
      <CanvasView
        draw={({ ctx, w, h, dpr, dt, now }) => {
          update(Math.min(dt, 0.05));
          const x = st.current;
          const scene = readFlightScene(deck.current,w,h);
          const thrust = controls.paused || assistDialog || done ? 0 : appliedThrust.current;
          if(x.r-params.R<15000){
            const frame=ascentSurface(ctx,w,h,dpr,sys,scene,x.r-params.R,x.th*params.R,s.camp?.x??0,lighting,now,thrust);
            drawStarship(ctx,frame.x,frame.y,Math.PI/2-x.pitch,frame.size,{now,thrust,shield:false,legs:Math.max(0,1-(x.r-params.R)/100),lighting,
              ambientDensity:params.rho0*Math.exp(-Math.max(0,x.r-params.R)/params.scaleH)});
            // A local vertical scale is model telemetry, not a decorative distance guess.
            ctx.fillStyle='#d5e1e8';ctx.strokeStyle='#a3b6c5';ctx.font=`${11*dpr}px Inter,sans-serif`;ctx.textAlign='left';
            const bar=Math.min(scene.height*.18,100/frame.mpp), bx=scene.x+12*dpr, by=scene.y+scene.height*.75;
            ctx.beginPath();ctx.moveTo(bx,by-bar);ctx.lineTo(bx,by);ctx.stroke();ctx.fillText(`${fmt(bar*frame.mpp,0)} m`,bx+5*dpr,by-bar*.45);
            return;
          }
          ctx.fillStyle = '#03050b';
          ctx.fillRect(0, 0, w, h);
          const sky = ctx.createRadialGradient(w * 0.25, h * 0.15, 0, w * 0.25, h * 0.15, Math.max(w, h));
          sky.addColorStop(0, '#142c51'); sky.addColorStop(0.65, '#050d1c'); sky.addColorStop(1, '#03050b');
          ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 90; i++) {
            ctx.fillStyle = i % 4 === 0 ? '#9db9da' : '#52627b';
            ctx.fillRect(((i * 0.618033 + sys.seed * 0.001) % 1) * w, ((i * 0.414214) % 1) * h, dpr, dpr);
          }
          // Camera: zoom out as we climb.
          const span = Math.max(40e3, (x.r - params.R) * 3.2 + 30e3, 0);
          const scale = Math.min(scene.width, scene.height) / span;
          const cx = scene.x + scene.width / 2;
          const cy = scene.y + scene.height * .48;
          const sx = (r: number, th: number) => cx + (r * Math.sin(th) - (x.r * Math.sin(x.th))) * scale;
          const sy = (r: number, th: number) => cy - (r * Math.cos(th) - x.r * Math.cos(x.th)) * scale;
          // Atmosphere glow and the planet.
          const pcx = sx(0, 0);
          const pcy = sy(0, 0);
          const atm = ctx.createRadialGradient(pcx, pcy, params.R * scale, pcx, pcy, (params.R + 60e3) * scale);
          atm.addColorStop(0, 'rgba(120,170,255,0.45)');
          atm.addColorStop(1, 'rgba(120,170,255,0)');
          ctx.fillStyle = atm;
          ctx.beginPath();
          ctx.arc(pcx, pcy, (params.R + 60e3) * scale, 0, Math.PI * 2);
          ctx.fill();
          const planet = ctx.createLinearGradient(0, Math.max(0, pcy - params.R * scale), 0, h);
          planet.addColorStop(0, '#766b53'); planet.addColorStop(1, '#242b2b');
          ctx.fillStyle = planet;
          ctx.beginPath();
          ctx.arc(pcx, pcy, params.R * scale, 0, Math.PI * 2);
          ctx.fill();
          // Target orbit.
          ctx.strokeStyle = 'rgba(91,227,164,0.35)';
          ctx.setLineDash([6 * dpr, 6 * dpr]);
          ctx.beginPath();
          ctx.arc(pcx, pcy, (params.R + params.orbitAlt) * scale, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          // Place the projected altitudes on the live altitude scale of the scene.
          const coast = coastParams && estimateAscentCoast(coastParams, x, x.r - params.R);
          if (coast && coastParams) {
            ctx.strokeStyle = 'rgba(108,196,255,0.7)';
            ctx.lineWidth = 1.5 * dpr;
            ctx.setLineDash([5 * dpr, 4 * dpr]);
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            let px = coast.state;
            for (let i = 0; i < 400; i++) {
              px = stepAscent(coastParams, px, { pitchRate: 0, throttle: 0 }, 4);
              const height = px.r - coastParams.R;
              if (!Number.isFinite(height) || !Number.isFinite(px.th)) break;
              const radius = params.R + height;
              ctx.lineTo(sx(radius, px.th), sy(radius, px.th));
              if (height <= 0) break;
            }
            ctx.stroke();
            ctx.setLineDash([]);
          }
          // Trail.
          ctx.strokeStyle = '#ffc46b';
          ctx.lineWidth = 2 * dpr;
          ctx.beginPath();
          trail.current.forEach((p, i) => (i ? ctx.lineTo(sx(p.r, p.th), sy(p.r, p.th)) : ctx.moveTo(sx(p.r, p.th), sy(p.r, p.th))));
          ctx.stroke();
          // Ship: pointing along pitch (above local horizontal, prograde to the right).
          const dir = x.th + Math.PI / 2 - x.pitch; // angle from "up" of the screen
          drawStarship(ctx, cx, cy, dir, Math.min(48*dpr,scene.height*.28), { now, thrust, shield: false, lighting,
            ambientDensity:params.rho0*Math.exp(-Math.max(0,x.r-params.R)/params.scaleH) });
        }}
      />
      <div className="flight-view-label">{altitude<15000?'Live ascent · local scene reconstruction · craft enlarged':'Live flight · orbit view · craft enlarged'}</div>
      <div className="flight-caption-slot" data-feedback-slot role="region" aria-label="Flight feedback" tabIndex={0} />
      <FlightReadings pause={() => controls.pause(true)} values={[
        {label:'Altitude',value:`${fmt(altitude/1000,1)} km`},
        {label:'Speed',value:`${fmt(Math.hypot(telemetry.vr,telemetry.vt)/1000,2)} km/s`},
        {label:'Pitch',value:`${fmt(pitch,0)}°`},
        {label:`Load / ${ASCENT_PRESSURE_LIMIT/1000} kPa`,value:`${fmt(q/1000,1)} kPa`,tone:q>ASCENT_PRESSURE_LIMIT?'red':''},
        {label:'High / low point',value:forecast?`${forecast.high===Infinity?'∞':fmt(forecast.high/1000,0)} / ${forecast.low<0?'below':fmt(forecast.low/1000,0)} km`:'Unavailable'},
        {label:'Δv used',value:`${fmt(telemetry.dv/1000,2)} km/s`},
      ]}>{close=><>
        <p>Live telemetry and a zero-thrust, zero-drag coast estimate. This is a diagram with an enlarged craft.</p>
        <dl className="kv"><dt>Climb / east speed</dt><dd>{fmt(telemetry.vr,0)} / {fmt(telemetry.vt,0)} m/s</dd><dt>Peak pressure</dt><dd>{fmt((telemetry.peakQ??0)/1000,1)} kPa</dd><dt>Minimum low point</dt><dd>{coastAltitude(minimumOrbit)}</dd><dt>Fuel use relative to reference</dt><dd>{fmt(telemetry.dv-baseline,0)} m/s</dd></dl>
        {!auto&&!done&&<button className="btn" onClick={()=>{close();if(manualRequired)setAssistDialog(true);else takeOver();}}>{manualRequired?'Request ECHO rescue':'Let ECHO fly'}</button>}
      </>}
      </FlightReadings>
      {!done && <FlightToolbar title="Ascent · parking orbit" status={s.settings.flightPractice ? 'Practice · unscored' : manualRequired && s.piloting.assisted.length ? 'Assisted · unscored' : auto ? 'ECHO flying' : manualRequired ? 'Manual flight required' : 'Manual flight'} controls={controls}>
        <p>Dynamic pressure rises with air-relative speed. The marked load is the ship’s guidance limit. Ease the throttle near the pressure limit, then increase it as the air thins. The peak pressure remains on the instruments.</p>
        <p>Pitch is measured above the local horizon. At 90° you point up, and at 0° you point along it. The coast estimate assumes zero thrust and drag. Fuel beyond ECHO’s reference profile reduces your transfer reserve.</p>
      </FlightToolbar>}
      {s.settings.flightPractice && !done && <button className="btn small prologue-skip" onClick={leaveFlightPractice}>Exit practice</button>}
      <div className="prologue-echo panel" role="region" aria-label="Flight instructions" tabIndex={0} data-flight-reading>
        <span className="mono blue" style={{ fontSize: 11, letterSpacing: '0.14em' }}>
          ECHO
        </span>
        <div>
          {done && escaped ? 'Escape energy reached. The ship is on an unbound outward trajectory. Review the flown escape before cruise.' : done
            ? done.auto
              ? s.settings.flightPractice ? 'Orbit reached. Practice complete; your expedition is waiting.' : `Orbit. I flew it — the departure burn comes next.${manualRequired ? ' This journey is assisted and unscored.' : ''}`
              : `Orbit achieved. You used ${fmt(done.dv / 1000, 2)} km/s; my profile takes ${fmt(baseline / 1000, 2)}.`
            : auto
              ? `ECHO has control.${manualRequired ? ' Your expedition continues as assisted, without a hard-mode score.' : ''}`
              : 'Climb straight up, then lean east steadily. When the estimated high point reaches the target ring, cut thrust and coast up. Burn along the horizon to raise the low point, then watch for orbit confirmation.'}
        </div>
      </div>
      <div className="prologue-hud panel" role="region" aria-label="Flight telemetry · scroll for all readings" tabIndex={0} data-flight-reading>
        <div className="meter-label">Live telemetry</div>
        <dl className="kv">
          <dt>Altitude</dt>
          <dd>{fmt(altitude / 1000, 1)} km</dd>
          <dt>Speed</dt>
          <dd>{fmt(Math.hypot(telemetry.vr, telemetry.vt) / 1000, 2)} km/s</dd>
          <dt>Climb rate</dt><dd>{fmt(telemetry.vr, 0)} m/s</dd>
          <dt>East speed</dt><dd>{fmt(telemetry.vt / 1000, 2)} km/s</dd>
          <dt>Pitch</dt>
          <dd>{fmt(pitch, 0)}°</dd>
          <dt>Air pressure load</dt><dd className={q > ASCENT_PRESSURE_LIMIT ? 'red' : q > ASCENT_PRESSURE_LIMIT * .7 ? 'amber' : ''}>{fmt(q / 1000, 1)} / {ASCENT_PRESSURE_LIMIT / 1000} kPa {qTrend}</dd>
          <dt>Peak pressure</dt><dd>{fmt((telemetry.peakQ ?? 0) / 1000, 1)} kPa</dd>
          <dt>Δv used</dt>
          <dd>{fmt(telemetry.dv / 1000, 2)} km/s</dd>
        </dl>
        <div className="meter-label">{practice ? 'Practice coast estimate' : 'Worksheet coast estimate'}</div>
        {forecast ? <dl className="kv">
          <dt>High point</dt><dd>{forecast.high === Infinity ? 'Unbound' : coastAltitude(forecast.high)}</dd>
          <dt>Low point</dt><dd>{forecast.low < 0 ? 'Below surface' : coastAltitude(forecast.low)}</dd>
        </dl> : <p className="ascent-orbit-status">Coast estimate unavailable</p>}
        <p className="ascent-orbit-status">
          {done ? escaped?'Unbound outward trajectory':'Parking orbit confirmed' : `${coastAltitude(minimumOrbit)} minimum low point`}
        </p>
      </div>
      <AttitudeIndicator angle={90 - pitch} label="Pitch" value={`${fmt(pitch, 0)}°`} />
      {!done && <div className="flight-legend panel"><span className="green">◎ Target orbit</span>{forecast && <span className="blue">⇢ Estimated coast</span>}<span className="amber">— Flown path</span></div>}
      {!done && (
        <div className="prologue-controls">
          <div className="row" style={{ gap: 10 }}>
            <FlightButton label="Pitch up" action="left" icon="↶" shortcut="← A" controls={controls} />
            <FlightButton label="Pitch over" action="right" icon="↷" shortcut="→ D" controls={controls} />
          </div>
          <div className="row flight-engine-controls">
            {!auto && (
              <button className="btn flight-assist-button" onClick={() => { if (manualRequired) { controls.pause(true); setAssistDialog(true); } else takeOver(); }}>
                {manualRequired ? 'Request ECHO rescue' : 'Let ECHO fly'}
              </button>
            )}
            {!auto && <FlightThrottle controls={controls} />}
          </div>
        </div>
      )}
      {assistDialog && <FlightAssistDialog reason={rescueReason} hardMode={manualRequired} onCancel={() => setAssistDialog(false)} onConfirm={() => { takeOver(); setAssistDialog(false); controls.pause(false); }} />}
      {done && (
        <div className="title-wrap">
          <div className="intro-card panel">
            <div className="meter-label">{escaped?'Unbound trajectory':'Parking orbit'}</div>
            <HandlingSummary kind="ascent"/>
            <h2>{escaped?'Escape energy reached':done.penalty <= 50 ? 'A clean ascent' : done.penalty <= 400 ? 'In orbit' : 'In orbit — the hard way'}</h2>
            {escaped&&<p className="callout warn">You are leaving the planet on an unbound trajectory, not parked in orbit. Review the actual escape vector before cruise; a standard departure cannot replace the trajectory already flown.</p>}
            <div style={{ margin: '6px 0 12px' }}>
              Actual difference from the reference climb: {fmt(done.dv-baseline,0)} m/s. {practice?'Practice uses no expedition fuel.':escaped?'Reviewing this escape retains all fuel actually spent during ascent.':`Using standard departure applies an ascent adjustment of ${fmt(done.penalty,0)} m/s${Number.isFinite(cap)?`, capped at ${fmt(cap,0)} m/s for a forgiving climb`:''}. Flying the orbital departure instead charges the full actual ascent and burns.`}
            </div>
            {!practice && forecast && <p className="muted">
              {`Worksheet low point at ascent completion was ${coastAltitude(forecast.low)}.`}
              {forecast.low <= minimumOrbit && ' The worksheet projected a low point below the minimum.'}
            </p>}
            {canFlyDeparture && <p className="muted">
              The orbital departure budget includes a fixed allowance for the reference climb. Your ascent used {fmt(done.dv / 1000, 2)} km/s of that flight budget.
            </p>}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              {canFlyDeparture && orbitModel && <button className="btn primary" onClick={() => beginDeparture(st.current, orbitModel, sys, baseline)}>{escaped?'Review flown escape →':'Departure burn →'}</button>}
              {(!escaped||practice)&&<button className={canFlyDeparture ? 'btn' : 'btn primary'} onClick={proceed}>
                {s.settings.flightPractice ? 'Finish practice' : canFlyDeparture ? 'Use standard departure' : 'Departure burn →'}
              </button>}
              {s.settings.flightPractice && <button className="btn" onClick={() => startFlightPractice('ascent', s.settings.difficulty)}>Practise again</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
