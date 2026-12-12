import { useEffect, useRef } from 'react';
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
  // On the real expedition the first discovery ends with the first kept reading; the forecast experiment is Flight School's.
  if (s.journeyDiscovery && !s.firstDiscovery && p.stage !== 'measure') return <section className="panel panel-pad stack first-discovery done" aria-label="Your first discovery">
    <div className="row"><CrewPortrait who="tomas" size={48} /><span className="meter-label">Saquibus · first discovery</span></div>
    <h2 ref={heading} tabIndex={-1}>Gravity measured ✓</h2>
    <p>That's your first real number. Two or three more readings make the average more trustworthy. When you're happy, send gravity to the Sheet.</p>
    <div className="row cruise-wrap"><button className="btn primary guide-glow" onClick={() => focusAndReveal(document.querySelector('[data-send-sheet="g"]'))}>Send gravity to the Sheet</button><button className="btn small" onClick={()=>s.go('hub')}>Back to camp</button></div>
  </section>;
  const words = {
    measure: ['Make one measurement', 'Set the string, read its length on the ruler, release the bob and time about 10 full swings. Then keep the reading.'],
    predict: ['Ask a question you can test', 'You saved a measurement yourself. In “Try a different swing” below, choose a different string length and make a forecast. A longer string should swing more slowly.'],
    test: ['Try your prediction with the real rig', 'Measure the changed string, release the bob and time another run. Keep the new reading to compare it with your forecast. Matching endpoints and a small release still matter.'],
    reflect: ['You have evidence to think about', 'Read the comparison below. Agreement supports this prediction under these conditions; disagreement is a reason to inspect the length, timing or model. You can revise and try again.'],
  }[p.stage];
  return <section className="panel panel-pad stack first-discovery" aria-label="Your first discovery">
    <div className="row"><CrewPortrait who={p.stage === 'measure' ? 'tomas' : 'june'} size={48} /><span className="meter-label">{p.stage === 'measure' ? 'Saquibus' : 'Freyr'} · first discovery · {s.firstDiscovery ? 'unscored practice' : 'your expedition'}</span></div>
    <h2 ref={heading} tabIndex={-1}>{words[0]}</h2><p>{words[1]}</p>
    <button className="btn primary guide-glow" onClick={() => focusAndReveal(document.querySelector(p.stage === 'predict' || p.stage === 'reflect' ? '[aria-label="Pendulum field trial"]' : '[aria-label="Length scale hairline in metres"]'))}>{p.stage === 'predict' ? 'Open the swing trial' : p.stage === 'reflect' ? 'Review my comparison' : 'Find the ruler'}</button>
    {p.baseline && <p className="callout tip">From your first kept baseline reading, a 1 kg payload would weigh approximately {p.baseline.value.toFixed(2)} N here. Its mass remains 1 kg. This uses your estimate of gravity; it is not an independent accuracy check. Gravity helps us understand the thrust needed to leave.</p>}
    <details><summary>Why this matters on the journey</summary><p>The crew needs a model they can trust to plan the journey home. You have already begun the same process: handle an instrument, record evidence, make a prediction and test it. For small swings at unchanged local gravity, the period scales with the square root of length; changing length, timing endpoints or amplitude carelessly can spoil the comparison.</p></details>
    {s.firstDiscovery ? <>
      <div className="row cruise-wrap"><button className="btn small" onClick={leaveFlightPractice}>Return to my previous screen</button><button className="btn small ghost" onClick={() => s.set({ firstDiscovery: false, screen: 'hub' })}>Explore this practice camp freely</button></div>
      <p className="faint">No deadline or required pace. Access offers larger controls, swing counting and slow practice. Your previous expedition is kept separately. If you explore freely, the menu offers a return to it. This exercise supplies no measured answers.</p>
    </> : <>
      <p className="faint">These are real observations for this expedition. Its clock, supplies and difficulty rules still apply. Repeat independent readings to judge scatter, then enter an uncertainty before using gravity in your model. The swing trial is optional.</p>
      <div className="row cruise-wrap"><button className="btn small" onClick={()=>s.go('hub')}>Back to camp</button><button className="btn small ghost" onClick={()=>s.set({journeyDiscovery:false})}>Continue without this guide</button></div>
    </>}
  </section>;
}
