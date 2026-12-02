import { CrewPresence } from './Crew';
import { useMemo, useRef, useState } from 'react';
import { Modal } from './common/widgets';
import { placeStationLabels } from './common/stationLabels';
import { shadowAvailable } from '../game/shadowObservation';
import { DEG } from '../engine/constants';
import { auroraStorm } from '../engine/aurora';
import { auroraView } from '../game/auroraWatch';
import { clock } from '../game/clock';
import { activeMission } from '../game/missions';
import { useMode } from '../game/modes';
import { isCadetExpedition } from '../game/cadetGuidance';
import { currentWorld } from '../game/sim';
import { useGame, type Screen } from '../game/store';
import { skyColors } from '../render/color';
import { paintSky } from '../render/paint';
import { drawCampLight, drawRocks, drawStation, type Station, type StationKind } from '../render/stations';
import { makeLandscape } from '../render/terrain';
import { CanvasView } from './common/CanvasView';

interface HubStation extends Station {
  label: string;
  icon: string;
  screen: Screen;
}

export function Hub() {
  const [stationList,setStationList]=useState(false);
  const sceneRef=useRef<HTMLDivElement>(null);
  const { system: sys, catalog } = currentWorld();
  const photoSite=useGame(s=>s.camp?.coordinate)??sys.site;
  const survival = useGame((s) => s.settings.survival);
  const chapter = useGame((s) => s.chapter);
  const freeRoam = useGame((s) => !!s.settings.freeRoam);
  const go = useGame((s) => s.go);
  const next = useGame((s) => activeMission(s));
  const cadetQuiet = useGame((s) => isCadetExpedition(s) && s.settings.cadetGuidance === false);
  const guidance = useMode().missions !== 'off' && !cadetQuiet;
  const land = useMemo(() => makeLandscape(sys.seed, sys.hillHeight), [sys]);
  const reduceMotion = useGame((s) => (s.accessibility.reducedFlicker || s.accessibility.reducedMotion || !!s.settings.skyReducedFlicker)) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stations = useMemo<HubStation[]>(() => {
    const list: HubStation[] = [
      { kind: 'observatory', az: 118 * DEG, alt: -2.6 * DEG, size: 7 * DEG, label: 'Observatory', icon: '🔭', screen: 'observatory' },
      { kind: 'pendulum', az: 143 * DEG, alt: -4.5 * DEG, size: 6.5 * DEG, label: 'Pendulum rig', icon: '⏱', screen: 'pendulum' },
      { kind: 'ship', az: 166 * DEG, alt: -6 * DEG, size: 15 * DEG, label: 'Ship · Progress sheet', icon: '🛰', screen: 'sheet' },
      { kind: 'rover', az: 190 * DEG, alt: -3.2 * DEG, size: 4.2 * DEG, label: 'Rover · parallax', icon: '🚙', screen: 'rover' },
      { kind: 'solar', az: 197 * DEG, alt: -7 * DEG, size: 4 * DEG, label: 'Camp resources', icon: '☀', screen: 'resources' },
      { kind: 'gnomon', az: 178 * DEG, alt: -8.5 * DEG, size: 0.1 * DEG, label: 'Surface map', icon: '🗺', screen: 'map' },
      { kind: 'hill', az: land.hillAz, alt: land.ridges[1].alt(land.hillAz) - 0.2 * DEG, size: 2.2 * DEG, label: 'The hill', icon: '⛰', screen: 'hill' },
    ];
    if (survival) list.push({ kind: 'workshop' as StationKind, az: 207 * DEG, alt: -3 * DEG, size: 5 * DEG, label: 'Workshop', icon: '🔧', screen: 'workshop' });
    if (chapter === 2 || freeRoam) list.push({ kind: 'probe', az: 130 * DEG, alt: -3.4 * DEG, size: 5 * DEG, label: 'Probe bay', icon: '🛰', screen: 'probe' });
    if (shadowAvailable(sys)) list.push({ kind: 'gnomon', az: 154 * DEG, alt: -3.6 * DEG, size: 3.5 * DEG, label: 'Shadow stick', icon: '📐', screen: 'gnomon' });
    return list;
  }, [land, survival, chapter, freeRoam, sys]);
  const tagRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cam = useRef({ az: 165 * DEG, drag: null as null | { x: number; az: number }, scale: 1 });

  return (
    <div className="screen camp-scene" ref={sceneRef}>
      <CanvasView photoSource="Camp landscape" photoLocation={`Camp · ${(photoSite.lat / DEG).toFixed(3)}° latitude, ${(photoSite.lon / DEG).toFixed(3)}° longitude`}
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
        draw={({ ctx, w, h, dpr, now }) => {
          const portrait = h > w;
          const camera = { az: cam.current.az, alt: (portrait ? 14 : 9) * DEG, fov: (portrait ? 75 : 100) * DEG, w, h };
          const state = useGame.getState();
          const aurora = state.tutorial.active || !auroraStorm(sys, clock.t) ? [] : auroraView(sys, state, land, clock.t, reduceMotion ? 0 : now / 1000).ribbons;
          const { scene, P } = paintSky(ctx, camera, sys, catalog, land, clock.t, now, dpr, { aurora });
          cam.current.scale = P.scale;
          const ground = skyColors(scene.sunAltDeg, !!sys.features.real).ground;
          drawRocks(ctx, P, sys.seed, ground, scene.sunAltDeg);
          drawCampLight(ctx, P, 166 * DEG, scene.sunAltDeg);
          const anchors=stations.map((st) => {
            const e = state.surface.economy;
            const station = st.kind === 'solar' && e ? { ...st, panelAngle: e.panelAngle ?? undefined, dust: e.dust } : st;
            const top = drawStation(ctx, P, station, ground, scene.sunAltDeg, now);
            return top && top.x>=-30*dpr && top.x<=w+30*dpr ? top : null;
          });
          const root=sceneRef.current, origin=root?.getBoundingClientRect();
          const obstacles=origin?Array.from(root?.parentElement?.querySelectorAll<HTMLElement>('.missions,.crew-presence,.camp-stations-open')??[]).map(el=>{const r=el.getBoundingClientRect();return {x:r.x-origin.x,y:r.y-origin.y,width:r.width,height:r.height};}):[];
          const sizes=tagRefs.current.map(el=>({width:el?.offsetWidth??150,height:el?.offsetHeight??40}));
          const hud=root?.parentElement?.querySelector('.hud')?.getBoundingClientRect();
          const topEdge=Math.max(76,(hud?.bottom??0)-(origin?.top??0)+8);
          const placements=placeStationLabels(anchors.map((p,i)=>({x:p?p.x/dpr:-9999,y:p?p.y/dpr:-9999,...(p?sizes[i]:{width:0,height:0})})),{x:12,y:topEdge,width:Math.max(0,Math.min(w/dpr,origin?.width??w/dpr)-24),height:Math.max(0,Math.min(h/dpr,origin?.height??h/dpr)-topEdge-12)},obstacles);
          placements.forEach((box,i)=>{
            const el=tagRefs.current[i],anchor=anchors[i];if(!el)return;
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
      <CrewPresence />
      <button className="btn panel camp-stations-open" onClick={()=>setStationList(true)}>Camp stations · {stations.length}</button>
      {stationList&&<Modal onClose={()=>setStationList(false)}><h2>Camp stations</h2><p>Choose a station, or pan the camp view to find it in the landscape.</p><div className="station-list">{stations.map(st=><button key={st.screen} className="btn" onClick={()=>{setStationList(false);go(st.screen);}}>{st.icon} {st.label}</button>)}</div></Modal>}
      {stations.map((st, i) => (
        <button
          key={st.screen}
          ref={(el) => void (tagRefs.current[i] = el)}
          className="hotspot"
          data-tut={`hotspot-${st.screen === 'sheet' ? 'ship' : st.screen}`}
          style={{ transform: 'translate(-9999px,0)' }}
          onClick={() => go(st.screen)}
        >
          <span className={`tag ${guidance && next?.screen === st.screen ? 'next' : ''}`}>
            {st.icon} {st.label}
          </span>
          <span className="stem" />
        </button>
      ))}
    </div>
  );
}
