import { useEffect, useLayoutEffect, useState } from 'react';
import { useGame } from '../../game/store';
import { clock } from '../../game/clock';
import { resumeRecap } from '../../game/resumeRecap';
import { holdPresentation } from '../../game/presentationPause';
import { Modal } from './widgets';
import { SpeechControls } from './SpeechControls';
import { stopSpeech } from '../../game/speech';

function Recap({ onClose }: { onClose: () => void }) {
  const [recap] = useState(() => resumeRecap(useGame.getState(), clock.t));
  useLayoutEffect(() => { const release = holdPresentation(); return () => { release(); stopSpeech(); }; }, []);
  return <Modal top onClose={onClose} className="recap-modal">
    <div className="meter-label">Previously on your expedition · day {recap.day.toFixed(2)}</div>
    <h2>{recap.title}</h2>
    <p className="recap-objective">{recap.objective}</p>
    <dl className="recap-list"><dt>Last kept observation</dt><dd>{recap.reading}</dd><dt>Next scheduled operation</dt><dd>{recap.event}</dd>
      {recap.forecast && <><dt>Your open prediction</dt><dd>{recap.forecast}</dd></>}
      <dt>Rover</dt><dd>{recap.rover}</dd><dt>Plant & reserves</dt><dd>{recap.plant}<br />{recap.supplies}</dd>
    </dl>
    {recap.question && <blockquote><b>A question you brought back</b><p>{recap.question.observation}</p><p>{recap.question.question}</p></blockquote>}
    <SpeechControls text={[recap.title, recap.objective, recap.reading, recap.event, recap.forecast, recap.rover, recap.plant, recap.supplies, recap.question?.question].filter(Boolean).join('\n')} />
    <button autoFocus className="btn primary" onClick={onClose}>Resume expedition</button>
    <p className="faint">Nothing advanced while this recap was open. Your observations and choices are where you left them.</p>
  </Modal>;
}
export function ResumeButton({ onResume, label = 'Previously on…', className = 'btn small' }: { onResume?: () => void; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return <><button className={className} onClick={() => setOpen(true)}>{label}</button>{open && <Recap onClose={() => { setOpen(false); onResume?.(); }} />}</>;
}
export function ResumeRecapHost() {
  const [open, setOpen] = useState(() => { const s = useGame.getState(); return s.savedT > 0 && !s.debriefSeen && !['title', 'intro', 'prologue'].includes(s.phase) && !s.tutorial.active; });
  useEffect(() => {
    let hiddenAt = 0;
    const changed = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 10 * 60_000 && useGame.getState().phase !== 'title') setOpen(true);
    };
    document.addEventListener('visibilitychange', changed);
    return () => document.removeEventListener('visibilitychange', changed);
  }, []);
  return open ? <Recap onClose={() => setOpen(false)} /> : null;
}
