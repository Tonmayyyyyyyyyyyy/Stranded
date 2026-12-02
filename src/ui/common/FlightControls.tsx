import { AccessButton } from './AccessButton';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createFlightInput, flightSensitivity, type FlightAction } from '../../game/flightInput';
import { stopRumble } from '../../game/audio';
import { useGame } from '../../game/store';
import { Modal, Toggle } from './widgets';

type ThrustControl = 'off' | 'burn' | 'throttle';

export function useFlightControls({ onChute, initiallyPaused = false, thrustControl = 'off' }: {
  onChute?: () => void;
  initiallyPaused?: boolean;
  thrustControl?: ThrustControl;
}) {
  const control = useMemo(createFlightInput, []);
  const input = useRef(control.held);
  const [held, setHeld] = useState({ ...control.held });
  const [throttleSetting, setThrottleSetting] = useState(0);
  const [paused, setPaused] = useState(initiallyPaused);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const chute = useRef(onChute);
  chute.current = onChute;
  const thrustMode = useRef(thrustControl);
  thrustMode.current = thrustControl;
  const setControl = useCallback((action: FlightAction, source: string, on: boolean) => {
    if (on && (pausedRef.current || (action === 'thrust' && thrustMode.current === 'off'))) return;
    if (control.set(action, source, on)) setHeld({ ...control.held });
  }, [control]);
  const toggleControl = useCallback((action: FlightAction) => {
    if (pausedRef.current || (action === 'thrust' && thrustMode.current === 'off')) return;
    control.toggle(action); setHeld({ ...control.held });
  }, [control]);
  const setThrottle = useCallback((percent: number) => {
    if (pausedRef.current || thrustMode.current !== 'throttle') return;
    control.setThrottle(percent);
    setThrottleSetting(control.throttleSetting);
    if (control.throttle === 0) stopRumble();
  }, [control]);
  const cutThrottle = useCallback(() => {
    control.cutThrottle();
    setThrottleSetting(0);
    setHeld({ ...control.held });
    stopRumble();
  }, [control]);
  const release = useCallback(() => {
    control.clear();
    setThrottleSetting(0);
    setHeld({ ...control.held });
    stopRumble();
  }, [control]);
  const pause = useCallback((value: boolean) => {
    pausedRef.current = value;
    if (value) release();
    setPaused(value);
  }, [release]);
  useEffect(() => {
    const actionFor = (key: string): FlightAction | null =>
      ['arrowleft', 'a'].includes(key) ? 'left' : ['arrowright', 'd'].includes(key) ? 'right' : (
        key === 'arrowup' || key === ' ' || (key === 'w' && thrustMode.current === 'burn') ? 'thrust' : null
      );
    const key = (e: KeyboardEvent, on: boolean) => {
      const target = e.target as Element | null;
      const k = e.key.toLowerCase();
      const throttleStep = thrustMode.current === 'throttle' && (k === 'w' || k === 's');
      const editable = target?.closest('input, select, textarea, [contenteditable="true"]');
      if (on && (e.metaKey || e.ctrlKey || e.altKey || target?.closest('[data-flight-reading]') ||
        (editable && !(throttleStep && target?.closest('.flight-throttle'))) ||
        (target?.closest('button') && (k === ' ' || k === 'enter')))) return;
      const action = actionFor(k);
      if (action) {
        e.preventDefault();
        if (useGame.getState().accessibility.toggleHolds) { if (on && !e.repeat) toggleControl(action); return; }
        // A held key must be released and pressed again after a cut or pause.
        if (!on || action !== 'thrust' || !e.repeat) setControl(action, `key-${k}`, on);
      } else if (on && !e.repeat && throttleStep) {
        e.preventDefault();
        setThrottle(control.throttleSetting + (k === 'w' ? 5 : -5));
      } else if (on && k === 'p' && !e.repeat && !pausedRef.current) chute.current?.();
    };
    const down = (e: KeyboardEvent) => key(e, true);
    const up = (e: KeyboardEvent) => key(e, false);
    const blur = () => pause(true);
    const visibility = () => { if (document.hidden) pause(true); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    window.addEventListener('stranded-pause', blur);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      window.removeEventListener('stranded-pause', blur);
      document.removeEventListener('visibilitychange', visibility);
      control.clear();
      stopRumble();
    };
  }, [control, pause, setControl, setThrottle, toggleControl]);
  return {
    input, held, paused, pause, setControl, toggleControl, release, throttleSetting, setThrottle, cutThrottle,
    get throttle() { return control.throttle; },
  };
}

export function FlightThrottle({ controls }: { controls: ReturnType<typeof useFlightControls> }) {
  const activePercent = controls.held.thrust ? 100 : controls.throttleSetting;
  return <div className="flight-throttle panel" role="group" aria-label="Engine throttle">
    <label className="flight-throttle-slider">
      <span>Throttle</span>
      <span className="mono">{activePercent}%</span>
      <input type="range" aria-label="Throttle" min={0} max={100} step={1} value={controls.throttleSetting}
        aria-valuetext={`${controls.throttleSetting}%`} disabled={controls.paused}
        onChange={(e) => controls.setThrottle(e.currentTarget.valueAsNumber)} />
    </label>
    <button type="button" className="btn amber" disabled={controls.paused} onClick={() => controls.setThrottle(100)}>Full</button>
    <button type="button" className="btn" disabled={controls.paused} onClick={controls.cutThrottle}>Cut</button>
  </div>;
}

