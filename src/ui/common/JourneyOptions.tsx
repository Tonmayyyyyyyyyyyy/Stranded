import { modeOf } from '../../game/modes';
import { useGame, type Screen } from '../../game/store';
import { activeMission } from '../../game/missions';
import { chapterOf } from '../../game/campaign';

/** Player-invoked alternatives, with no idle timer or hidden-answer diagnosis. */
export function JourneyOptions({ onNavigate }: { onNavigate?: () => void } = {}) {
  const s = useGame(), mission = activeMission(s);
  const explain = s.settings.formulas && !modeOf(s.settings.difficulty).formulasLocked && !s.settings.challenges?.includes('noFormula');
  const go = (screen: Screen) => { s.go(screen); onNavigate?.(); };
  if (s.tutorial.active || s.firstDiscovery) return null;
  const links: {screen:Screen;label:string;tradeoff:string}[] = mission?.id === 'gravity' ? [
    {screen:'pendulum',label:'Refine a gravity reading',tradeoff:'More cycles can reduce relative timing error. Repeats do not remove a shared length error.'},
    {screen:s.chapter===3?'gnomon':'hill',label:'Try the radius investigation',tradeoff:s.chapter===3?'Shadow measurements need the right geometry and synchronized observations.':'Climbing makes the horizon dip larger, but costs expedition time. Refraction still matters.'},
  ] : [
    {screen:'sheet',label:'Review the model you have',tradeoff:'Inspect dates, uncertainties and assumptions before deciding whether another observation is worth its time.'},
    {screen:'observatory',label:'Return to the sky',tradeoff:'Visibility, seeing and the timing of an event can determine which observation is useful next.'},
  ];
  return <details className="journey-options"><summary>Your question, your route home</summary><div className="stack">
    <p><b>The chapter’s question</b><br />{chapterOf(s.chapter).idea}</p>
    <p><b>Why the next step matters</b><br />{(explain ? mission?.why : mission?.short) ?? 'Review the model and reserves before committing to the journey home.'}</p>
    <p className="faint">You can change activity when it suits you. The expedition’s time and resource rules still apply.</p>
    {links.map(link=><div key={link.screen}><button className="btn small" onClick={()=>go(link.screen)}>{link.label}</button><p>{link.tradeoff}</p></div>)}
    <details><summary>Take a different kind of field break</summary><p>Scout a site, compose a photograph at camp, or visit the crew. These are optional activities, not a timer asking you to stop working.</p><div className="row cruise-wrap"><button className="btn small" onClick={()=>go('map')}>Scout the surface</button><button className="btn small" onClick={()=>go('hub')}>Look from camp</button><button className="btn small" onClick={()=>go('crew')}>Visit the crew</button></div></details>
    <details><summary>Deciding when the evidence is enough</summary><p>Repeated agreement shows repeatability. Check instrument resolution, shared errors, observing dates and the assumptions of your model. A longer parallax baseline usually gives a larger angular shift, but also needs a workable travel and charging plan. Inspect that itinerary before leaving.</p><p>You can operate the rover and ship yourself or use available assistance. Establish a procedure before delegating repetitive crew work. Hard-mode assistance and scoring rules remain visible at the decision.</p></details>
    <p><b>A comfortable stopping point</b><br />Keep a reading or a working model, then use Save & quit in the menu. Your recap will restore the question when you return. There is no absence penalty.</p>
  </div></details>;
}
