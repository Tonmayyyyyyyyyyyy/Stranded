// Everything on screen while the player is inside the dead cabin: thin film bars,
// ECHO's words as subtitles, and one thing to press. The scene itself carries the
// rest, so there are no instruments here.
import { useEffect, useRef } from 'react';
import { CALLS, DARK, type WakePhase } from '../../game/wakeCabin';

export interface CabinHudProps {
  phase: WakePhase; t: number; pull: number; gaps: number[]; calls: number;
  line: string; paused: boolean; toggleHolds: boolean;
  onHold: (on: boolean) => void; onCall: () => void; onSkip: () => void; onPause: () => void;
}

export function CabinHud(p: CabinHudProps) {
  const live = useRef(p); live.current = p;
  const latched = useRef(false);
  const hold = (on: boolean) => { const q = live.current; if (!q.paused || !on) q.onHold(on); };
  const latch = () => { latched.current = !latched.current; hold(latched.current); };
  useEffect(() => {
    const act = (e: KeyboardEvent) => [' ', 'Enter', 'ArrowDown', 's', 'S'].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as Element | null)?.closest?.('button:not(.cabin-act), input, select, textarea');
    const down = (e: KeyboardEvent) => {
      const q = live.current;
      if (q.paused || !act(e)) return;
      if (q.phase === 'handle') { e.preventDefault(); if (!e.repeat) { if (q.toggleHolds) latch(); else hold(true); } }
      else if (q.phase === 'call') { e.preventDefault(); if (!e.repeat) q.onCall(); }
    };
    const up = (e: KeyboardEvent) => { if (act(e) && !live.current.toggleHolds) hold(false); };
    const let_go = () => { if (!live.current.toggleHolds) hold(false); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('pointerup', let_go); window.addEventListener('pointercancel', let_go); window.addEventListener('blur', let_go);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('pointerup', let_go); window.removeEventListener('pointercancel', let_go); window.removeEventListener('blur', let_go); live.current.onHold(false); };
  }, []);
  const calling = p.phase === 'call';
  return (
    <div className={`cabin-hud${calling ? ' calling' : ''}`} onPointerDown={calling && !p.paused ? (e) => { if (!(e.target as Element).closest('button')) p.onCall(); } : undefined}>
      <div className="cabin-bar top" /><div className="cabin-bar bottom" />
      {p.phase === 'dark' && p.t > DARK.lamp + 0.5 && p.t < DARK.cut - 0.8 && <div className="cabin-log mono">POD 1 · THERMAL JOINT FAULT</div>}
      <div className={`cabin-low${p.phase === 'handle' ? ' pull' : ''}`}>
        <div aria-live="polite">{p.line && <p key={p.line} className="cabin-sub"><span className="mono">ECHO</span>{p.line}</p>}</div>
        <div className="cabin-row">
        {p.phase === 'handle' && p.t > 1.2 && (
          <button className="cabin-act" disabled={p.paused} aria-label="Pull the handle to restart ECHO. Press and hold."
            onPointerDown={(e) => { e.preventDefault(); if (p.toggleHolds) latch(); else hold(true); }} onContextMenu={(e) => e.preventDefault()}>
            <i style={{ width: `${p.pull * 100}%` }} /><span>{p.toggleHolds ? 'Tap to pull the handle' : 'Hold to pull the handle'}</span><kbd>Space</kbd>
          </button>
        )}
        {calling && (
          <button className="cabin-act call" disabled={p.paused} onPointerDown={(e) => { e.preventDefault(); p.onCall(); }} onClick={(e) => { if (e.detail === 0) p.onCall(); }}>
            <span>Planet’s in the window</span><kbd>Space</kbd>
          </button>
        )}
        {(calling || p.phase === 'stop') && (
          <div className="cabin-count mono" role="status" aria-label={`${p.calls} of ${CALLS} passes called`}>
            {Array.from({ length: CALLS }, (_, i) => <span key={i}>{i > 0 && <small>{p.gaps[i - 1] ? `${p.gaps[i - 1].toFixed(1)} s` : ''}</small>}<b className={i < p.calls ? 'on' : ''} /></span>)}
          </div>
        )}
        </div>
      </div>
      <div className="cabin-corner">
        <button className="btn small ghost" onClick={p.onPause} aria-label="Pause">Ⅱ</button>
        <button className="btn small ghost" onClick={p.onSkip}>Skip scene</button>
      </div>
    </div>
  );
}
