import { Icon, type IconName } from './common/Icon';
import { Crew } from './Crew';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clock } from '../game/clock';
import { economyFor } from '../game/economy';
import { checkMissions } from '../game/sim';
import { ECHO } from '../game/echo';
import { modeOf } from '../game/modes';
import { useGame, type Screen } from '../game/store';
import { Echo } from './Echo';
import { Hub } from './Hub';
import { Hud } from './Hud';
import { MissionPanel } from './MissionPanel';
import { Pendulum } from './tools/Pendulum';
import { Hill } from './tools/Hill';
const Observatory = lazy(() => import('./tools/Observatory').then(module => ({ default: module.Observatory })));
import { Rover } from './tools/Rover';
import { Sheet } from './sheet/Sheet';
import { FoldNavigation } from './launch/FoldNavigation';
import { Launch } from './launch/Launch';
import { Workshop } from './tools/Workshop';
import { Codex } from './Codex';
import { ActCard } from './ActCard';
const ProbeBay = lazy(() => import('./tools/ProbeBay').then(module => ({ default: module.ProbeBay })));
import { RoverDrive } from './tools/RoverDrive';
import { SurfaceMap } from './tools/SurfaceMap';
import { toast } from './common/widgets';
import { ResourceWorkshop } from './tools/ResourceWorkshop';
const Gnomon = lazy(() => import('./tools/Gnomon').then(module => ({ default: module.Gnomon })));
import { isCadetExpedition } from '../game/cadetGuidance';
import { dialogOpen } from './common/dialogFocus';
import { focusAndReveal } from './common/focus';

const NAV: { screen: Screen; label: string; ico: IconName }[] = [
  { screen: 'hub', label: 'Camp', ico: 'camp' },
  { screen: 'crew', label: 'Crew', ico: 'crew' },
  { screen: 'observatory', label: 'Sky', ico: 'telescope' },
  { screen: 'sheet', label: 'Sheet', ico: 'sheet' },
  { screen: 'launch', label: 'Launch', ico: 'launch' },
  { screen: 'codex', label: 'Codex', ico: 'book' },
];

