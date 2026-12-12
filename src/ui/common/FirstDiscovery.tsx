import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useGame } from '../../game/store';
import { discoveryProgress } from '../../game/engagement';
import { startRun } from './widgets';
import { practiceSnapshot, leaveFlightPractice } from './flightPractice';
import { CrewPortrait } from './CrewPortrait';
import { focusAndReveal } from './focus';

export function startFirstDiscovery() {
  const s = useGame.getState(), back = practiceSnapshot();
  startRun(316, { ...s.settings, difficulty: 'cadet', formulas: true, survival: false, freeRoam: true, freeRoamGuidance: false, challenges: [], showTruth: false, campaignRun: false, flightPractice: undefined }, 1, () => {
    useGame.setState({ firstDiscovery: true, practiceReturn: back, phase: 'play', screen: 'pendulum', schoolOpen: null, schoolSession: null, tutorial: { ...useGame.getState().tutorial, active: false }, storyQueue: [], echo: [] });
  });
}
export function FirstDiscovery() {
  const s = useGame(), p = discoveryProgress(s);
  const active = s.firstDiscovery || s.journeyDiscovery;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (active && p.stage !== 'measure' && !document.querySelector('[aria-modal="true"]')) { heading.current?.focus({preventScroll:true}); heading.current?.scrollIntoView({block:'start'}); }
  }, [p.stage, active]);
  if (!active) return null;
  // On the real expedition the guide talks as a crew pop-up at the bottom of the screen; Flight School keeps the full card.
  if (s.journeyDiscovery && !s.firstDiscovery) {
    const hide = () => s.set({ journeyDiscovery: false });
    return p.stage === 'measure'
      ? <CrewPop name="Saquibus" title="First, measure gravity" onClose={hide}
          text="Time about 10 full swings, then keep the reading. Set the string and read its length on the ruler first."
          actions={<button className="btn primary small" onClick={() => focusAndReveal(document.querySelector('[aria-label="Length scale hairline in metres"]'))}>Find the ruler</button>} />
      : <CrewPop done name="Saquibus" title="Gravity measured ✓" onClose={hide}
          text="Send it to the Sheet when you're happy. Two or three more readings make the average more trustworthy."
          actions={<><button className="btn primary small" onClick={() => focusAndReveal(document.querySelector('[data-send-sheet="g"]'))}>Send gravity to the Sheet</button><button className="btn small" onClick={() => s.go('hub')}>Back to camp</button></>} />;
  }
  const words = {
    measure: ['Make one measurement', 'Set the string, read its length on the ruler, release the bob and time about 10 full swings. Then keep the reading.'],
    predict: ['Ask a question you can test', 'You saved a measurement yourself. In “Try a different swing” below, choose a different string length and make a forecast. A longer string should swing more slowly.'],
    test: ['Try your prediction with the real rig', 'Measure the changed string, release the bob and time another run. Keep the new reading to compare it with your forecast. Matching endpoints and a small release still matter.'],
    reflect: ['You have evidence to think about', 'Read the comparison below. Agreement supports this prediction under these conditions; disagreement is a reason to inspect the length, timing or model. You can revise and try again.'],
  }[p.stage];
  return <section className="panel panel-pad stack first-discovery" aria-label="Your first discovery">
    <div className="row first-discovery-who"><CrewPortrait who={p.stage === 'measure' ? 'tomas' : 'june'} size={36} /><span className="meter-label">{p.stage === 'measure' ? 'Saquibus' : 'Freyr'} · first discovery{s.firstDiscovery ? ' · practice' : ''}</span></div>
    <h2 ref={heading} tabIndex={-1}>{words[0]}</h2><p>{words[1]}</p>
    <button className="btn primary guide-glow" onClick={() => focusAndReveal(document.querySelector(p.stage === 'predict' || p.stage === 'reflect' ? '[aria-label="Pendulum field trial"]' : '[aria-label="Length scale hairline in metres"]'))}>{p.stage === 'predict' ? 'Open the swing trial' : p.stage === 'reflect' ? 'Review my comparison' : 'Find the ruler'}</button>
    {p.baseline && <p className="callout tip">From your first kept baseline reading, a 1 kg payload would weigh approximately {p.baseline.value.toFixed(2)} N here. Its mass remains 1 kg. This uses your estimate of gravity; it is not an independent accuracy check. Gravity helps us understand the thrust needed to leave.</p>}
    {s.firstDiscovery && <details><summary>Why this matters on the journey</summary><p>The crew needs a model they can trust to plan the journey home: handle an instrument, record evidence, make a prediction and test it.</p></details>}
    {s.firstDiscovery ? <>
      <div className="row cruise-wrap"><button className="btn small" onClick={leaveFlightPractice}>Return to my previous screen</button><button className="btn small ghost" onClick={() => s.set({ firstDiscovery: false, screen: 'hub' })}>Explore this practice camp freely</button></div>
      <p className="faint">No deadline or required pace. Access offers larger controls, swing counting and slow practice. Your previous expedition is kept separately. If you explore freely, the menu offers a return to it. This exercise supplies no measured answers.</p>
    </> : <>
      <div className="row cruise-wrap"><button className="btn small ghost" onClick={()=>s.set({journeyDiscovery:false})}>Hide this guide</button></div>
    </>}
  </section>;
}

/** A crew member speaking in a small pop-up at the bottom of the screen. */
function CrewPop({ name, title, text, actions, onClose, done }: { done?: boolean; name: string; title: string; text: string; actions: ReactNode; onClose: () => void }) {
  return createPortal(<section className={`crew-pop panel${done ? ' done' : ''}${document.querySelector('.pendulum-steps') ? ' over-controls' : ''}`} role="status" aria-label={`${name}: ${title}`}>
    <CrewPortrait who="tomas" size={44} />
    <div className="crew-pop-body">
      <div className="crew-pop-name">{name}</div>
      <b className="crew-pop-title">{title}</b>
      <p>{text}</p>
      <div className="row cruise-wrap">{actions}</div>
    </div>
    <button className="btn small ghost crew-pop-x" aria-label="Hide" onClick={onClose}>✕</button>
  </section>, document.body);
}
