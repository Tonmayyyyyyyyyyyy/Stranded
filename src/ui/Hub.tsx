import { Icon, type IconName } from './common/Icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from './common/widgets';
import { placeStationLabels } from './common/stationLabels';
import { shadowAvailable } from '../game/shadowObservation';
import { DEG } from '../engine/constants';
import { auroraStorm } from '../engine/aurora';
import { auroraView } from '../game/auroraWatch';
import { clock } from '../game/clock';
import { activeMission } from '../game/missions';
import { currentWorld } from '../game/sim';
import { useGame, type Screen } from '../game/store';
import { paintSky } from '../render/paint';
import { drawCampLight, drawRocks, drawStation, type Station, type StationKind } from '../render/stations';
import { makeLandscape } from '../render/terrain';
import { drawBlowingSand, drawCampGround, WIND } from '../render/campGround';
import { desertFrame, leaveDesert } from '../game/desertTakes';
import { desertOptions, inDesertLight } from '../render/desertScene';
import { CanvasView } from './common/CanvasView';
import { glowScreen } from '../game/screenInfo';
import { navigationProgress } from '../game/readiness';
import { variantOf } from '../engine/chapters';
import { lifeSupportEnd } from '../game/survival';
import { useGameTime } from './common/widgets';
import type { GameState } from '../game/store';

/** Which stations already gave the Sheet their main value. */
function stationDone(s: Pick<GameState, 'sheet' | 'identified'>, screen: string) {
  if (screen === 'pendulum') return !!s.sheet.g;
  if (screen === 'hill' || screen === 'gnomon') return !!s.sheet.R1;
  if (screen === 'rover') return !!s.sheet.dPar;
  if (screen === 'observatory') return s.identified;
  return false;
}

/** Frost creeps in from the edges as life support runs down. Purely visual. */
function CampFrost() {
  const t = useGameTime(1);
  const s = useGame();
  const { system: sys } = currentWorld();
  if (s.tutorial.active || s.settings.freeRoam) return null;
  const frac = Math.max(0, Math.min(1, (lifeSupportEnd(s, sys) - t) / sys.lifeSupport));
  const cold = Math.max(0, Math.min(1, (0.35 - frac) / 0.35));
  if (cold <= 0) return null;
  return <div className="camp-frost" aria-hidden="true" style={{ opacity: 0.15 + 0.65 * cold }} />;
}

interface HubStation extends Station {
  label: string;
  icon: IconName;
  screen: Screen;
}

