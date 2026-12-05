import { useCallback, useEffect, useRef, useState } from 'react';
import { angleDifference } from '../../engine/attitude';
import type { AscentOrbitModel } from '../../engine/ascent';
import { DEG, G } from '../../engine/constants';
import { DEPARTURE_THRUST, departureEscape, parkingOrbit, stepDeparture } from '../../engine/departure';
import type { LaunchPlan } from '../../engine/launch';
import { norm } from '../../engine/vec';
import { setRumble, stopRumble } from '../../game/audio';
import { estimateDepartureCue, settleDeparture, type DepartureSession } from '../../game/departureFlight';
import { flightSensitivity } from '../../game/flightInput';
import { fmt } from '../../game/format';
import { currentWorld } from '../../game/sim';
import { useGame } from '../../game/store';
import { lifeSupportEnd } from '../../game/survival';
import { drawStarship } from '../../render/ship';
import { CanvasView } from '../common/CanvasView';
import { FlightButton, FlightThrottle, FlightToolbar, useFlightControls } from '../common/FlightControls';
import { readFlightScene, useFlightDeckLayout } from '../common/useFlightDeckLayout';
import { FlightReadings } from './FlightReadings';
import { confirmAction } from '../common/confirmAction';
import './flightVisual.css';

const TIME_RATE = 30;
const TURN_RATE = 24 * DEG / TIME_RATE;

export function Departure() {
  const pending = useGame(s => s.pendingLaunch);
  if (!pending?.departure || !pending.ascentModel) return null;
  return <DepartureFlight plan={pending.plan} model={pending.ascentModel} initial={pending.departure} />;
}

