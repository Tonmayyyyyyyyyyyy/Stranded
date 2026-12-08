import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../game/store';
import { CREW } from '../../game/narrativeState';
import { SCREEN_INFO, canRestoreGuide, nextStep } from '../../game/screenInfo';
import { isCadetExpedition } from '../../game/cadetGuidance';
import { holdPresentation } from '../../game/presentationPause';
import { CrewPortrait } from './CrewPortrait';

/** The "i" button: what this place is for, who looks after it, and what to do next. */
export function ScreenInfoButton() {
  const s = useGame();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { setOpen(false); }, [s.screen]);
  useEffect(() => {
    if (!open) return;
    const release = holdPresentation();
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', away); window.addEventListener('keydown', key);
    return () => { release(); window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key); };
  }, [open]);
  const info = SCREEN_INFO[s.screen];
  if (!info) return null;
  const step = nextStep(s);
  const lead = info.lead;
  const who = lead === 'echo' ? 'ECHO' : CREW[lead].name.split(' ')[0];
  const restore = canRestoreGuide(s);
  const cadetHidden = isCadetExpedition(s) && s.settings.cadetGuidance === false;
  return <div className="screen-info" ref={box}>
    <button className={`panel hud-block btn screen-info-button${open ? ' on' : ''}`} aria-expanded={open} aria-label={`About ${info.title}`} title="What is this place?" onClick={() => setOpen(!open)}><span aria-hidden="true">i</span></button>
    {open && <section className="panel panel-pad screen-info-panel" role="dialog" aria-label={`About ${info.title}`}>
      <div className="row screen-info-head">
        <CrewPortrait who={lead} size={44} />
        <div><div className="meter-label">{lead === 'echo' ? 'ECHO' : `Looked after by ${who}`}</div><h2>{info.title}</h2></div>
        <button className="btn small ghost screen-info-close" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
      </div>
      <ul>{info.features.map(f => <li key={f}>{f}</li>)}</ul>
      {step && <div className="screen-info-next">
        <div className="meter-label">Next step</div>
        <p>{step.text}</p>
        {step.screen && step.screen !== s.screen && <button className="btn primary small" onClick={() => { setOpen(false); s.go(step.screen!); }}>Take me there</button>}
      </div>}
      {restore && <button className="btn small" onClick={() => { s.set({ journeyDiscovery: true, journeySheetSeen: true }); setOpen(false); s.go('hub'); }}>Bring back {CREW.tomas.name.split(' ')[0]}’s guide</button>}
      {cadetHidden && <button className="btn small" onClick={() => { s.set({ settings: { ...s.settings, cadetGuidance: true } }); setOpen(false); }}>Turn guidance back on</button>}
    </section>}
  </div>;
}
