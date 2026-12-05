import { AccessButton } from './AccessButton';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { activeDialog, subscribeDialogs, manageDialog, useDialogFocus } from './dialogFocus';
import { createPortal } from 'react-dom';
import { useGame, type Settings } from '../../game/store';
import { prepareWorld } from '../../game/world';
import { clock, subscribeClock } from '../../game/clock';
import { campDistances, terrainFor } from '../../game/surface';

/** A dialog. Closes on the backdrop, Esc or its ✕ when it has `onClose`; `top` puts it above the tutorial card. */
export function Modal({ children, onClose, top, className, label, descriptionId, access = true, closeLabel = 'Close', backdropClassName = '' }: { children: ReactNode; onClose?: () => void; top?: boolean; className?: string; label?: string; descriptionId?: string; access?: boolean; closeLabel?: string; backdropClassName?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more,setMore]=useState(false);
  useDialogFocus(ref, onClose);
  useEffect(()=>{
    const el=ref.current!;
    const measure=()=>setMore(el.scrollHeight-el.scrollTop-el.clientHeight>16);
    const resize=new ResizeObserver(measure), content=new MutationObserver(measure);
    resize.observe(el);content.observe(el,{childList:true,subtree:true});el.addEventListener('scroll',measure,{passive:true});measure();
    return()=>{resize.disconnect();content.disconnect();el.removeEventListener('scroll',measure);};
  },[]);
  // Rendered at the top of the page, so no parent's stacking (the HUD's) can bury it.
  return createPortal(
    <div className={`modal-back ${top ? 'top' : ''} ${backdropClassName}`} onPointerDown={(e) => {
      if(e.target===e.currentTarget&&onClose){e.preventDefault();onClose();}
    }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={label} aria-describedby={descriptionId} tabIndex={-1} onKeyDown={e => { if (!(e.target as Element).closest('[data-game-controls]')) e.stopPropagation(); }} className={`modal panel${className ? ` ${className}` : ''}`}>
        <div className="modal-actions">{more&&<span aria-hidden="true" className="modal-scroll-hint">More below ↓</span>}{access && <AccessButton />}{onClose && (
          <button type="button" className="modal-x btn ghost small" aria-label={closeLabel} onClick={onClose}>
            ✕
          </button>
        )}</div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Toggle({ on, onChange, label, sub, disabled = false }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch" aria-checked={on}
      disabled={disabled}
      className="toggle btn ghost"
      style={{ width: '100%', borderRadius: 0, padding: '10px 0' }}
      onClick={() => onChange(!on)}
    >
      <span style={{ textAlign: 'left' }}>
        <div style={{ fontWeight: 600 }}>{label}</div>
        {sub && (
          <div className="muted" style={{ fontSize: 12, fontWeight: 400, whiteSpace: 'normal' }}>
            {sub}
          </div>
        )}
      </span>
      <span className={`switch ${on ? 'on' : ''}`} />
    </button>
  );
}

/** Re-render at most `hz` times per second with the current game time. */
export function useGameTime(hz = 8) {
  const [t, setT] = useState(clock.t);
  useEffect(() => {
    const id = setInterval(() => setT(clock.t), 1000 / hz);
    return () => clearInterval(id);
  }, [hz]);
  return t;
}

/** Re-render when warp / pause state changes. */
export function useClockState() {
  return useSyncExternalStore(subscribeClock, () => `${clock.warpIndex}:${clock.paused}:${clock.realtime}`);
}

let toastSetter: ((s: string | null) => void) | null = null;
export function toast(msg: string) {
  toastSetter?.(msg);
}
export function ToastHost() {
  const dialog = useSyncExternalStore(subscribeDialogs, activeDialog);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    toastSetter = setMsg;
    return () => void (toastSetter = null);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(id);
  }, [msg]);
  const host = dialog ?? document.querySelector<HTMLElement>('[data-feedback-slot]') ?? document.body;
  return msg ? createPortal(<div data-live-feedback className={`toast panel${host !== document.body ? ' toast-inline' : ''}`} role="status">{msg}</div>, host) : null;
}

/**
 * Start a run. Building a solvable system can take a few seconds (the hard
 * chapters reject many), so say so on screen first instead of freezing.
 */
export function startRun(seed: number, settings: Settings, chapter = 1, onStarted?: () => void) {
  const el = document.createElement('div');
  el.className = 'charting';
  el.textContent = 'Charting a new star system…';
  document.body.appendChild(el);
  const controller = new AbortController();
  const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = 'Cancel charting';
  const previous = document.activeElement as HTMLElement | null;
  let closeFocus = () => {};
  const cancelCharting = () => { controller.abort(); closeFocus(); el.remove(); if (previous?.isConnected) previous.focus(); };
  cancel.onclick = cancelCharting;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Charting a new star system'); el.tabIndex = -1; el.appendChild(cancel);
  closeFocus = manageDialog(el, cancelCharting); cancel.focus();
  requestAnimationFrame(() =>
    setTimeout(async () => {
      try {
        const { system } = await prepareWorld(seed, settings.difficulty, chapter, controller.signal);
        useGame.getState().newGame(seed, settings, chapter);
        if (settings.freeRoam) {
          const terrain = terrainFor(system);
          const flat = terrain.features.find((f) => f.kind === 'flat')!;
          const x = (flat.x0 + flat.x1) / 2;
          clock.t = 1;
          clock.paused = true;
          useGame.setState({
            phase: 'play',
            screen: 'hub',
            savedT: 1,
            identified: true,
            camp: { x, landing: 'skipped', ...campDistances(terrain, x) },
          });
          clock.emit();
        }
        onStarted?.();
      } catch (error) {
        if (!controller.signal.aborted) toast(error instanceof Error ? error.message : 'Could not chart this system. Try again.');
      } finally {
        closeFocus();
        el.remove();
      }
    }, 30),
  );
}
