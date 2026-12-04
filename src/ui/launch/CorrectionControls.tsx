import { useEffect, useRef, useState } from 'react';
import { angleDifference } from '../../engine/attitude';
import { DEG } from '../../engine/constants';
import { CRUISE_BURN_RATE, stepCorrection, type CorrectionCraft } from '../../engine/cruiseCorrection';
import { norm } from '../../engine/vec';
import { setRumble, stopRumble } from '../../game/audio';
import { fmt } from '../../game/format';
import { drawStarship } from '../../render/ship';
import { CanvasView } from '../common/CanvasView';
import { FlightButton, FlightThrottle, FlightToolbar, useFlightControls } from '../common/FlightControls';
import './flightVisual.css';

export function CorrectionControls({ initial, heading, dv, budget, sensitivity = 1, onSave, onCommit }: {
  initial: CorrectionCraft; heading: number; dv: number; budget: number; sensitivity?: number;
  onSave?: (craft: CorrectionCraft) => void; onCommit: (craft: CorrectionCraft) => void;
}) {
  const live = useRef(initial);
  const [view, setView] = useState(initial);
  const save = useRef(onSave);
  save.current = onSave;
  const controls = useFlightControls({ initiallyPaused: true, thrustControl: 'throttle' });
  const lastSave = useRef(0);
  const dev = import.meta.env.DEV;
  useEffect(() => {
    if (dev) Object.assign(window, { __correction: live });
    const show = setInterval(() => setView(live.current), 80);
    const persist = () => save.current?.(live.current);
    window.addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', persist);
    return () => {
      clearInterval(show);
      stopRumble();
      window.removeEventListener('pagehide', persist);
      document.removeEventListener('visibilitychange', persist);
    };
  }, [dev]);
  useEffect(() => {
    if (controls.paused) { save.current?.(live.current); stopRumble(); }
  }, [controls.paused]);
  const error = angleDifference(heading, view.heading) / DEG;
  return <section className="panel panel-pad stack correction-console" aria-label="Correction cockpit">
    <FlightToolbar inline title="Correction cockpit" status={Math.abs(error) < 1 ? 'Aligned with burn marker' : `Burn marker ${fmt(Math.abs(error), 1)}° to your ${error > 0 ? 'left' : 'right'}`} controls={controls}>
      <p>Rotate toward the blue burn marker. Build the planned Δv with the throttle, then cut thrust and commit. Any thrust spent while off-heading uses fuel and changes the resulting course.</p>
      <p>The left/right readout locates the marker relative to your ship’s nose. Turn toward it to reduce that angle.</p>
    </FlightToolbar>
    <dl className="correction-live-instruments" aria-label="Live correction instruments">
      <div><dt>Plan</dt><dd>{fmt(dv,1)} m/s</dd></div><div><dt>Delivered vector</dt><dd>{fmt(norm(view.vector),1)} m/s</dd></div>
      <div><dt>Fuel remaining</dt><dd>{fmt(Math.max(0,budget-view.spent),1)} m/s</dd></div>
    </dl>
    <CanvasView className="correction-view" role="img" aria-label="Ship heading and planned burn direction" draw={({ ctx, w, h, dpr, dt, now }) => {
      if (!controls.paused && dt > 0) {
        const seconds = dt * CRUISE_BURN_RATE;
        const input = controls.input.current;
        const turn = (Number(input.left) - Number(input.right)) * sensitivity * 38 * DEG * dt;
        live.current = stepCorrection(live.current, seconds, live.current.heading + turn, controls.throttle, budget);
        setRumble(controls.throttle * 0.42, 0.2);
        if (now - lastSave.current > 1000) { lastSave.current = now; save.current?.(live.current); }
      }
      ctx.fillStyle = '#080e19';
      ctx.fillRect(0, 0, w, h);
      const x = w / 2, y = h / 2, radius = Math.min(w, h) * .4;
      ctx.strokeStyle = '#314866'; ctx.lineWidth = dpr;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, 2 * Math.PI); ctx.stroke();
      ctx.strokeStyle = '#79c4ff'; ctx.lineWidth = 2 * dpr;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + radius * Math.cos(heading), y - radius * Math.sin(heading)); ctx.stroke();
      drawStarship(ctx, x, y, Math.PI / 2 - live.current.heading, 28 * dpr,
        { now, shield: false, light: 1, ambientDensity:0,thrust: controls.paused || live.current.spent >= budget ? 0 : controls.throttle });
    }} />
    <div className="row cruise-wrap correction-steering">
      <FlightButton label="Rotate left" action="left" icon="↶" shortcut="← A" controls={controls} />
      <FlightButton label="Rotate right" action="right" icon="↷" shortcut="→ D" controls={controls} />
      {[-1, 1].map((amount) => <button className="btn small" key={amount} onClick={() => {
        const next = { ...live.current, heading: live.current.heading + amount * DEG };
        live.current = next; setView(next); save.current?.(next);
      }} disabled={!controls.paused}>Aim 1° {amount > 0 ? 'left' : 'right'}</button>)}
    </div>
    <FlightThrottle controls={controls} />
    <p className="faint">Fuel spent {fmt(view.spent,1)} m/s · diagram shows commanded direction, with craft enlarged.</p>
    <div className="row"><button className="btn primary" disabled={!controls.paused && controls.throttle > 0} onClick={() => {
      controls.release();
      onCommit(live.current);
    }}>Commit flown correction</button></div>
  </section>;
}