export function Game() {
  const [sceneHost,setSceneHost]=useState<HTMLDivElement|null>(null);
  const gameRoot=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const root=gameRoot.current!;
    const measure=()=>{
      const height=Array.from(root.children).filter(el=>el.matches('.game-guide-slot,.echo,.game-feedback-slot,.nav')).reduce((sum,el)=>{
        const style=getComputedStyle(el);
        return sum+(style.display==='none'?0:el.getBoundingClientRect().height+parseFloat(style.marginTop||'0')+parseFloat(style.marginBottom||'0'));
      },0);
      root.style.setProperty('--game-underlay-h',`${height}px`);
      root.style.setProperty('--game-overhead-h',`${root.querySelector('.game-hud-slot')?.getBoundingClientRect().height??0}px`);
    };
    const resize=new ResizeObserver(measure);
    const observe=()=>{Array.from(root.children).forEach(el=>resize.observe(el));measure();};
    const mutation=new MutationObserver(observe);mutation.observe(root,{childList:true});observe();
    return()=>{resize.disconnect();mutation.disconnect();};
  },[]);
  const firstDiscovery = useGame(s => s.firstDiscovery);
  const journeyDiscovery = useGame(s => s.journeyDiscovery);
  const screen = useGame((s) => s.screen);
  const go = useGame((s) => s.go);
  const tutorial = useGame((s) => s.tutorial.active);
  const freeRoam = useGame(s => !!s.settings.freeRoam);
  const resourceNotice = useGame(s => s.surface.economy?.notice);
  const deliveredNotice = useRef(resourceNotice?.at);
  const economyReady = useGame(s => !!s.surface.economy);
  const legacyTask = useGame(s => s.surface.task);
  const stellar = useGame(s => s.chapter === 8);
  const [openStars, setOpenStars] = useState(false);
  const [launchWindow, setLaunchWindow] = useState<number | null>(null);
  const workspace=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=workspace.current!;
    let focused=false;
    const focus=()=>{
      if(focused||dialogOpen()||document.activeElement?.closest('.tut-card'))return;
      // Once a player is interacting with an instrument, later DOM updates
      // must not refocus its heading and scroll the active controls away.
      if(document.activeElement!==root&&root.contains(document.activeElement)){focused=true;return;}
      const target=root.querySelector('h1,h2,canvas[tabindex]');if(target){focused=true;focusAndReveal(target);}
    };
    const observer=new MutationObserver(focus);observer.observe(root,{childList:true,subtree:true});focus();
    const timer=setTimeout(()=>observer.disconnect(),2000);
    return()=>{clearTimeout(timer);observer.disconnect();};
  },[screen]);

  useLayoutEffect(() => {
    const s = useGame.getState();
    if (economyReady || tutorial || s.schoolSession || legacyTask) return;
    useGame.setState({ surface: { ...s.surface, economy: economyFor(s, clock.t), iceLoads: 0, iceQueue: [] } });
  }, [economyReady, tutorial, legacyTask]);

  useEffect(() => {
    if (resourceNotice && deliveredNotice.current !== resourceNotice.at) {
      deliveredNotice.current = resourceNotice.at;
      toast(resourceNotice.detail);
    }
  }, [resourceNotice]);

  useEffect(() => {
    const g = useGame.getState();
    if (!stellar && !g.journeyDiscovery && (!g.settings.freeRoam || g.settings.freeRoamGuidance)) g.say(isCadetExpedition(g) ? ECHO.welcomeCadet : g.settings.difficulty === 'navigator' && !g.settings.freeRoam ? ECHO.welcomeNavigator : modeOf(g.settings.difficulty).coaching ? ECHO.welcome : ECHO.welcomeQuiet);
    checkMissions();
  }, []);

  return (
    <div ref={gameRoot} className={`screen game-screen${firstDiscovery ? " first-discovery-screen" : ""}${journeyDiscovery?' first-journey-screen':''}${tutorial?' has-school-guide':''}`}>
      <div className="game-scene-backdrop" ref={setSceneHost} aria-hidden={screen!=='hub'}/>
      <div className="game-hud-slot"><Hud onLaunchWindow={(at) => { setLaunchWindow(at); go('launch'); }} /></div>
      <div className="game-workspace" ref={workspace}>
      <Suspense fallback={<div className="panel panel-pad" role="status">Opening instrument…</div>}>
      {screen === 'hub' && <Hub sceneHost={sceneHost}/>}
      {screen === 'crew' && <Crew />}
      {screen === 'pendulum' && <Pendulum />}
      {screen === 'hill' && <Hill />}
      {screen === 'observatory' && <Observatory startOnStars={openStars} />}
      {screen === 'rover' && <Rover />}
      {screen === 'sheet' && <Sheet />}
      {screen === 'launch' && (stellar ? <FoldNavigation openStars={() => { setOpenStars(true); go('observatory'); }} />
        : <Launch launchWindow={launchWindow} clearLaunchWindow={setLaunchWindow} />)}
      {screen === 'workshop' && <Workshop />}
      {screen === 'resources' && <ResourceWorkshop />}
      {screen === 'codex' && <Codex />}
      {screen === 'probe' && <ProbeBay />}
      {screen === 'map' && <SurfaceMap />}
      {screen === 'drive' && <RoverDrive />}
      {screen === 'gnomon' && <Gnomon />}
      </Suspense>
      </div>
      <div className={`game-guide-slot${screen==='hub'&&!tutorial?' camp-guide-slot':''}`} data-school-guide-slot role={screen==='hub'&&!tutorial?'region':undefined} aria-label={screen==='hub'&&!tutorial?'Camp guidance':undefined} tabIndex={screen==='hub'&&!tutorial?0:undefined}>
        {screen==='hub'&&!tutorial&&<MissionPanel/>}
      </div>
      {!tutorial && screen !== 'crew' && screen !== 'codex' && <Echo />}
      <div className="game-feedback-slot" data-feedback-slot />
      {(!firstDiscovery || screen !== 'pendulum') && <nav className="nav panel" data-tut="nav" aria-label="Expedition stations">
        {NAV.filter(n => n.screen !== 'crew' || !tutorial && !freeRoam).map((n) => (
          <button key={n.screen} data-tut={`nav-${n.label.toLowerCase()}`} aria-current={screen === n.screen ? 'page' : undefined} className={`btn ghost ${screen === n.screen ? 'active' : ''}`} onClick={() => { if (n.screen === 'observatory') setOpenStars(stellar); go(n.screen); }}>
            <Icon className="ico" name={n.ico} size={21}/>
            {stellar && n.screen === 'launch' ? 'Fold' : n.label}
          </button>
        ))}
      </nav>}
      <ActCard />
    </div>
  );
}
