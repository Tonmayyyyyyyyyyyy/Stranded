import { buildScene } from '../../render/scene';
import { drawSky } from '../../render/skyDraw';
import { starRGB } from '../../render/paint';
import { contactShadow, surfaceLightingAt } from '../../render/lighting';
import './worldVisual.css';
import { drawEquipment, surfaceTexture } from '../../render/materials';
import { feedback } from '../../game/feedback';
import { recordHandling } from '../../game/handlingRecords';
import { CREW, dutyOperator } from '../../game/narrativeState';
import { ROVER_KWH_PER_EQUIVALENT_M } from '../../engine/resourceFlows';
import { inStorm } from '../../game/survival';
import { toast } from '../common/widgets';
import { clampSurface, coordinateAt, GROUND, groundAt, groundGrade, REGIONAL_SITES, REGION_LIMIT } from '../../engine/surfaceRegion';
import { roverStep, winchAnchor, type RoverInput, type RoverMotion } from '../../engine/roverMotion';
import { localRoverSpeed, plannedSurfaceTrip } from '../../game/surfaceTravel';
import { fieldNote } from '../../game/surfaceMissions';
import { eventActive, surfaceEvents, SURFACE_EVENT_NAME } from '../../game/surfaceWeather';
// Drive the rover yourself: side-on over the real terrain of the landing strip.
// Hold to drive, climbs slow you down, the battery drains with distance (and
// more on climbs), and game time passes as you go — warp it for long trips.
// The scanner reveals finds as you pass; stop beside one to pick it up.

import { useEffect, useMemo, useRef, useState } from 'react';
import { DEG, HOUR } from '../../engine/constants';
import { surfaceGravity } from '../../engine/measure';
import { starAltitude } from '../../engine/sky';
import { clock } from '../../game/clock';
import { FIND_TEXT, collectFind } from '../../game/finds';
import { fmt } from '../../game/format';
import { currentWorld, fastForward } from '../../game/sim';
import { useGame } from '../../game/store';
import { roverRange, STRIP, findsFor, terrainFor, relocateCamp, scanRoute, markSurfaceVisit } from '../../game/surface';
import { worldSkyColors } from '../../render/color';
import { drawRover } from '../../render/rover';
import { drawStarship } from '../../render/ship';
import { CanvasView } from '../common/CanvasView';
import { setInstrument, stopInstrument } from '../../game/audio';

const WARPS = [1, 10, 60, 240];
const WHEEL_R = 0.35; // m

/** Small visual bumps on top of the smooth strip profile (m). */
const bumps = (x: number) => 0.1 * Math.sin(x / 2.3) + 0.05 * Math.sin(x / 0.9 + 1.3) + 0.22 * Math.sin(x / 7.1 + 0.4);