function DepartureFlight({ plan, model, initial }: { plan: LaunchPlan; model: AscentOrbitModel; initial: DepartureSession }) {
  const { system } = currentWorld();
  const { penaltyDv, settings } = useGame();
  const live = useRef(initial);
  const [view, setView] = useState(initial);
  const [notice, setNotice] = useState('');
  const [echoFlying, setEchoFlying] = useState(false);
  const echoRemaining = useRef(0);
  const appliedThrust = useRef(0);
  const snapshotAt = useRef(0);
  const ending = useRef<AbortController|null>(null);
  useEffect(()=>()=>ending.current?.abort(),[]);
  const controls = useFlightControls({ initiallyPaused: true, thrustControl: echoFlying ? 'off' : 'throttle' });
  const actual = { mu: G * system.home.mass, R: system.home.radius };
  const budget = system.fuelDv - penaltyDv + initial.climbAllowance - initial.ascentDv;
  const deadline = lifeSupportEnd(useGame.getState(), system, plan.departTime) - plan.departTime;
  const timeLimit = Math.min(deadline, plan.tof);
  const craft = view.craft;
  const cue = view.cue;
  const timeToCue = cue ? cue.at - craft.elapsed : 0;
  const aimError = cue ? angleDifference(cue.heading, craft.heading) / DEG : 0;
  const safe = parkingOrbit(actual, craft);
  const escaped = !!departureEscape(actual.mu, craft);
  const remaining = Math.max(0, budget - craft.spent);
  const burnDv = craft.spent - (cue?.spentBefore ?? 0);

  const persist = useCallback(() => {
    const s = useGame.getState();
    if (s.phase === 'departure' && s.pendingLaunch) {
      useGame.setState({ pendingLaunch: { ...s.pendingLaunch, departure: live.current } });
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => setView(live.current), 100);
    const saveOnHide = () => { if (document.hidden) persist(); };
    document.addEventListener('visibilitychange', saveOnHide);
    window.addEventListener('pagehide', persist);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', saveOnHide);
      window.removeEventListener('pagehide', persist);
      stopRumble();
    };
  }, [persist]);
  useEffect(() => { if (controls.paused) persist(); }, [controls.paused, persist]);
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __departure: live });
  }, []);

  function updateSession(next: DepartureSession) {
    live.current = next;
    setView(next);
    persist();
  }

  function settle(action: 'cruise' | 'abort' | 'expired') {
    controls.release();
    settleDeparture(system, live.current, action);
  }

  async function endAttempt(close:()=>void) {
    if(ending.current||echoFlying)return;
    controls.pause(true);
    const runId=useGame.getState().runId;
    const controller=new AbortController();ending.current=controller;
    const unsubscribe=useGame.subscribe(current=>{
      if(current.runId!==runId||current.phase!=='departure'||current.pendingLaunch?.plan!==plan)controller.abort();
    });
    try {
      if(await confirmAction('End this departure attempt?','This ends the current departure attempt and opens its debrief. Your flight stays paused if you keep flying.', 'End attempt & open debrief',{cancelLabel:'Keep flying',destructive:true,signal:controller.signal})){
        const current=useGame.getState();
        if(controller.signal.aborted||current.runId!==runId||current.phase!=='departure'||current.pendingLaunch?.plan!==plan)return;
        close();settle('abort');
      }
    } finally {unsubscribe();ending.current=null;}
  }

  function coastTo(at: number) {
    const session = live.current;
    if (!parkingOrbit(actual, session.craft) || at < session.craft.elapsed) return false;
    controls.cutThrottle();
    const until = Math.min(at, timeLimit);
    const craft = stepDeparture(actual.mu, session.craft, until - session.craft.elapsed, session.craft.heading, 0);
    if (!craft.position.every(Number.isFinite) || !craft.velocity.every(Number.isFinite)) return false;
    updateSession({ ...session, craft });
    if (until >= timeLimit) {
      settle(deadline <= plan.tof ? 'expired' : 'abort');
      return false;
    }
    return true;
  }

  function replan() {
    const session = live.current;
    const estimate = estimateDepartureCue(model, actual.R, session.craft, plan);
    setNotice('');
    updateSession({ ...session, cue: estimate, firstCue: session.firstCue ?? estimate });
    return estimate;
  }

  function letEchoFly() {
    const cue = replan();
    if (!cue) return;
    const remaining = Math.max(0, budget - live.current.craft.spent);
    if (cue.dv > remaining) {
      setNotice(`ECHO's burn needs ${fmt(cue.dv, 0)} m/s with ${fmt(remaining, 0)} m/s available.`);
      return;
    }
    if (!coastTo(cue.at)) return;
    echoRemaining.current = cue.dv;
    const session = live.current;
    updateSession({ ...session, echoed: true, craft: { ...session.craft, heading: cue.heading } });
    setEchoFlying(true);
    controls.pause(false);
  }

  function stopEcho() {
    echoRemaining.current = 0;
    setEchoFlying(false);
    controls.pause(true);
    updateSession(live.current);
  }

  function step(realSeconds: number) {
    if (controls.paused || useGame.getState().phase !== 'departure') return;
    const session = live.current;
    const previous = session.craft;
    const dt = Math.min(realSeconds * TIME_RATE, 2, timeLimit - previous.elapsed);
    if (!(dt > 0)) {
      if (previous.elapsed >= timeLimit) settle(deadline <= plan.tof ? 'expired' : 'abort');
      return;
    }
    const input = controls.input.current;
    const turning = ((input.left ? 1 : 0) - (input.right ? 1 : 0)) * flightSensitivity(settings.flightSensitivity);
    const auto = echoRemaining.current > 0;
    const heading = previous.heading + (auto ? 0 : turning * TURN_RATE * dt);
    const available = Math.max(0, budget - previous.spent);
    const dv = Math.min(available, DEPARTURE_THRUST * dt * (auto ? 1 : controls.throttle), auto ? echoRemaining.current : Infinity);
    const craft = stepDeparture(actual.mu, previous, dt, heading, dv);
    if (!craft.position.every(Number.isFinite) || !craft.velocity.every(Number.isFinite)) {
      settle('abort');
      return;
    }
    live.current = {
      ...session, craft,
      ignitionOffset: session.ignitionOffset ?? (dv > 0 && session.cue ? previous.elapsed - session.cue.at : null),
    };
    appliedThrust.current = dv / (DEPARTURE_THRUST * dt);
    setRumble(appliedThrust.current * 0.7, 0.3);
    if (auto) {
      echoRemaining.current = Math.max(0, echoRemaining.current - dv);
      if (echoRemaining.current <= 1e-6 || dv >= available) {
        stopEcho();
      }
    }
    if (norm(craft.position) <= actual.R) settle('abort');
    else if (craft.elapsed >= timeLimit) settle(deadline <= plan.tof ? 'expired' : 'abort');
    else if (performance.now() - snapshotAt.current > 750) {
      snapshotAt.current = performance.now();
      persist();
    }
  }

  const canCoast = safe && !!cue && timeToCue > 1 && !echoFlying;
  const canReplan = safe && !echoFlying && remaining > 0 && (controls.paused || controls.throttle === 0);
  const phase = escaped ? 'Escape confirmed' : safe ? 'Parking orbit' : 'Departure in progress';
  const deck=useFlightDeckLayout(echoFlying);
  return <div ref={deck} className="screen flight-screen departure-screen" role="region" aria-label="Departure flight" tabIndex={-1}>
    <CanvasView draw={({ ctx, w, h, dpr, dt, now }) => {
      step(dt);
      const session = live.current;
      const { position, heading } = session.craft;
      const orbit = session.cue?.orbit ?? [];
      const span = Math.max(norm(position), actual.R * 1.1, ...orbit.map(norm));
      const scene=readFlightScene(deck.current,w,h);
      const scale = Math.min(scene.width,scene.height)*.32/span;
      const cx = scene.x+scene.width/2, cy = scene.y+scene.height*.52;
      ctx.fillStyle = '#040a17';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#182e48';
      ctx.strokeStyle = '#5982a3';
      ctx.lineWidth = dpr;
      ctx.beginPath();
      ctx.arc(cx, cy, actual.R * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (session.cue) {
        const [x, y] = session.cue.position;
        ctx.strokeStyle = '#6cc4ff';
        ctx.setLineDash([4 * dpr, 4 * dpr]);
        ctx.beginPath();
        orbit.forEach(([ox, oy], index) => {
          if (index === 0) ctx.moveTo(cx + ox * scale, cy - oy * scale);
          else ctx.lineTo(cx + ox * scale, cy - oy * scale);
        });
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#6cc4ff';
        ctx.beginPath();
        ctx.arc(cx + x * scale, cy - y * scale, 5 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
      const sx = cx + position[0] * scale, sy = cy - position[1] * scale;
      if (session.cue) {
        ctx.strokeStyle = '#6cc4ff';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(session.cue.heading) * 43 * dpr, sy - Math.sin(session.cue.heading) * 43 * dpr);
        ctx.stroke();
      }
      drawStarship(ctx, sx, sy, Math.PI / 2 - heading, 27 * dpr, {
        now, thrust: controls.paused ? 0 : appliedThrust.current, shield: false, light: 1,ambientDensity:0,
      });
    }} />
    <div className="flight-caption-slot" data-feedback-slot role="region" aria-label="Flight feedback" tabIndex={0} />
    <div className="flight-view-label">Live departure · planet-relative orbit diagram · craft enlarged</div>
    <FlightReadings title="Burn & flight data" pause={()=>controls.pause(true)} values={[
      {label:'Altitude',value:`${fmt((norm(craft.position)-actual.R)/1000,1)} km`},
      {label:'Burn point',value:cue?`${fmt(timeToCue,0)} s`:'No cue'},
      {label:'Aim error',value:cue?`${fmt(aimError,1)}°`:'No cue'},
      {label:'Burn / plan',value:cue?`${fmt(burnDv,0)} / ${fmt(cue.dv,0)}`:'No cue'},
      {label:'Fuel left',value:`${fmt(remaining,0)} m/s`},
      {label:'Flight time',value:`${fmt(craft.elapsed,0)} s`},
    ]}>{close=><>
      <p>The burn clock uses simulated seconds. Delivered and planned burn values are in m/s; the worksheet orbit is a prediction.</p>
      <div className="row cruise-wrap"><button className="btn" disabled={!canCoast} onClick={()=>{if(cue&&coastTo(cue.at)){close();controls.pause(true);}}}>Coast to burn point</button><button className="btn" disabled={!canReplan} onClick={replan}>Recalculate burn cue</button>
      {echoFlying?<button className="btn" onClick={()=>{stopEcho();close();}}>Take over</button>:escaped?<button className="btn primary" disabled={controls.throttle>0} onClick={()=>{close();settle('cruise');}}>Begin cruise</button>:<button className="btn" disabled={!canReplan||!cue} onClick={()=>{close();letEchoFly();}}>Let ECHO fly</button>}</div>
      {cue&&<progress aria-label="Departure burn progress" value={Math.min(burnDv,cue.dv)} max={cue.dv}/>}
      {notice&&<p role="status">{notice}</p>}
      <button className="btn" disabled={echoFlying} onClick={()=>void endAttempt(close)}>End attempt</button>
    </>}</FlightReadings>
    <FlightToolbar title="Departure · parking orbit" status={echoFlying ? 'ECHO flying the burn' : phase} controls={controls}>
      <p>The dashed line shows the worksheet’s parking orbit. The blue dot marks the burn point. Aim along the blue heading line before coasting to the burn point. Resume, then use the throttle to deliver the planned Δv.</p>
      <p>After the burn, the transfer model uses the outgoing escape velocity from your flown orbit. The burn clock runs in simulated seconds.</p>
      <p>The flight budget includes {fmt(initial.climbAllowance, 0)} m/s for the reference climb beyond the standard surface-escape estimate. The ascent and all orbital burns are charged at their flown Δv.</p>
    </FlightToolbar>
    {!echoFlying && <div className="prologue-controls">
      <div className="row">
        <FlightButton label="Rotate left" action="left" icon="↶" shortcut="← A" controls={controls} />
        <FlightButton label="Rotate right" action="right" icon="↷" shortcut="→ D" controls={controls} />
      </div>
      <FlightThrottle controls={controls} />
    </div>}
  </div>;
}
