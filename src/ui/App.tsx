import { DiscoveryMomentHost } from './common/DiscoveryMoment';
import { CrewWelcomeHost } from './common/CrewWelcome';
import { guardSaveTabs } from '../game/saveStorage';
import { dialogOpen } from './common/dialogFocus';
import { ResumeRecapHost } from './common/ResumeRecap';
import { SharedExpeditionHost } from './common/SharedExpedition';
import { startOffline } from '../game/offline';
import { PresentationHost } from './common/PresentationHost';
import { AccessLauncher } from './common/AccessibilitySettings';
import { isPresentationPaused } from '../game/presentationPause';
import { personalColors } from '../render/personalColors';
import { ACCENTS } from '../game/expeditionRecord';
import { RegionalHop } from './launch/RegionalHop';
import { SchoolRewardFeedback } from './SchoolRewards';
import { useEffect } from 'react';
import { flushPacing, pacingInput, tickPacing } from '../game/pacingRecorder';
import { clock } from '../game/clock';
import { advance, currentWorld, fastForward } from '../game/sim';
import { botMeasure, COMPETENT } from '../engine/solver';
import { makeRng } from '../engine/rng';
import { disposeAudio, startAmbient } from '../game/audio';
import { useGame } from '../game/store';
import { ToastHost } from './common/widgets';
import { SharpEyeFeedback } from './common/SharpEye';
import { Game } from './Game';
import { Intro } from './Intro';
import { Prologue } from './Prologue';
import { Ascent } from './launch/Ascent';
import { Departure } from './launch/Departure';
import { StoryHost } from './StoryScene';
import { Results } from './launch/Results';
import { FoldTransit } from './launch/FoldNavigation';
import { Flight } from './launch/Flight';
import { Title } from './Title';
import { Tutorial } from './tutorial/Tutorial';
import { FlightSchool } from './FlightSchool';

if (import.meta.env.DEV) {
  // Test hooks for automated browser checks (dev server only).
  Object.assign(window, {
    __game: useGame,
    __clock: clock,
    __tut: { tutorial: () => import('../game/tutorial'), steps: () => import('./tutorial/steps') },
    __ff: (t: number) => fastForward(t),
    __botFill: () => {
      const { system } = currentWorld();
      const { primaries } = botMeasure(system, COMPETENT, makeRng(7));
      useGame.setState({ sheet: primaries, identified: true });
    },
  });
}

export default function App() {
  useEffect(() => { window.dispatchEvent(new Event('stranded-ready')); }, []);
  useEffect(startOffline, []);
  useEffect(guardSaveTabs, []);
  const appearance=useGame(s=>s.appearance);
  useEffect(()=>{personalColors.accent=ACCENTS[appearance.color]??ACCENTS.blue;personalColors.patch=appearance.patch;document.documentElement.style.setProperty('--personal-accent',personalColors.accent);},[appearance]);
  const regionalHop = useGame(s => !!s.hop?.regional);
  const phase = useGame((s) => s.phase);
  const runId = useGame((s) => s.runId);
  const tutorial = useGame((s) => s.tutorial.active);
  const school = useGame((s) => s.schoolOpen);
  useEffect(()=>{
    let completed=false;
    const focus=()=>{
      if(completed||dialogOpen()||document.activeElement!==document.body)return;
      const destination=document.querySelector<HTMLElement>('.screen h1,.screen h2,.screen[role=region]');
      if(destination){completed=true;destination.tabIndex=-1;destination.focus({preventScroll:true});}
    };
    const observer=new MutationObserver(focus);observer.observe(document.body,{childList:true,subtree:true});focus();
    const timer=setTimeout(()=>observer.disconnect(),2000);return()=>{clearTimeout(timer);observer.disconnect();};
  },[phase,runId]);

  // One simulation loop for the whole game, independent of which canvas is shown.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let saveTimer = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      tickPacing(now, dt, document.visibilityState === 'visible' && document.hasFocus());
      if (!document.hidden && !isPresentationPaused()) advance(dt);
      saveTimer += dt;
      if (saveTimer > 3) {
        saveTimer = 0;
        if (!flushPacing()) useGame.setState({ savedT: clock.t });
      }
    };
    raf = requestAnimationFrame(loop);
    const save = () => { if (!flushPacing()) useGame.setState({ savedT: clock.t }); };
    const rebase = () => { flushPacing(); last = performance.now(); };
    const pacingGesture = () => pacingInput(performance.now());
    window.addEventListener('focus', rebase);
    window.addEventListener('blur', rebase);
    document.addEventListener('visibilitychange', rebase);
    window.addEventListener('pointermove', pacingGesture, { passive: true });
    window.addEventListener('wheel', pacingGesture, { passive: true });
    window.addEventListener('pagehide', save);
    const firstGesture = () => {
      pacingGesture();
      startAmbient();
    };
    window.addEventListener('pointerdown', firstGesture);
    window.addEventListener('keydown', firstGesture);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('focus', rebase);
      window.removeEventListener('blur', rebase);
      document.removeEventListener('visibilitychange', rebase);
      window.removeEventListener('pointermove', pacingGesture);
      window.removeEventListener('wheel', pacingGesture);
      window.removeEventListener('pointerdown', firstGesture);
      window.removeEventListener('keydown', firstGesture);
      disposeAudio();
    };
  }, []);

  return (
    <>
      {phase === 'title' && <Title />}
      {phase === 'prologue' && <Prologue key={`${runId}-opening`} />}
      {phase === 'intro' && <Intro />}
      {phase === 'play' && <Game key={`${runId}-game`} />}
      {phase === 'ascent' && <Ascent key={`${runId}-ascent`} />}
      {phase === 'departure' && <Departure key={`${runId}-departure`} />}
      {phase === 'flight' && <Flight />}
      {phase === 'fold' && <FoldTransit key={runId} />}
      {phase === 'landing' && <Prologue key={`${runId}-landing`} arrival />}
      {phase === 'hop' && (regionalHop ? <RegionalHop key={`${runId}-regional-hop`} /> : <Prologue key={`${runId}-hop`} hop />)}
      {phase === 'results' && <Results />}
      {tutorial && <Tutorial />}
      {school && <FlightSchool recommendedChapter={school.chapter} initialCrash={school.crash} onClose={() => useGame.setState({ schoolOpen: null })} />}
      {phase !== 'title' && phase !== 'prologue' && <StoryHost />}
      <CrewWelcomeHost />
      <DiscoveryMomentHost />
      <ResumeRecapHost key={`${runId}-recap`} />
      <PresentationHost />
      <AccessLauncher />
      <ToastHost />
      <SharpEyeFeedback />
      <SchoolRewardFeedback />
      <SharedExpeditionHost />
    </>
  );
}