export function Hub() {
  const [stationList,setStationList]=useState(false);
  // Small screens start with only nearby and next labels so the camp stays readable.
  const [labelMode, setLabelMode] = useState<'all' | 'contextual' | 'off'>(() => window.innerWidth < 700 ? 'contextual' : 'all');
  const [labelsOpen, setLabelsOpen] = useState(false);
  const glow = useGame(glowScreen);
  const sheet = useGame(s => s.sheet);
  const identified = useGame(s => s.identified);
  const gs = { sheet, identified };
  const progress = navigationProgress(sheet, variantOf(currentWorld().system.features));
  const crewBubble = useGame(s => !s.settings.freeRoam && !s.tutorial.active);
  const unread = useGame(s => s.logs.filter(id => !s.narrativeArchive.read.includes(id)).length);
  const sceneRef=useRef<HTMLDivElement>(null);
  const { system: sys, catalog } = currentWorld();
  const photoSite=useGame(s=>s.camp?.coordinate)??sys.site;
  const survival = useGame((s) => s.settings.survival);
  const chapter = useGame((s) => s.chapter);
  const freeRoam = useGame((s) => !!s.settings.freeRoam);
  const go = useGame((s) => s.go);
  const next = useGame((s) => activeMission(s));
  const land = useMemo(() => makeLandscape(sys.seed, sys.hillHeight), [sys]);
  const reduceMotion = useGame((s) => (s.accessibility.reducedFlicker || s.accessibility.reducedMotion || !!s.settings.skyReducedFlicker)) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stations = useMemo<HubStation[]>(() => {
    const list: HubStation[] = [
      { kind: 'observatory', az: 118 * DEG, alt: -2.6 * DEG, size: 7 * DEG, label: 'Observatory', icon: 'telescope', screen: 'observatory' },
      { kind: 'pendulum', az: 143 * DEG, alt: -4.5 * DEG, size: 6.5 * DEG, label: 'Pendulum rig', icon: 'pendulum', screen: 'pendulum' },
      { kind: 'ship', az: 166 * DEG, alt: -6 * DEG, size: 15 * DEG, label: 'Ship · Progress sheet', icon: 'launch', screen: 'sheet' },
      { kind: 'rover', az: 190 * DEG, alt: -3.2 * DEG, size: 4.2 * DEG, label: 'Rover · parallax', icon: 'rover', screen: 'rover' },
      { kind: 'solar', az: 197 * DEG, alt: -7 * DEG, size: 4 * DEG, label: 'Camp resources', icon: 'solar', screen: 'resources' },
      { kind: 'gnomon', az: 178 * DEG, alt: -8.5 * DEG, size: 0.1 * DEG, label: 'Surface map', icon: 'map', screen: 'map' },
      { kind: 'hill', az: land.hillAz, alt: land.ridges[1].alt(land.hillAz) - 0.2 * DEG, size: 2.2 * DEG, label: 'The hill', icon: 'hill', screen: 'hill' },
    ];
    if (survival) list.push({ kind: 'workshop' as StationKind, az: 207 * DEG, alt: -3 * DEG, size: 5 * DEG, label: 'Workshop', icon: 'workshop', screen: 'workshop' });
    if (chapter === 2 || freeRoam) list.push({ kind: 'probe', az: 130 * DEG, alt: -3.4 * DEG, size: 5 * DEG, label: 'Probe bay', icon: 'probe', screen: 'probe' });
    if (shadowAvailable(sys)) list.push({ kind: 'gnomon', az: 154 * DEG, alt: -3.6 * DEG, size: 3.5 * DEG, label: 'Shadow stick', icon: 'pendulum', screen: 'gnomon' });
    return list;
  }, [land, survival, chapter, freeRoam, sys]);
  useEffect(() => leaveDesert, []);
  const tagRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cam = useRef({ az: 165 * DEG, drag: null as null | { x: number; az: number }, scale: 1 });

  return (
    <div className="screen camp-scene" ref={sceneRef}>
      <CanvasView cullWhenOffscreen photoSource="Camp landscape" photoLocation={`Camp · ${(photoSite.lat / DEG).toFixed(3)}° latitude, ${(photoSite.lon / DEG).toFixed(3)}° longitude`}
        tabIndex={0} role="img" aria-label="Camp panorama. Left and right arrows turn the view; Tab selects a station."
        onKeyDown={e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); cam.current.az += (e.key === "ArrowLeft" ? -5 : 5) * DEG; } }}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture(e.pointerId);
          cam.current.drag = { x: e.clientX, az: cam.current.az };
        }}
        onPointerMove={(e) => {
          const d = cam.current.drag;
          if (d) cam.current.az = d.az - ((e.clientX - d.x) * (e.currentTarget.width / Math.max(1, e.currentTarget.getBoundingClientRect().width))) / cam.current.scale;
        }}
        onPointerUp={() => (cam.current.drag = null)}
        draw={({ ctx, w, h, dpr, now, dt }) => {
          const portrait = h > w;
          const camera = { az: cam.current.az, alt: (portrait ? 14 : 9) * DEG, fov: (portrait ? 75 : 100) * DEG, w, h };
          const state = useGame.getState();
          const aurora = state.tutorial.active || !auroraStorm(sys, clock.t) ? [] : auroraView(sys, state, land, clock.t, reduceMotion ? 0 : now / 1000).ribbons;
          let detailed = false;
          // Chapter 1 is a desert: its sky and ground share one light.
          const desert = chapter === 1 ? desertOptions(ctx, camera, sys, catalog, land, clock.t, now, stations) : null;
          const { scene, P, lighting, colors } = paintSky(ctx, camera, sys, catalog, land, clock.t, now, dpr, desert ? { aurora, ...desert.options } : { aurora,
            drawGround: (proj, look, sunAlt, light) => (detailed = !!light && drawCampGround(ctx, camera, proj.scale, land, look, light, sunAlt, stations)) });
          if (desert) detailed = desert.drawn.ground;
          cam.current.scale = P.scale;
          const ground = colors.ground;
          // The detailed ground brings its own stones, shadows and lamplight.
          if (!detailed) { drawRocks(ctx, P, sys.seed, ground, scene.sunAltDeg, lighting); drawCampLight(ctx, P, 166 * DEG, scene.sunAltDeg); }
          const drawStations=(ctx: CanvasRenderingContext2D)=>stations.map((st) => {
            const e = state.surface.economy;
            const station = st.kind === 'solar' && e ? { ...st, panelAngle: e.panelAngle ?? undefined, dust: e.dust } : st;
            const top = drawStation(ctx, P, station, ground, scene.sunAltDeg, now, lighting, colors);
            return top && top.x>=-30*dpr && top.x<=w+30*dpr ? top : null;
          });
          if (desert) {
            const wind = desertFrame(sys.seed, dt, { sunAlt: scene.sunAltDeg, rate: clock.paused ? 0 : clock.rate }, WIND[0] * Math.cos(camera.az) - WIND[1] * Math.sin(camera.az) > 0);
            if (desert.drawn.ground) drawBlowingSand(ctx, camera, P.scale, scene.sun, scene.sunAltDeg, desert.star, stations.find((q) => q.kind === 'ship'), wind, now);
          }
          let anchors: ReturnType<typeof drawStations> = [];
          if (desert?.drawn.sky) inDesertLight(ctx, w, h, scene.sunAltDeg, desert.star, (c) => { anchors = drawStations(c); }); else anchors = drawStations(ctx);
          // The label preference changes annotations only, never station access or scene geometry.
          const visible = anchors.map((anchor, i) => labelMode === 'all' || labelMode === 'contextual' && !!anchor && (stations[i].screen === glow || stations[i].screen === next?.screen || stations[i].screen === 'sheet' || stations[i].screen === 'pendulum' || Math.abs(anchor.x - w / 2) < w * .17));
          const labeledAnchors = anchors.map((anchor, i) => visible[i] ? anchor : null);
          const root=sceneRef.current, origin=root?.getBoundingClientRect();
          const obstacles=origin?Array.from(root?.closest('.game-screen')?.querySelectorAll<HTMLElement>('.missions,.camp-controls,.camp-bubble-menu,.game-screen>.nav,.game-screen>.echo')??[]).map(el=>{const r=el.getBoundingClientRect();return {x:r.x-origin.x,y:r.y-origin.y,width:r.width,height:r.height};}):[];
          const sizes=tagRefs.current.map(el=>({width:el?.offsetWidth??150,height:el?.offsetHeight??40}));
          const hud=root?.closest('.game-screen')?.querySelector('.hud')?.getBoundingClientRect();
          const topEdge=hud?Math.max(12,hud.bottom-(origin?.top??0)+8):12;
          const placements=placeStationLabels(labeledAnchors.map((p,i)=>({x:p?p.x/dpr:-9999,y:p?p.y/dpr:-9999,...(p?sizes[i]:{width:0,height:0})})),{x:12,y:topEdge,width:Math.max(0,Math.min(w/dpr,origin?.width??w/dpr)-24),height:Math.max(0,Math.min(h/dpr,origin?.height??h/dpr)-topEdge-12)},obstacles);
          placements.forEach((box,i)=>{
            const el=tagRefs.current[i],anchor=labeledAnchors[i];if(!el)return;
            el.style.visibility=box&&anchor?'visible':'hidden';el.style.pointerEvents=box&&anchor?'auto':'none';
            if(box&&anchor){el.style.transform=`translate(${box.x}px,${box.y}px)`;ctx.strokeStyle='#a7c5db85';ctx.lineWidth=dpr;ctx.beginPath();ctx.moveTo((box.x+box.width/2)*dpr,(box.y+box.height)*dpr);ctx.lineTo(anchor.x,anchor.y);ctx.stroke();}
          });
          // Ground fog at the bottom for depth.
          const fog = ctx.createLinearGradient(0, h * 0.75, 0, h);
          fog.addColorStop(0, 'rgba(0,0,0,0)');
          fog.addColorStop(1, 'rgba(0,0,0,0.45)');
          ctx.fillStyle = fog;
          ctx.fillRect(0, h * 0.75, w, h * 0.25);
        }}
      />
      <CampFrost />
      <div className="camp-controls camp-bubbles" role="group" aria-label="Camp controls">
        <button className="camp-bubble" aria-label="Station labels" aria-expanded={labelsOpen} title="Station labels" onClick={()=>setLabelsOpen(!labelsOpen)}><Icon name="layers" size={18}/></button>
        <button className="camp-bubble" aria-label={`Camp stations · ${stations.length}`} title="Camp stations" onClick={()=>setStationList(true)}><Icon name="map" size={18}/></button>
        {crewBubble&&<button className="camp-bubble" aria-label={`Open the crew cabin${unread?` · ${unread} unread logs`:''}`} title="Crew cabin" onClick={()=>go('crew')}><Icon name="crew" size={18}/>{unread>0&&<span className="camp-bubble-dot" aria-hidden="true"/>}</button>}
        {labelsOpen&&<div className="camp-bubble-menu panel" role="radiogroup" aria-label="Camp labels">{([['all','All labels'],['contextual','Nearby & next'],['off','No labels']] as const).map(([v,t])=><button key={v} role="radio" aria-checked={labelMode===v} className={`btn small ghost${labelMode===v?' active':''}`} onClick={()=>{setLabelMode(v);setLabelsOpen(false);}}>{t}</button>)}</div>}
      </div>
      {stationList&&<Modal onClose={()=>setStationList(false)}><h2>Camp stations</h2><p>Choose a station, or pan the camp view to find it in the landscape.</p><div className="station-list">{stations.map(st=><button key={st.screen} className="btn" onClick={()=>{setStationList(false);go(st.screen);}}><Icon name={st.icon} size={18}/>{st.label}</button>)}</div></Modal>}
      {stations.map((st, i) => (
        <button
          key={st.screen}
          ref={(el) => void (tagRefs.current[i] = el)}
          className="hotspot"
          data-tut={`hotspot-${st.screen === 'sheet' ? 'ship' : st.screen}`}
          style={{ transform: 'translate(-9999px,0)' }}
          onClick={() => go(st.screen)}
        >
          <span className={`tag ${glow === st.screen ? 'next' : ''}${stationDone(gs, st.screen) ? ' done' : ''}`}>
            <Icon name={st.icon} size={18}/>{st.label}{st.screen === 'sheet' && progress.logged > 0 && <span className="tag-count">{progress.logged}/{progress.total}</span>}{stationDone(gs, st.screen) && <span className="tag-done" aria-label="done">✓</span>}
          </span>
          <span className="stem" />
        </button>
      ))}
    </div>
  );
}
