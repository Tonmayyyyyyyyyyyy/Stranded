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
import { sheetStepActive } from '../game/journeyGuide';
import { glowScreen } from '../game/screenInfo';
import { setMusicContext } from '../game/audio';
import { currentWorld } from '../game/sim';
import { localFrame, toHorizontal, topocentric } from '../engine/sky';
import { DEG } from '../engine/constants';
import { navigationProgress } from '../game/readiness';
import { variantOf } from '../engine/chapters';
import type { GameState } from '../game/store';

function sheetFill(g: GameState) {
  const p = navigationProgress(g.sheet, variantOf(currentWorld().system.features));
  return p.total ? p.logged / p.total : 0;
}

const NAV: { screen: Screen; label: string; ico: IconName }[] = [
  { screen: 'hub', label: 'Camp', ico: 'camp' },
  { screen: 'crew', label: 'Crew', ico: 'crew' },
  { screen: 'observatory', label: 'Sky', ico: 'telescope' },
  { screen: 'sheet', label: 'Sheet', ico: 'sheet' },
  { screen: 'launch', label: 'Launch', ico: 'launch' },
  { screen: 'codex', label: 'Codex', ico: 'book' },
];

export function Game() {
  const firstDiscovery = useGame(s => s.firstDiscovery);
  const journeyDiscovery = useGame(s => s.journeyDiscovery);
  const gravityOnSheet = useGame(s => !!s.sheet.g);
  // The first discovery is over once gravity is on the Sheet: the camp card and its glow go away.
  useEffect(() => { if (journeyDiscovery && gravityOnSheet) useGame.getState().set({ journeyDiscovery: false }); }, [journeyDiscovery, gravityOnSheet]);
  const screen = useGame((s) => s.screen);
  const go = useGame((s) => s.go);
  const tutorial = useGame((s) => s.tutorial.active);
  const freeRoam = useGame(s => !!s.settings.freeRoam);
  const resourceNotice = useGame(s => s.surface.economy?.notice);
  const deliveredNotice = useRef(resourceNotice?.at);
  const economyReady = useGame(s => !!s.surface.economy);
  const legacyTask = useGame(s => s.surface.task);
  const stellar = useGame(s => s.chapter === 8);
  const sheetStep = useGame(sheetStepActive);
  const glow = useGame(glowScreen);
  // Stations without a nav tab are reached from Camp, so the Camp tab glows instead.
  const glowTab = glow && glow !== screen ? (NAV.some(n => n.screen === glow) ? glow : screen === 'hub' ? undefined : 'hub') : undefined;
  const [openStars, setOpenStars] = useState(false);
  const [launchWindow, setLaunchWindow] = useState<number | null>(null);
  const workspace=useRef<HTMLDivElement>(null);
  // Full-bleed layout: the scene fills the window and the bars float over it.
  // --nav-h tells floating panels and tool sides how much room the nav takes.
  const screenRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const root=screenRef.current;if(!root)return;
    const measure=()=>{const nav=root.querySelector<HTMLElement>(':scope>.nav');const h=nav?nav.getBoundingClientRect().height+parseFloat(getComputedStyle(nav).marginBottom||'0')+14:12;root.style.setProperty('--nav-h',`${Math.round(h)}px`);const guide=root.querySelector<HTMLElement>(':scope>.game-guide-slot');root.style.setProperty('--guide-h',`${Math.round(guide?.getBoundingClientRect().height??0)}px`);};
    const observer=new ResizeObserver(measure);observer.observe(root);const nav=root.querySelector(':scope>.nav');if(nav)observer.observe(nav);const guide=root.querySelector(':scope>.game-guide-slot');if(guide)observer.observe(guide);measure();
    return()=>observer.disconnect();
  },[screen,firstDiscovery]);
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

  // Music: night when the star is well below the camp horizon; the Sheet grows with the model.
  useEffect(() => {
    let cache = { at: -Infinity, night: false };
    setMusicContext(() => {
      if (Math.abs(clock.t - cache.at) > 600) {
        const { system: sys } = currentWorld();
        const sun = toHorizontal(topocentric(sys, 'star', clock.t, sys.site), localFrame(sys, clock.t, sys.site));
        cache = { at: clock.t, night: sun.alt < -6 * DEG };
      }
      const g = useGame.getState();
      return { night: cache.night, intensity: g.screen === 'sheet' ? sheetFill(g) : 0 };
    });
    return () => setMusicContext(() => ({ night: false, intensity: 0 }));
  }, []);
  // Leaving the Sheet by any route counts as having seen its explanation.
  const lastScreen = useRef(screen);
  useEffect(() => {
    const g = useGame.getState();
    if (lastScreen.current === 'sheet' && screen !== 'sheet' && g.journeyDiscovery && !g.journeySheetSeen) g.set({ journeySheetSeen: true });
    lastScreen.current = screen;
  }, [screen]);
  // First journey: ECHO points at the Sheet once; the prompt clears when it opens.
  useEffect(() => {
    if (!sheetStep) return;
    const g = useGame.getState();
    if (screen === 'sheet') { if (g.echo.some(l => l.id === ECHO.openSheet.id)) g.set({ echo: g.echo.filter(l => l.id !== ECHO.openSheet.id) }); }
    else g.say(ECHO.openSheet);
  }, [sheetStep, screen]);

  return (
    <div ref={screenRef} className={`screen game-screen${tutorial ? '' : ' full-bleed'}${firstDiscovery ? " first-discovery-screen" : ""}${journeyDiscovery?' first-journey-screen':''}${tutorial?' has-school-guide':''}`}>
      <div className="game-hud-slot"><Hud onLaunchWindow={(at) => { setLaunchWindow(at); go('launch'); }} /></div>
      <div className="game-workspace" ref={workspace}>
      <Suspense fallback={<div className="panel panel-pad" role="status">Opening instrument…</div>}>
      {screen === 'hub' && <Hub />}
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
          <button key={n.screen} data-tut={`nav-${n.label.toLowerCase()}`} aria-current={screen === n.screen ? 'page' : undefined} className={`btn ghost ${screen === n.screen ? 'active' : ''}${glowTab === n.screen ? ' quest' : ''}`} onClick={() => { if (n.screen === 'observatory') setOpenStars(stellar); go(n.screen); }}>
            <Icon className="ico" name={n.ico} size={21}/>
            {stellar && n.screen === 'launch' ? 'Fold' : n.label}
          </button>
        ))}
      </nav>}
      <ActCard />
    </div>
  );
}