export function FlightButton({ label, action, controls, icon, shortcut, burn = false }: {
  label: string; action: FlightAction; controls: ReturnType<typeof useFlightControls>; icon: string; shortcut: string; burn?: boolean;
}) {
  const toggle = useGame(s => s.accessibility.toggleHolds);
  const set = (source: string, on: boolean) => controls.setControl(action, source, on);
  if (toggle) return <button type="button" className={`flight-button ${burn ? 'flight-burn' : ''} ${controls.held[action] ? 'held' : ''}`} aria-label={`${label} · tap to toggle`} aria-pressed={controls.held[action]} disabled={controls.paused} onKeyDown={e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }} onClick={() => controls.toggleControl(action)}><span className="flight-button-icon" aria-hidden="true">{icon}</span><span>{label}</span><small>{controls.held[action] ? 'Tap to release' : 'Tap to hold'}</small></button>;
  return <button type="button" className={`flight-button ${burn ? 'flight-burn' : ''} ${controls.held[action] ? 'held' : ''}`}
    aria-label={label} aria-pressed={controls.held[action]} disabled={controls.paused}
    onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); set(`pointer-${e.pointerId}`, true); }}
    onPointerUp={(e) => set(`pointer-${e.pointerId}`, false)}
    onPointerCancel={(e) => set(`pointer-${e.pointerId}`, false)}
    onLostPointerCapture={(e) => set(`pointer-${e.pointerId}`, false)}
    onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); set(`button-${e.key}`, true); } }}
    onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); set(`button-${e.key}`, false); } }}
    onBlur={() => { set('button- ', false); set('button-Enter', false); }}
    onContextMenu={(e) => e.preventDefault()}>
    <span className="flight-button-icon" aria-hidden="true">{icon}</span><span>{label}</span><kbd>{shortcut}</kbd>
  </button>;
}

export function FlightToolbar({ title, status, controls, tools, children, inline = false, phase }: {
  title: string; status: string; controls: ReturnType<typeof useFlightControls>; tools?: ReactNode; children: ReactNode; inline?: boolean; phase?: string;
}) {
  const s = useGame();
  const [help, setHelp] = useState(false);
  const resume = () => { controls.pause(false); if (!inline) document.querySelector<HTMLElement>('.flight-screen')?.focus({ preventScroll: true }); };
  return <>
    <header className={inline ? "inline-flight-toolbar" : "flight-toolbar panel"}>
      <div className="flight-heading"><div><span className="meter-label">{title}</span><span className="flight-status">{controls.paused ? 'Flight paused · '+status : status}</span></div>{controls.paused&&!help&&<button className="btn small primary" onClick={resume}>Ready to fly</button>}</div>
      <div className="row">
        {tools}<AccessButton />
        <button className="btn small" onClick={() => controls.paused ? resume() : controls.pause(true)} aria-label={controls.paused ? 'Resume flight' : 'Pause flight'}>{controls.paused ? '▶ Resume' : 'Ⅱ Pause'}</button>
        <button className="btn small ghost" onClick={() => { controls.pause(true); setHelp(true); }}>Controls</button>
      </div>
    </header>
    {help && <Modal onClose={() => setHelp(false)}>
      <h2>Flight controls</h2>
      <p className="muted">Hold to steer. In powered flight the throttle stays where you set it. Pausing sets manual thrust to idle.</p>
      <dl className="kv">
        <dt>Steer</dt><dd>← → / A D</dd>
        {(!phase||phase==='descent')&&<><dt>Throttle in powered flight</dt><dd>Slider or W/S (5% steps)</dd><dt>Hold full thrust</dt><dd>↑ / Space</dd></>}
        {(!phase||phase==='deorbit')&&<><dt>Hold alignment burn</dt><dd>↑ / W / Space</dd></>}
        {(!phase||phase==='descent')&&<><dt>Parachute, during descent</dt><dd>P or its button</dd></>}
      </dl>
      {children}
      <label className="field">Steering sensitivity · {flightSensitivity(s.settings.flightSensitivity).toFixed(1)}×
        <input type="range" min="0.5" max="1.5" step="0.1" value={flightSensitivity(s.settings.flightSensitivity)} onChange={(e) => s.set({ settings: { ...s.settings, flightSensitivity: Number(e.target.value) } })} />
      </label>
      <Toggle on={s.settings.flightReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches}
        onChange={(value) => s.set({ settings: { ...s.settings, flightReducedMotion: value } })} label="Reduced flight motion" sub="Removes camera shake and entry flashes; keeps the flight instruments and trajectory visible." />
      <p className="faint" style={{ fontSize: 12 }}>Flight pauses when this window loses focus. Close these controls, then resume when ready.</p>
    </Modal>}
  </>;
}

export function FlightAssistDialog({ onCancel, onConfirm, reason='',hardMode=true }: { onCancel: () => void; onConfirm: () => void;reason?:string;hardMode?:boolean }) {
  return <Modal onClose={onCancel}>
    <h2>Continue with ECHO assistance?</h2>
    {reason&&<p>{reason} Flight is paused. You can keep manual control and resume when ready.</p>}
    <p>Your measurements and expedition will be preserved. {hardMode?'This journey becomes assisted and will not earn a hard-mode score, grade, achievement or challenge unlock.':'This flight will record ECHO assistance; practice is unscored.'} You can continue the story. Fuel costs and your measured navigation model still determine whether the transfer succeeds.</p>
    <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onCancel}>Keep manual control</button><button className="btn amber" onClick={onConfirm}>Continue assisted</button></div>
  </Modal>;
}