export function RoverDrive() {
  const s = useGame();
  const { system: sys, catalog } = currentWorld();
  const tr = useMemo(() => terrainFor(sys), [sys]);
  const finds = useMemo(() => findsFor(sys.seed), [sys]);
  const g = surfaceGravity(sys);
  const campX = s.camp?.x ?? 0;
  const vmax = localRoverSpeed(s) / 3.6 * ((s.surface.roverImpacts ?? 0) >= 3 ? .7 : 1);
  const automatic = s.settings.difficulty === 'stargazer' || s.settings.difficulty === 'cadet';
  const tow = s.surface.tow;
  const [gear, setGear] = useState<RoverInput['gear']>('auto');
  const [throttle, setThrottle] = useState(100);
  const [lamps, setLamps] = useState(true);
  const [anchor, setAnchor] = useState<number>();
  const [notice, setNotice] = useState('');
  const [showRig, setShowRig] = useState(false);
  const reducedMotion = s.accessibility.reducedMotion || s.accessibility.reducedFlicker || (s.settings.flightReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [brake, setBrake] = useState(false);
  const leaving = useRef(false);
  const ground = (x: number) => tr.height(x) + bumps(x);
  // The slope the wheels climb: across the wheelbase, ignoring the small bumps
  // (the rocker-bogie rides over those).
  const climbSlope = (x: number) => groundGrade(tr, x);
  const st = useRef({
    x: clampSurface(s.surface.roverX ?? campX + 12),
    v: 0,
    face: 1,
    wheel: 0,
    battery: Math.min(roverRange(s), s.surface.roverBattery),
    hitch: tow?.hitch ?? 0,
    impacts: s.surface.roverImpacts ?? 0,
    stress: 0,
    obstruction: undefined as RoverMotion['obstruction'],
    dust: [] as { x: number; y: number; vx: number; vy: number; life: number }[],
    sync: 0,
  });
  const driveRecord=useRef({at:clock.t,from:st.current.x,battery:st.current.battery,impacts:st.current.impacts,distance:0,energy:0,maxHitch:0});
  function handling(towing=false) {
    const r=driveRecord.current,S=st.current;if(r.distance<100)return;
    const knocks=Math.max(0,S.impacts-r.impacts),quality=100-knocks*25-r.maxHitch*30;
    recordHandling(towing?'tow':'rover',`${s.runId}:drive:${r.at}:${r.from}`,quality,automatic,
      `${r.distance.toFixed(0)} m travelled · ${(r.energy*ROVER_KWH_PER_EQUIVALENT_M).toFixed(2)} kWh drive work · ${knocks} impacts · peak hitch ${r.maxHitch.toFixed(2)}.`,
      'Reduce speed before rough ground and keep the tow aligned; use the route estimate to plan charging.',{from:r.from,to:Math.round(S.x),at:r.at,payload:s.surface.economy?.bin??0,assembly:s.surface.assembly,battery:r.battery});
  }
  const input = useRef({ left: false, right: false, brake: false });
  const scannedFrom = useRef(st.current.x);
  const [warp, setWarp] = useState(1);
  const [hud, setHud] = useState({ x: st.current.x, v: 0, battery: st.current.battery, slope: 0, hitch: st.current.hitch, impacts: st.current.impacts });
  const target = tow?.target ?? s.driveTarget;
  const locality = groundAt(sys.seed, hud.x, tr);
  const alerts = useMemo(() => surfaceEvents(sys, campX, Math.floor(clock.t / HOUR) * HOUR, hud.x), [sys, campX, Math.floor(clock.t / HOUR), Math.round(hud.x / 20_000)]);
  const weather = alerts.find(e=>eventActive(e,clock.t,hud.x));

  // Keyboard.
  useEffect(() => {
    const set = (e: KeyboardEvent, v: boolean) => {
      const k = e.key.toLowerCase();
      if (useGame.getState().accessibility.toggleHolds && ['arrowleft', 'a', 'arrowright', 'd'].includes(k)) {
        if (e.target instanceof HTMLElement && e.target.closest('input,select,textarea,button')) return;
        e.preventDefault();
        if (v && !e.repeat) { const right = k === 'arrowright' || k === 'd'; const active = right ? input.current.right : input.current.left; input.current.left = !right && !active; input.current.right = right && !active; }
        return;
      }
      if (v && (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) return;
      if (k === 'arrowleft' || k === 'a') input.current.left = v;
      else if (k === 'arrowright' || k === 'd') input.current.right = v;
      else if (k === ' ' && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) input.current.brake = v;
      else return;
      e.preventDefault();
    };
    const dn = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    const release = () => { input.current = { left: false, right: false, brake: false }; };
    window.addEventListener('blur', release);
    window.addEventListener('stranded-pause', release);
    document.addEventListener('visibilitychange', release);
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    const id = setInterval(() => {
      const S = st.current;
      setHud({ x: S.x, v: S.v, battery: S.battery, slope: climbSlope(S.x), hitch: S.hitch, impacts: S.impacts });
    }, 120);
    // While driving the clock runs at real time (like at the pendulum); the warp buttons speed it up.
    clock.realtime = true;
    clock.emit();
    // The rover is out of the camp while we drive (it doesn't charge).
    useGame.setState((g0) => ({ surface: { ...g0.surface, roverX: st.current.x, manualDriving: true } }));
    return () => {
      stopInstrument();
      window.removeEventListener('blur', release);
      window.removeEventListener('stranded-pause', release);
      document.removeEventListener('visibilitychange', release);
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', up);
      clearInterval(id);
      clock.realtime = false;
      clock.emit();
      const current = useGame.getState();
      if (current.runId === s.runId && !leaving.current) { handling(!!tow); save(false); }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function save(active: boolean) {
    const S = st.current;
    const current = useGame.getState();
    const home = !current.surface.tow && Math.abs(S.x - campX) < 200;
    const scanned = scanRoute(current.surface, sys, scannedFrom.current, S.x);
    scannedFrom.current = S.x;
    const visiting = markSurfaceVisit(scanned, S.x, clock.t);
    useGame.setState({ surface: { ...visiting, manualDriving: active, roverX: home && !active ? null : S.x,
      roverBattery: S.battery, roverImpacts: S.impacts,
      tow: current.surface.tow && { ...current.surface.tow, hitch: S.hitch } } });
  }

  function redeploy() {
    const current = useGame.getState();
    const session = current.surface.tow;
    const S = st.current;
    if (!session || Math.abs(S.v) > .35 || Math.abs(climbSlope(S.x)) > .23) return;
    handling(true);
    leaving.current = true;
    const camp = relocateCamp(current, sys, S.x);
    useGame.setState({ ...session.trackers, camp, screen: 'map', driveTarget: null,
      surface: fieldNote(markSurfaceVisit({ ...current.surface, tow: undefined, manualDriving: false, roverX: null, roverBattery: S.battery,
        roverImpacts: S.impacts, tows: (current.surface.tows ?? 0) + 1,
        shipX: current.surface.assembly === 'cradle' ? S.x : current.surface.shipX ?? session.from }, S.x, clock.t),
      clock.t, 'Camp redeployed', 'Manual tow complete. Trackers and equipment are back in service.') });
  }

  function delegateTow() {
    const current = useGame.getState();
    const session = current.surface.tow;
    if (!session) return;
    const S = st.current;
    const trip = plannedSurfaceTrip(current, sys.seed, tr, S.x, session.target, S.battery, current.surface.assembly === 'cradle' ? 'cradle' : true,
      current.surface.economy ? { sys, at: clock.t, camp: campX } : undefined);
    if (trip.reachable === false) return toast(trip.blocked === 'grade' ? 'The tow route exceeds the rig’s traction or braking limit.' : 'The tow needs sunlight or a shorter leg to continue this tow.');
    leaving.current = true;
    useGame.setState({ screen: 'map', surface: { ...current.surface, tow: undefined, manualDriving: false, roverX: S.x, roverBattery: S.battery,
      roverImpacts: S.impacts, task: { kind: 'tow', operator: dutyOperator(current,'tow'), trip, toX: session.target, start: clock.t, done: clock.t + trip.driveSeconds + trip.chargeSeconds + 60,
        trackers: session.trackers, assembly: current.surface.assembly } } });
  }

  function latchWinch() {
    const S = st.current;
    if (anchor !== undefined) { setAnchor(undefined); return; }
    if (S.battery < 150 || Math.abs(S.v) > .35) { setNotice('Stop with enough charge to power the winch.'); return; }
    if (tow && (s.surface.assembly === 'cradle' || S.hitch > .7)) { setNotice('The load exceeds the winch rating. Straighten the habitat or delegate the tow.'); return; }
    const found = winchAnchor(tr, sys.seed, S.x, S.face);
    if (found === null) { setNotice('No secure rock anchor within 50 m in this direction.'); return; }
    setGear('crawl');setAnchor(found);setNotice('Anchor latched. The winch pulls slowly toward the rock.');
  }

  function step(dtReal: number) {
    const S = st.current;
    const u = input.current;
    const direction = (u.right ? 1 : 0) - (u.left ? 1 : 0);
    const dtGame = dtReal * (anchor === undefined ? warp : 1);
    if (!(dtGame > 0)) return;
    if (anchor !== undefined && (Math.abs(anchor - S.x) < .2 || S.battery <= 0)) setAnchor(undefined);
    const n = Math.max(1, Math.ceil(dtGame / .12));
    const h = dtGame / n;
    const windy = !!s.surface.economy && s.settings.survival && inStorm(s.seed, Math.floor(clock.t / (24 * HOUR)));
    for (let i = 0; i < n; i++) {
      const local = groundAt(sys.seed, S.x, tr);
      const weatherHere = alerts.find(e => eventActive(e,clock.t,S.x));
      const material = weatherHere?.kind === 'frost' && local === 'plain' ? 'ice'
        : weatherHere?.kind === 'rockfall' ? 'scree' : local;
      const before = S.x;
      const motion = roverStep(S, { throttle: direction * throttle / 100, gear, brake: brake || u.brake, assistance: automatic,
        trailer: !!tow, cradle: s.surface.assembly === 'cradle', payloadKg: s.surface.economy?.bin, winch: anchor }, material, tr, g, windy ? vmax * .65 : vmax, h);
      driveRecord.current.distance+=Math.abs(motion.x-S.x);
      driveRecord.current.energy+=Math.max(0,S.battery-motion.battery);
      driveRecord.current.maxHitch=Math.max(driveRecord.current.maxHitch,Math.abs(motion.hitch));
      Object.assign(S,motion);
      S.wheel += (S.x - before) / WHEEL_R;
      if (direction) S.face = direction;
      if (motion.obstruction === 'grip') feedback('Wheel slip · available traction exceeded', 'action', 12000);
    }
    if (direction && Math.abs(S.x) >= REGION_LIMIT - 121) {
      const edge = REGIONAL_SITES.find(p => p.kind === 'edge' && Math.sign(p.x) === Math.sign(S.x));
      if (edge && notice !== edge.description) setNotice(edge.description);
    }
    if (S.obstruction) {
      const next = S.obstruction === 'step' ? 'Rock step exceeds wheel clearance. Stop and check for a winch anchor.' : 'This grade exceeds available grip. Try crawl gear or recover to a safer waypoint.';
      if (next !== notice) setNotice(next);
    }
    // Dust from the wheels.
    if (!reducedMotion && Math.abs(S.v) > 1 && Math.random() < 0.6)
      S.dust.push({ x: S.x - S.face * 1.2, y: ground(S.x) + 0.2, vx: -S.v * 0.3 + (Math.random() - 0.5), vy: Math.random() * 0.8, life: 1.2 });
    for (const p of S.dust) {
      p.x += p.vx * dtReal;
      p.y += p.vy * dtReal;
      p.vy -= 0.4 * dtReal;
      p.life -= dtReal;
    }
    S.dust = S.dust.filter((p) => p.life > 0);
    // Game time passes as we drive: the clock runs at real time here, and the
    // warp adds the rest.
    if (warp > 1) fastForward(clock.t + dtReal * (warp - 1));
    S.sync += dtReal;
    if (S.sync > .5) {
      S.sync = 0;
      save(true);
    }
    if (S.battery <= 0 && direction && notice !== 'Battery empty. Park the rover to arrange a charged return.') {
      setNotice('Battery empty. Park the rover to arrange a charged return.');
    }
  }

  const S = st.current;
  const nearFind = finds.find((f) => s.surface.found.includes(f.id) && !s.surface.collected.includes(f.id) && Math.abs(f.x - S.x) < 25);
  const sunAltNow = starAltitude(sys, clock.t, coordinateAt(sys, campX, st.current.x)) / DEG;

  return (
    <div className="screen drive">
      <CanvasView
        draw={({ ctx, w, h, dpr, dt, now }) => {
          const material = groundAt(sys.seed, st.current.x, tr);
          setInstrument(material === 'sand' ? 'rover-sand' : material === 'ice' ? 'rover-ice' : material === 'scree' ? 'rover-rock' : 'rover', Math.min(.85, Math.abs(st.current.v) / vmax), Math.min(1, Math.abs(st.current.v) / vmax + Math.abs(climbSlope(st.current.x)) * .5 + st.current.hitch * .2));
          step(Math.min(dt, 0.05));
          const R = st.current;
          const span = 60 * (1 + (warp - 1) / 20); // metres across the screen
          const mpp = span / w;
          const gy = h * 0.68;
          const X = (x: number) => w / 2 + (x - R.x) / mpp;
          const Y = (z: number) => gy - (z - ground(R.x)) / mpp;
          const sunAlt = starAltitude(sys, clock.t, coordinateAt(sys, campX, st.current.x)) / DEG;
          const lighting = surfaceLightingAt(sys, clock.t, coordinateAt(sys, campX, R.x), 270 * DEG);
          const col = worldSkyColors(sunAlt, !!sys.features.real, lighting.keyColor);
          // The scenic driving camera shares the real local sky, so revisits
          // and photographs do not invent a fixed decorative star field.
          const scene = buildScene(sys, catalog, clock.t, coordinateAt(sys,campX,R.x));
          drawSky(ctx,{az:270*DEG,alt:9*DEG,fov:100*DEG,w,h},scene,catalog,null,
            {realTime:now,dpr,mars:!!sys.features.real,starColor:starRGB(sys),starAngularRadius:Math.asin(sys.star.radius/scene.sunDist),reduceFlicker:reducedMotion});
          // Distant ridges (parallax) and the hill, far away.
          for (const [k, par, c, amp] of [
            [1, 0.002, 0.72, 50],
            [2, 0.008, 0.85, 30],
          ] as const) {
            const ridgeLight = ctx.createLinearGradient(0, gy - 180 * dpr, 0, gy + 20 * dpr);
            ridgeLight.addColorStop(0, `rgb(${col.ground.map(v => Math.round(v * c + 20 * (1 - c))).join(',')})`);
            ridgeLight.addColorStop(1, `rgb(${col.ground.map(v => Math.round(v * c * .6)).join(',')})`);
            ctx.fillStyle = ridgeLight;
            ctx.beginPath();
            ctx.moveTo(0, h);
            for (let px = 0; px <= w + 8; px += 8 * dpr) {
              const u = (px + R.x / mpp * par * 20) / (w * 0.35);
              const yy = amp * (Math.sin(u * 1.3 + k) * 0.6 + Math.sin(u * 3.1 + 2 * k) * 0.3);
              ctx.lineTo(px, gy - (60 + yy) * dpr * (k === 1 ? 1.4 : 1));
            }
            ctx.lineTo(w, h);
            ctx.fill();
            ctx.save(); ctx.clip();
            surfaceTexture(ctx, 'rock', {x:0,y:gy-210*dpr,width:w,height:230*dpr}, Math.max(100*dpr,w*.37), -R.x/mpp*par, gy, .25, .65);
            ctx.restore();
          }
          // Ground.
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let px = 0; px <= w + 3 * dpr; px += 3 * dpr) ctx.lineTo(px, Y(ground(R.x + (px - w / 2) * mpp)));
          ctx.lineTo(w, h);
          ctx.closePath();
          const gg = ctx.createLinearGradient(0, gy - 40 * dpr, 0, h);
          const surface = groundAt(sys.seed,R.x,tr);
          gg.addColorStop(0, sunAlt > -4 ? GROUND[surface].color : `rgb(${col.ground.map((v) => Math.min(255, v + 20)).join(',')})`);
          gg.addColorStop(1, `rgb(${col.ground.map((v) => Math.round(v * 0.45)).join(',')})`);
          ctx.fillStyle = gg;
          ctx.fill();
          ctx.save();ctx.clip();
          surfaceTexture(ctx,surface==='ice'?'ice':surface==='sand'?'sand':surface==='scree'?'rock':'regolith',
            {x:0,y:0,width:w,height:h},Math.max(12*dpr,8/mpp),X(0),Y(0),.85,.6);
          // Actual active conditions stay visible with motion reduced. The
          // overlay follows the real ground and event extent, never a new ridge.
          for(const event of alerts){
            if(event.at>clock.t||event.end<=clock.t||event.kind==='boil-off')continue;
            const left=Math.max(R.x-span/2,event.x-event.width),right=Math.min(R.x+span/2,event.x+event.width);
            if(left>=right)continue;
            if(event.kind==='frost'||event.kind==='dust'){
              ctx.strokeStyle=event.kind==='frost'?'rgba(189,219,226,.7)':'rgba(177,142,97,.35)';ctx.lineWidth=(event.kind==='frost'?3:5)*dpr;ctx.beginPath();
              for(let px=X(left);px<=X(right);px+=3*dpr){const wy=Y(ground(R.x+(px-w/2)*mpp))+2*dpr;px===X(left)?ctx.moveTo(px,wy):ctx.lineTo(px,wy);}ctx.stroke();
            }else{
              for(let cell=Math.floor(left/5);cell<=Math.ceil(right/5);cell++){
                const wx=cell*5+Math.sin(cell*7.9)*1.8;if(wx<left||wx>right)continue;
                const rr=(.18+Math.abs(Math.sin(cell*4.2))*.22)/mpp;ctx.fillStyle='#69716c';ctx.beginPath();ctx.moveTo(X(wx)-rr,Y(ground(wx))+rr*.3);ctx.lineTo(X(wx)-rr*.3,Y(ground(wx))-rr);ctx.lineTo(X(wx)+rr*.7,Y(ground(wx))-rr*.5);ctx.lineTo(X(wx)+rr,Y(ground(wx))+rr*.3);ctx.closePath();ctx.fill();
              }
            }
          }
          ctx.restore();
          // Rocks.
          const cell = 4;
          for (let i = Math.floor((R.x - span) / cell); i <= Math.ceil((R.x + span) / cell); i++) {
            const r = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
            if (r < (surface === 'scree' ? .35 : .64)) continue;
            const wx = i * cell + r * cell;
            const rr = (0.12 + r * (surface === 'scree' ? .75 : .35)) / mpp;
            ctx.fillStyle = `rgba(${col.ground.map((v) => Math.round(v * 0.5)).join(',')},0.9)`;
            ctx.beginPath();
            ctx.ellipse(X(wx), Y(ground(wx)) + rr * 0.25, rr, rr * 0.6, 0, Math.PI, 0);
            ctx.fill();
          }
          // The ice field glints.
          const ice = tr.features.find((f) => f.kind === 'ice');
          if (ice) {
            ctx.fillStyle = 'rgba(220,240,255,0.75)';
            for (let px = Math.max(0, X(ice.x0)); px < Math.min(w, X(ice.x1)); px += 3 * dpr)
              ctx.fillRect(px, Y(ground(R.x + (px - w / 2) * mpp)) - 1, 3 * dpr + 1, 3 * dpr);
          }
          // Camp (the ship), finds and the target flag.
          const ship = s.surface.shipX ?? campX;
          if (Math.abs(ship - R.x) < span && !(tow && s.surface.assembly === 'cradle')) {
            const shipH = 9 / mpp;
            contactShadow(ctx, X(ship), Y(ground(ship)), shipH * .48, lighting);
            drawStarship(ctx, X(ship), Y(ground(ship)) - shipH * 0.47, -4 * DEG, shipH, { now, legs: 1, shield: false, lights: sunAlt < 3, shade: lighting.shade, light: -Math.sign(lighting.screenX || -1) });
          }
          ctx.textAlign = 'center';
          for (const f of finds) {
            if (!s.surface.found.includes(f.id) || s.surface.collected.includes(f.id) || Math.abs(f.x - R.x) > span) continue;
            ctx.font = `${Math.max(16 * dpr, 1.2 / mpp)}px Inter`;
            const fx=X(f.x),fy=Y(ground(f.x)),r=Math.max(5*dpr,.35/mpp);
            ctx.fillStyle='#787e7e';ctx.fillRect(fx-r,fy-r*1.5,r*2,r*1.5);ctx.strokeStyle='#c2c9c4';ctx.lineWidth=dpr;ctx.strokeRect(fx-r,fy-r*1.5,r*2,r*1.5);ctx.beginPath();ctx.moveTo(fx-r*.4,fy-r*1.5);ctx.lineTo(fx+r*.4,fy-r*1.5);ctx.stroke();
          }
          if (target !== null && Math.abs(target - R.x) < span) {
            const fx = X(target);
            const fy = Y(ground(target));
            ctx.strokeStyle = '#e8eefc';
            ctx.lineWidth = 2 * dpr;
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            ctx.lineTo(fx, fy - 46 * dpr);
            ctx.stroke();
            ctx.fillStyle = '#6cc4ff';
            ctx.beginPath();
            ctx.moveTo(fx, fy - 46 * dpr);
            ctx.lineTo(fx + 22 * dpr, fy - 39 * dpr);
            ctx.lineTo(fx, fy - 32 * dpr);
            ctx.fill();
          }
          // Recognisable mapped stations belong to the same real route.
          for (const site of REGIONAL_SITES) {
            if (site.kind === 'edge' || Math.abs(site.x - R.x) > span * .65) continue;
            const lx = X(site.x), ly = Y(ground(site.x)), stationSize = Math.max(30 * dpr, 2 / mpp);
            if (site.kind === 'relay') {
              contactShadow(ctx, lx, ly, stationSize * .4, lighting);
              ctx.strokeStyle = '#9eacb4'; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.moveTo(lx,ly); ctx.lineTo(lx,ly-stationSize*.75); ctx.stroke();
              ctx.fillStyle = '#203c52'; ctx.fillRect(lx-stationSize*.45,ly-stationSize*.75,stationSize*.9,stationSize*.24);
              ctx.strokeStyle = '#7d99a9'; ctx.strokeRect(lx-stationSize*.45,ly-stationSize*.75,stationSize*.9,stationSize*.24);
            } else {
              for (let layer=0;layer<3;layer++) { ctx.fillStyle = ['#5e625f','#777b74','#92958b'][layer];ctx.beginPath();ctx.ellipse(lx,ly-layer*5*dpr,(13-layer*3)*dpr,5*dpr,0,0,Math.PI*2);ctx.fill(); }
            }
            ctx.font = `${11*dpr}px Inter`; ctx.textAlign = 'center'; ctx.fillStyle = '#d3dcd9'; ctx.fillText(site.label,lx,ly-stationSize-12*dpr);
          }
          // Geological end markers stand before the actual untraversable face/rift.
          for (const sign of [-1,1]) {
            const stop = sign * (REGION_LIMIT - 220), sx = X(stop);
            if (Math.abs(stop - R.x) > span) continue;
            const sy = Y(ground(stop)); ctx.strokeStyle = '#c9b99c';ctx.lineWidth=2*dpr;ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx,sy-32*dpr);ctx.stroke();
            ctx.fillStyle='#ad8c5f';ctx.fillRect(sx-13*dpr,sy-34*dpr,26*dpr,14*dpr);ctx.strokeStyle='#292c2b';ctx.lineWidth=3*dpr;
            ctx.beginPath();ctx.moveTo(sx-8*dpr,sy-30*dpr);ctx.lineTo(sx+8*dpr,sy-24*dpr);ctx.moveTo(sx+8*dpr,sy-30*dpr);ctx.lineTo(sx-8*dpr,sy-24*dpr);ctx.stroke();
          }
          // Dust, then the rover.
          for (const p of reducedMotion ? [] : R.dust) {
            ctx.fillStyle = `rgba(${col.ground.map((v) => Math.min(255, v + 60)).join(',')},${p.life * 0.4})`;
            ctx.beginPath();
            ctx.arc(X(p.x), Y(p.y), (2 + (1.2 - p.life) * 6) * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
          // The rocker-bogie averages the bumps: pitch from the ground under the outer wheels, smoothed.
          const pitch = Math.atan2(ground(R.x + 2) - ground(R.x - 2), 4);
          const size = Math.max(3.0 / mpp, 46 * dpr);
          if (tow) {
            const x = X(R.x - R.face * 5), y = Y(ground(R.x - R.face * 5));
            contactShadow(ctx,x,y,size*.5,lighting);
            const hitchY = Y(ground(R.x)) - size*.26, loadY = y-size*.26;
            ctx.strokeStyle=R.hitch>.7?'#d1a16a':'#9ea9ac';ctx.lineWidth=2*dpr;ctx.beginPath();ctx.moveTo(w/2-R.face*size*.45,hitchY);ctx.lineTo(x+R.face*size*.38,loadY);ctx.stroke();
            for(const [hx,hy] of [[w/2-R.face*size*.45,hitchY],[x+R.face*size*.38,loadY]]) {ctx.fillStyle='#b7bdb8';ctx.beginPath();ctx.arc(hx,hy,3*dpr,0,Math.PI*2);ctx.fill();}
            if (s.surface.assembly === 'cradle') drawStarship(ctx,x,y-size*.55,0,size*1.23,{now,legs:0,shield:false,shade:lighting.shade,light:-Math.sign(lighting.screenX||-1)});
            else {
              ctx.fillStyle='#1a2130';ctx.beginPath();ctx.arc(x-size*.29,y,7*dpr,0,2*Math.PI);ctx.arc(x+size*.29,y,7*dpr,0,2*Math.PI);ctx.fill();
              if(!drawEquipment(ctx,'habitat',x-size*.55,y-size*.84,size*1.1,size,lighting.shade,-Math.sign(lighting.screenX||-1),lighting)){ctx.fillStyle='#8c8a7f';ctx.fillRect(x-size*.42,y-size*.54,size*.84,size*.5);}
            }
          }
          if (anchor !== undefined) {
            ctx.strokeStyle='#eed094';ctx.lineWidth=dpr;ctx.beginPath();ctx.moveTo(w/2,Y(ground(R.x))-4*dpr);ctx.lineTo(X(anchor),Y(ground(anchor)));ctx.stroke();
          }
          if (weather?.kind === 'dust' && !reducedMotion) {
            const x = X(weather.x), y=Y(ground(weather.x));
            const a=ctx.createRadialGradient(x,y-120*dpr,0,x,y-95*dpr,145*dpr);
            a.addColorStop(0,'rgba(223,167,110,.25)');a.addColorStop(1,'rgba(223,167,110,0)');
            ctx.fillStyle=a;ctx.fillRect(x-150*dpr,y-260*dpr,300*dpr,260*dpr);
          }
          if (lamps && sunAlt < 4) {
            const beam = ctx.createRadialGradient(w/2+R.face*4*dpr,gy-8*dpr,0,w/2+R.face*59*dpr,gy,85*dpr);
            beam.addColorStop(0,'rgba(232,237,204,.26)');beam.addColorStop(1,'rgba(232,237,204,0)');
            ctx.fillStyle=beam;ctx.fillRect(w/2-145*dpr,gy-90*dpr,290*dpr,180*dpr);
          }
          const bodyPitch = R.face > 0 ? pitch : -pitch;
          const contacts = [-.4,0,.4].map(offset => {
            const wx = R.x + R.face * offset * size * mpp;
            return (Y(ground(wx)) - Y(ground(R.x))) + Math.sin(bodyPitch) * offset * size;
          });
          drawRover(ctx, w / 2, Y(ground(R.x)), size, { now, wheel: R.wheel * R.face, pitch: bodyPitch, flip: R.face < 0, lights: lamps, lighting, groundOffsets: contacts });
          // Mini-map of the whole strip.
          const mx0 = 16 * dpr;
          const mx1 = w - 16 * dpr;
          const my = 84 * dpr;
          const M = (x: number) => mx0 + ((x + STRIP) / (2 * STRIP)) * (mx1 - mx0);
          ctx.fillStyle = 'rgba(4,6,12,0.6)';
          ctx.fillRect(mx0 - 6 * dpr, my - 10 * dpr, mx1 - mx0 + 12 * dpr, 24 * dpr);
          ctx.strokeStyle = 'rgba(200,215,240,0.4)';
          ctx.lineWidth = dpr;
          ctx.beginPath();
          ctx.moveTo(mx0, my + 4 * dpr);
          ctx.lineTo(mx1, my + 4 * dpr);
          ctx.stroke();
          if (ice) {
            ctx.fillStyle = 'rgba(191,230,255,0.5)';
            ctx.fillRect(M(ice.x0), my, M(ice.x1) - M(ice.x0), 8 * dpr);
          }
          ctx.fillStyle = '#ffc46b';
          ctx.fillRect(M(tr.hillX) - dpr, my - 4 * dpr, 2 * dpr, 12 * dpr);
          ctx.font = `${11 * dpr}px Inter`;
          for (const f of finds) if (s.surface.found.includes(f.id) && !s.surface.collected.includes(f.id)) ctx.fillText(FIND_TEXT[f.kind].icon, M(f.x), my + 2 * dpr);
          ctx.fillStyle = '#e8eefc';
          ctx.fillText('⛺', M(campX), my + 3 * dpr);
          if (target !== null) {
            ctx.fillStyle = '#6cc4ff';
            ctx.fillRect(M(target) - 1.5 * dpr, my - 6 * dpr, 3 * dpr, 14 * dpr);
          }
          ctx.fillStyle = '#ff8a3d';
          ctx.beginPath();
          ctx.arc(M(R.x), my + 4 * dpr, 4 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }}
      />
      <div className="drive-hud panel">
        <dl className="kv">
          <dt>Speed</dt>
          <dd>
            {fmt(Math.abs(hud.v) * 3.6, 1)} km/h{Math.abs(hud.slope) > 15 * DEG && Math.abs(hud.v) > 0.05 && Math.abs(hud.v) < vmax / 3 + 0.05 ? ' · crawl gear' : ''}
          </dd>
          <dt>Terrain</dt><dd>{GROUND[locality].name}</dd>
          {tow && <><dt>Hitch load</dt><dd className={hud.hitch > 1 ? 'amber' : ''}>{hud.hitch > 1 ? 'Compression limit' : hud.hitch > .45 ? 'High' : 'Steady'}</dd></>}
          <dt>Slope</dt>
          <dd className={Math.abs(hud.slope) > 12 * DEG ? 'amber' : ''}>{fmt(hud.slope / DEG, 0)}°</dd>
          <dt>Battery</dt>
          <dd className={hud.battery < Math.abs(hud.x - campX) * 1.2 ? 'red' : ''}>
            {s.surface.economy ? `${fmt(hud.battery * ROVER_KWH_PER_EQUIVALENT_M, 2)} / ${fmt(roverRange(s) * ROVER_KWH_PER_EQUIVALENT_M, 1)} kWh` : `${fmt(hud.battery / 1000, 1)} / ${fmt(roverRange(s) / 1000, 0)} km`}
          </dd>
          {Math.abs(hud.x) > REGION_LIMIT - 3600 && <><dt>Route limit</dt><dd className="amber">{hud.x < 0 ? 'Basalt face' : 'Fractured rift'} · {fmt((REGION_LIMIT-Math.abs(hud.x))/1000,1)} km</dd></>}
          <dt>From camp</dt>
          <dd>{fmt((hud.x - campX) / 1000, 2)} km</dd>
          {target !== null && (
            <>
              <dt>To the flag</dt>
              <dd className="blue">{fmt((target - hud.x) / 1000, 2)} km</dd>
            </>
          )}
          <dt>{sunAltNow > 0 ? '☀️ Day' : '🌙 Night'}</dt>
          <dd>{fmt(clock.t / (24 * HOUR), 1)} d</dd>
        </dl>
        {Math.abs(hud.x) > REGION_LIMIT - 3600 && <p className="surface-boundary-cue">The surveyed route ends at {hud.x < 0 ? 'a sheer basalt face' : 'a fractured rift'}. Slow down and turn back before the edge markers.</p>}
        {notice && <p className="amber" role="status">{notice}</p>}
        {weather && <p className="muted">{SURFACE_EVENT_NAME[weather.kind]}</p>}
        {!automatic && s.settings.difficulty === 'navigator' && (locality !== 'plain' || Math.abs(hud.slope) > .3) &&
          <p className="amber">Traction warning. Use crawl gear and ease the throttle.</p>}
        {hud.impacts >= 3 && <p className="amber">Rover speed reduced by suspension damage. Repair at camp.</p>}
        {hud.battery <= 0 ? (
          <div className="red" style={{ fontSize: 12 }}>Battery flat. Park and open field equipment for the fuel cell, or let the solar wing recharge in daylight.</div>
        ) : (
          hud.battery < Math.abs(hud.x - campX) * 1.2 && <div className="red" style={{ fontSize: 12 }}>Turn back soon: the charge left barely covers the way home.</div>
        )}
      </div>
      {nearFind && (
        <div className="drive-find panel">
          <b>
            {FIND_TEXT[nearFind.kind].icon} {FIND_TEXT[nearFind.kind].name}
          </b>
          <div className="muted" style={{ fontSize: 13 }}>
            {FIND_TEXT[nearFind.kind].text}
          </div>
          <button className="btn primary small" onClick={() => collectFind(nearFind)}>
            Pick it up
          </button>
        </div>
      )}
      {showRig && <section className="panel panel-pad stack drive-rig" aria-label="Rover handling">
        <label className="field">Rover throttle · {throttle}%<input aria-label="Rover throttle" type="range" min="0" max="100" step="5" value={throttle} onChange={e=>setThrottle(e.target.valueAsNumber)} /></label>
        <label className="field">Gear<select className="input" value={gear} onChange={e=>setGear(e.target.value as RoverInput['gear'])}>
          <option value="auto">Automatic</option><option value="crawl">Crawl</option><option value="high">High</option></select></label>
        <div className="row surface-wrap"><button className="btn small" aria-pressed={lamps} onClick={()=>setLamps(!lamps)}>Headlights</button>
          <button className="btn small" aria-pressed={anchor !== undefined} onClick={latchWinch}>{anchor === undefined ? 'Deploy winch' : 'Release winch'}</button></div>
        {tow && <div className="row surface-wrap"><button className="btn small primary" disabled={Math.abs(hud.v) > .35 || Math.abs(hud.slope) > .23} onClick={redeploy}>Redeploy camp here</button><button className="btn small" onClick={delegateTow}>Let {CREW[dutyOperator(s,'tow')].name} tow the rest</button></div>}
      </section>}
      <div className="drive-controls">
        <HoldBtn active={input.current.left} label="◀" name="Drive left" on={(v) => (input.current.left = v, v && (input.current.right = false))} />
        <button className="btn small drive-brake" aria-pressed={brake} onClick={()=>setBrake(!brake)}>Brake hold</button>
        <HoldBtn active={input.current.right} label="▶" name="Drive right" on={(v) => (input.current.right = v, v && (input.current.left = false))} />
      </div>
      <div className="drive-top">
        <div className="drive-warp panel">
          <span className="faint" style={{ fontSize: 11 }}>time</span>
          {WARPS.map((k) => (
            <button key={k} className={`btn small ${warp === k ? 'primary' : 'ghost'}`} onClick={() => setWarp(k)}>
              ×{k}
            </button>
          ))}
        </div>
        <button className="btn small" aria-expanded={showRig} onClick={()=>setShowRig(!showRig)}>{tow ? 'Tow controls' : 'Rover controls'}</button>
        <button
          className="btn small"
          onClick={() => {
            handling(!!tow);
            save(false);
            useGame.setState({ screen: 'map' });
          }}
        >
          ⏏ Park & map
        </button>
        <span className="faint hide-phone" style={{ fontSize: 12 }}>
          ← → or A D to drive
        </span>
      </div>
    </div>
  );
}

function HoldBtn({ active, label, name, on }: { active: boolean; label: string; name: string; on: (v: boolean) => void }) {
  const toggle = useGame(s => s.accessibility.toggleHolds);
  if (toggle) return <button className="btn icon-big" aria-label={`${name} · tap to toggle`} aria-pressed={active} onKeyDown={e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }} onClick={() => on(!active)}>{label}<small>{active ? 'Release' : 'Hold'}</small></button>;
  return (
    <button
      className="btn icon-big" aria-label={name}
      onKeyDown={e=>{ if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on(true); } }}
      onKeyUp={e=>{ if (e.key === ' ' || e.key === 'Enter') {e.preventDefault(); on(false);}}}
      onBlur={()=>on(false)}
      onPointerDown={(e) => {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        on(true);
      }}
      onPointerUp={() => on(false)}
      onPointerCancel={() => on(false)}
      onPointerLeave={() => on(false)}
    >
      {label}
    </button>
  );
}
