import { profileExaggeration } from '../../render/surfaceProfile';
import './worldVisual.css';
import { HandlingSummary } from '../common/HandlingSummary';
import { CREW, dutyOperator } from '../../game/narrativeState';
import { allocateHopFuel, hopFuelUse, hopThrustScale, reserveDebit } from '../../engine/hopFuel';
import { ROVER_MASS_KG, ROVER_RIG } from '../../engine/roverMotion';
import { economyHaul, rawRemaining } from '../../game/economy';
import { HOP_DRY_KG, MAIN_DRY_KG, ROVER_KWH_PER_EQUIVALENT_M } from '../../engine/resourceFlows';
import { clampSurface, GROUND, groundAt, REGIONAL_SITES, REGION_WIDTH } from '../../engine/surfaceRegion';
import { hopPads, regionalHop, REGIONAL_HOP_START } from '../../engine/regionalHop';
import { plannedSurfaceTrip, roverReserved, type RoverTrip } from '../../game/surfaceTravel';
import { fieldNote, packedTrackers, tracksToPack } from '../../game/surfaceMissions';
import { surfaceEvents, SURFACE_EVENT_NAME } from '../../game/surfaceWeather';
import { FieldLog, IceFieldPanel, SurfaceSitePanel } from './SurfaceField';
import { NightFix } from './NightFix';
// The landing area: drive the rover to finds, move the camp (tow it, or hop
// the ship) and turn ice into rocket propellant. Every action costs time, and
// hops cost fuel — from the hop tank in the easy modes, launch fuel in Legend.

import { useMemo, useRef, useState } from 'react';
import { G, HOUR } from '../../engine/constants';
import { surfaceGravity } from '../../engine/measure';
import { sfx } from '../../game/audio';
import { clock } from '../../game/clock';
import { fmt } from '../../game/format';
import { useMode } from '../../game/modes';
import { currentWorld } from '../../game/sim';
import { useGame, type GameState } from '../../game/store';
import { FIND_TEXT, collectFind } from '../../game/finds';
import {
  roverRange,
  STRIP,
  SURFACE_RULES,
  findsFor,
  depositsFor,
  remainingIce,
  spareFuel,
  terrainFor,
} from '../../game/surface';
import { CanvasView, canvasPoint } from '../common/CanvasView';
import { drawStarship } from '../../render/ship';
import { drawRover } from '../../render/rover';
import { flightAtmosphere } from '../../engine/atmosphere';
import { hopBudget, hopEstimate, hopParams } from '../../engine/hop';
import { ToolHeader } from '../common/sheetBits';
import { toast, useGameTime } from '../common/widgets';
import { northSurveyLimitKm, northSurveyRoute, northSurveyTrip } from '../../game/northSurvey';
import { shadowAvailable } from '../../game/shadowObservation';
import { NorthSurveyGraphic, NorthSurveyReadout } from './NorthSurvey';

function roverAway(state: Pick<GameState, 'northTrip' | 'rover'>, now: number) {
  return northSurveyTrip(state.northTrip, now).away || state.rover.dist > 0 || state.rover.target > 0 || state.rover.arriveAt > now;
}

const taskProgress = { drive: 'Rover underway', tow: 'Packed camp in transit', haul: 'Ice haul underway', process: 'Processing ice', mine: 'Extracting ice' };

export function SurfaceMap() {
  const { system: sys, catalog } = currentWorld();
  const s = useGame();
  const t = useGameTime(4);
  const mode = useMode();
  const rules = SURFACE_RULES[s.settings.difficulty];
  const tr = useMemo(() => terrainFor(sys), [sys]);
  const finds = useMemo(() => findsFor(sys.seed), [sys]);
  const [target, setTarget] = useState<number | null>(null);
  const [nightFix, showNightFix] = useState(false);
  const [haulRepeats, setHaulRepeats] = useState(1);
  const [crossfeed, setCrossfeed] = useState(false);
  const [carryRover, setCarryRover] = useState(false);
  const [padChoice, setPadChoice] = useState<number>();
  const [assembly, setAssembly] = useState<'habitat' | 'cradle'>(s.surface.assembly ?? 'habitat');
  const view = useRef({
    cx: s.camp?.x ?? 0,
    span: 30e3,
    drag: null as null | { x: number; cx: number; moved: boolean },
    pts: new Map<number, number>(),
    pinch: null as null | { d: number; span: number },
  });
  const sf = s.surface;
  const campX = s.camp?.x ?? 0;
  const roverX = sf.roverX ?? campX;
  const charge = Math.min(roverRange(s), sf.roverBattery);
  const shipX = sf.shipX ?? campX;
  const airborne = !!sf.tow;
  const knownDeposits = useMemo(() => depositsFor(sys), [sys]);
  const known = knownDeposits.filter(d => d.id === 'starter' || sf.scanned?.includes(d.id));
  const targetedDeposit = target === null ? undefined : known.find(d => Math.abs(d.x - target) < d.width / 2 + 900);
  const deposit = targetedDeposit ?? known.find(d => Math.abs(d.x - roverX) < d.width / 2) ?? known.find(d => d.id === 'starter');
  const site = target === null ? undefined : REGIONAL_SITES.find(d => Math.abs(d.x - target) < 1250);
  const planAt = Math.floor(t / HOUR) * HOUR;
  const context = sf.economy ? { sys, at: planAt, camp: campX } : undefined;
  const weather = useMemo(() => surfaceEvents(sys, campX, Math.floor(t / HOUR) * HOUR, target ?? campX), [sys, campX, Math.floor(t / HOUR), Math.round((target ?? campX) / 20_000)]);
  const driveQuote = useMemo(() => target === null ? null : plannedSurfaceTrip(s, sys.seed, tr, roverX, target, charge, false, context), [target, tr, s.settings, s.survival, sys, roverX, charge, planAt, !!sf.economy]);
  const returnQuote = useMemo(() => target === null || !context || !driveQuote || driveQuote.reachable === false ? null :
    plannedSurfaceTrip(s, sys.seed, tr, target, campX, driveQuote.finalCharge, false,
      { ...context, at: planAt + driveQuote.driveSeconds + driveQuote.chargeSeconds }),
    [target, !!context, driveQuote, planAt, sys, tr, campX, s.settings, s.survival.upgrades, sf.economy?.bin]);
  const towQuote = useMemo(() => target === null ? null : plannedSurfaceTrip(s, sys.seed, tr, campX, target, charge, assembly === 'cradle' ? 'cradle' : true, context), [target, tr, s.settings, s.survival, sys, campX, charge, assembly, planAt, !!sf.economy]);
  const busy = !!sf.task && sf.task.done > t;
  const g = surfaceGravity(sys);
  const hopTank = sf.hopTank < 0 ? rules.hopTank : sf.hopTank;
  const iceCap = rules.isruCap * spareFuel(sys);
  const atFind = finds.find((f) => sf.found.includes(f.id) && !sf.collected.includes(f.id) && Math.abs(f.x - roverX) < 300);

  // Ice goes to the hop tank in modes where only ice refills it; otherwise to launch fuel (capped).
  const iceToHop = rules.hopRefill === 'ice' && hopTank < rules.hopTank;
  const iceCapped = !iceToHop && sf.fuelMade >= iceCap;
  const iceAtCamp = !!deposit && Math.abs(deposit.x - campX) <= deposit.width / 2;
  const iceAtRover = !!deposit && Math.abs(deposit.x - roverX) <= deposit.width / 2;
  // The other rover job (the long trips north and east) uses the same rover.
  const longTrip = roverAway(s, t);
  const northAway = northSurveyTrip(s.northTrip, t).away;
  const canSurvey = !s.tutorial.active && shadowAvailable(sys) && northSurveyLimitKm(sys) >= 200;
  const survey = canSurvey && s.surfaceMapView === 'north' ? northSurveyRoute(sys, s, t) : null;

  /** Where to draw the rover now: moving along during a drive or haul. */
  const roverShownAt = (now: number): number | null => {
    const task = sf.task;
    if (task && task.done > now && ['drive', 'haul', 'tow'].includes(task.kind)) {
      const from = sf.roverX ?? campX;
      const to = task.kind === 'haul' ? null : task.toX ?? campX;
      const start = task.start ?? now;
      const f = Math.max(0, Math.min(1, (now - start) / Math.max(1, task.done - start)));
      if (to !== null) return (task.trip?.from ?? from) + (to - (task.trip?.from ?? from)) * f;
      // A haul: out to the ice and back.
      const iceX = task.toX ?? knownDeposits[0].x;
      return campX + (iceX - campX) * (1 - Math.abs(1 - 2 * f));
    }
    return sf.roverX;
  };

  function queue(kind: NonNullable<GameState['surface']['task']>['kind'], duration: number, details: Omit<NonNullable<GameState['surface']['task']>, 'kind' | 'start' | 'done'> = {}) {
    const current = useGame.getState();
    if (details.trip?.reachable === false || current.surface.task || current.surface.tow || duration <= 0 || (kind !== 'process' && roverReserved(current, clock.t))) return;
    const trackers = kind === 'tow' ? tracksToPack(current) : undefined;
    useGame.setState({
      ...(trackers && packedTrackers),
      surface: { ...current.surface, hopTank, shipX: kind === 'tow' ? shipX : current.surface.shipX,
        task: { kind, operator: dutyOperator(current, kind === 'tow' ? 'tow' : 'geology'), start: clock.t, done: clock.t + duration, ...details, ...(trackers && { trackers }) } },
    });
    sfx('click');
  }

  const tripSeconds = (trip: RoverTrip) => trip.driveSeconds + trip.chargeSeconds;
  const tripDescription = (trip: RoverTrip) => trip.reachable === false ? trip.blocked === 'grade' ?
    `Traction or braking limit near ${fmt((trip.stopX ?? 0) / 1000, 1)} km on the transect` :
    `Insufficient sunlight at the stop near ${fmt((trip.stopX ?? 0) / 1000, 1)} km` :
    `${fmt(tripSeconds(trip) / HOUR, 1)} h · ${sf.economy ? `${fmt(trip.energy * ROVER_KWH_PER_EQUIVALENT_M, 1)} kWh` : `${fmt(trip.energy / 1000, 1)} km-equivalent charge`}${trip.chargeSeconds ? ` · includes ${fmt(trip.chargeSeconds / HOUR, 1)} h charging` : ''}${trip.detourMetres ? ` · ${fmt(trip.detourMetres / 1000, 1)} km of extra switchbacks` : ''}`;
  function drive() {
    if (target === null || !driveQuote) return;
    queue('drive', tripSeconds(driveQuote), { trip: driveQuote, toX: target });
  }

  function bringHome() {
    const quote = plannedSurfaceTrip(s, sys.seed, tr, roverX, campX, charge, false, context);
    if (quote.reachable === false) return toast(quote.blocked === 'grade' ? 'The return crosses a grade the rover cannot drive or brake on.' : 'Check field equipment for carried fuel-cell charge, or wait if daylight is forecast.');
    queue('drive', tripSeconds(quote), { trip: quote, toX: campX });
  }

  function tow(manual: boolean) {
    if (target === null || !towQuote || !manual && towQuote.reachable === false || Math.abs(target - campX) < 200) return;
    if (sf.roverX !== null && Math.abs(roverX - campX) >= 200) {
      bringHome();
      return toast('Rover returning to camp to hitch the load.');
    }
    if (roverReserved(s, clock.t) || sf.task) return;
    if (shipX !== campX && assembly === 'cradle') return toast('Rejoin the ship before loading the cradle.');
    if (manual) {
      useGame.setState({ ...packedTrackers, screen: 'drive', driveTarget: target,
        surface: { ...sf, roverX: campX, assembly, shipX, tow: { from: campX, target, trackers: tracksToPack(s) } } });
      return;
    }
    queue('tow', tripSeconds(towQuote) + .5 * HOUR, { trip: towQuote, toX: target, assembly });
  }

  const pads = useMemo(() => target === null ? [] : hopPads(tr, target, clampSurface), [target, tr]);
  const pad = pads.find(p => p === padChoice) ?? pads[0];
  const hopMass = HOP_DRY_KG + (carryRover ? ROVER_MASS_KG + (sf.economy?.bin ?? 0) : 0);
  const hopInfo = useMemo(() => {
    if (pad === undefined) return null;
    const atmosphere = flightAtmosphere(!!sys.features.real);
    const p = hopParams(g, mode.landingAssist, atmosphere);
    const delta = pad - campX;
    if (Math.abs(delta) < 500) return null;
    if (Math.abs(delta) >= REGIONAL_HOP_START) {
      const regional = regionalHop(sys.home.radius, G * sys.home.mass, delta, atmosphere.rho0);
      if (!regional) return null;
      return { est: regional.burn, seconds: regional.coast + 75, budget: regional.burn, regional };
    }
    const config = { ...p, thrust: p.thrust * hopThrustScale(hopMass) };
    const estimate = hopEstimate(config, Math.abs(delta));
    if (!Number.isFinite(estimate.cost)) return null;
    return { est: estimate.cost, seconds: estimate.seconds, budget: hopBudget(config, Math.abs(delta)), regional: undefined };
  }, [pad, campX, hopMass, g, mode.landingAssist, sys.home.mass, sys.home.radius, sys.features.real]);
  const launchReserve = Math.max(0, sys.fuelDv - s.penaltyDv);
  const allocation = hopInfo && allocateHopFuel(hopTank, launchReserve, crossfeed, hopMass, hopInfo.budget);
  const hopAvailable = !!hopInfo && !!allocation && allocation.budget + 1e-6 >= hopInfo.est;
  function hop() {
    if (!hopInfo || !allocation || pad === undefined || !hopAvailable || sf.task || roverReserved(s, clock.t)) return;
    if (Math.abs(shipX - campX) >= 200) return toast('Rejoin the ship and habitat before relocation.');
    if (carryRover && sf.roverX !== null && Math.abs(roverX - campX) >= 200) return toast('Bring the rover to camp before loading it.');
    useGame.setState({ ...packedTrackers,
      surface: { ...sf, hopTank, shipX },
      hop: { toX: pad, cost: hopInfo.est, fromX: campX, budget: allocation.budget, regional: hopInfo.regional,
        fuelLoad: allocation.load, carriedRover: carryRover, trackers: tracksToPack(s) },
      phase: 'hop',
    });
    sfx('launch');
  }

  const haul = deposit ? (() => {
    const out = plannedSurfaceTrip(s, sys.seed, tr, campX, deposit.x, charge);
    const back = plannedSurfaceTrip(s, sys.seed, tr, deposit.x, campX, out.finalCharge);
    return { ...out, from: campX, to: campX, driveSeconds: out.driveSeconds + back.driveSeconds,
      chargeSeconds: out.chargeSeconds + back.chargeSeconds, finalCharge: back.finalCharge, energy: out.energy + back.energy };
  })() : undefined;
  const automatedHaul = useMemo(() => sf.economy && deposit && sf.roverX === null && !busy && !longTrip ?
    economyHaul(s, sys, deposit, planAt, haulRepeats) : null,
    [sf.economy?.water, sf.economy?.bin, sf.deposits, sf.surveyed, sf.roverX, deposit, busy, longTrip, charge, sys, planAt, haulRepeats]);
  function mine(haulFromCamp: boolean) {
    if (!deposit || remainingIce(sf, deposit) <= 0) return;
    if (sf.economy && haulFromCamp) {
      const current = useGame.getState();
      if (current.surface.task || roverReserved(current, clock.t) || current.surface.roverX !== null) return;
      const task = economyHaul(current, sys, deposit, clock.t, haulRepeats);
      if (!task) return toast('The route needs a surveyed seam, an empty rover bin, water storage and charge.');
      useGame.setState({ surface: { ...current.surface, task } });
      return;
    }
    if (haulFromCamp && haul) queue('haul', tripSeconds(haul) + 2 * HOUR, { trip: haul, toX: deposit.x, deposit: deposit.id });
    else queue('mine', (deposit.exposed ? 1 : 2) * HOUR, { deposit: deposit.id });
  }

  function select(x: number, center = false) {
    const next = clampSurface(x);
    setTarget(next);
    setPadChoice(undefined);
    setCrossfeed(false);
    if (center && view.current.span < REGION_WIDTH * .8) view.current.cx = next;
  }

  const driveManually = () => {
    if (roverAway(useGame.getState(), clock.t) || sf.task) return;
    useGame.setState({ driveTarget: target, screen: 'drive' });
  };

  const collect = collectFind;

  return (
    <div className={`tool${survey ? ' surface-map-survey' : ''}`}>
      <div className="tool-stage" style={{ background: survey ? 'radial-gradient(ellipse at 50% 42%, #15283c, #090f1d 72%)' : 'linear-gradient(#1b2a4a, #3d4560)' }}>
        {survey ? <div className="surface-survey-stage"><NorthSurveyGraphic route={survey} /></div> : <CanvasView
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture(e.pointerId);
            const v = view.current;
            v.pts.set(e.pointerId, e.clientX);
            if (v.pts.size === 2) {
              // Two fingers: pinch to zoom (and no tap or pan from this gesture).
              const [a, b] = [...v.pts.values()];
              v.pinch = { d: Math.max(10, Math.abs(a - b)), span: v.span };
              v.drag = null;
            } else if (v.pts.size === 1) v.drag = { x: e.clientX, cx: v.cx, moved: false };
          }}
          onPointerMove={(e) => {
            const v = view.current;
            if (v.pts.has(e.pointerId)) v.pts.set(e.pointerId, e.clientX);
            if (v.pinch && v.pts.size >= 2) {
              const [a, b] = [...v.pts.values()];
              v.span = Math.max(4e3, Math.min(REGION_WIDTH * 1.04, (v.pinch.span * v.pinch.d) / Math.max(10, Math.abs(a - b))));
              return;
            }
            const d = v.drag;
            if (!d) return;
            const c = e.currentTarget;
            const mpp = view.current.span / c.clientWidth;
            if (Math.abs(e.clientX - d.x) > 4) d.moved = true;
            view.current.cx = Math.max(-STRIP, Math.min(STRIP, d.cx - (e.clientX - d.x) * mpp));
          }}
          onPointerCancel={(e) => {
            view.current.pts.delete(e.pointerId);
            if (view.current.pts.size < 2) view.current.pinch = null;
            view.current.drag = null;
          }}
          onPointerUp={(e) => {
            const v = view.current;
            v.pts.delete(e.pointerId);
            if (v.pinch) {
              if (v.pts.size < 2) v.pinch = null;
              v.drag = null;
              return;
            }
            const d = v.drag;
            v.drag = null;
            if (d && !d.moved) {
              const c = e.currentTarget;
              const p = canvasPoint(e);
              const x = view.current.cx + ((p.x - c.width / 2) / c.width) * view.current.span;
              select(x);
            }
          }}
          onWheel={(e) => (view.current.span = Math.max(4e3, Math.min(REGION_WIDTH * 1.04, view.current.span * (e.deltaY > 0 ? 1.15 : 0.87))))}
          draw={({ ctx, w, h, dpr, now }) => {
            const compact = w / dpr < 520;
            const span = view.current.span;
            const cx = view.current.cx;
            const X = (x: number) => w / 2 + ((x - cx) / span) * w;
            const hmax = span > 64e3 ? 3600 : 2500;
            const base = h * 0.78;
            const Y = (z: number) => base - (z / hmax) * h * 0.4;
            const sky = ctx.createLinearGradient(0, 0, 0, h);
            sky.addColorStop(0, '#1b2a4a');
            sky.addColorStop(1, '#3d4560');
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, w, h);
            // Terrain profile.
            ctx.beginPath();
            ctx.moveTo(0, h);
            for (let px = 0; px <= w; px += 3 * dpr) ctx.lineTo(px, Y(tr.height(cx + ((px - w / 2) / w) * span)));
            ctx.lineTo(w, h);
            ctx.closePath();
            const gr = ctx.createLinearGradient(0, h * 0.4, 0, h);
            gr.addColorStop(0, '#6b5a41');
            gr.addColorStop(1, '#2c241a');
            ctx.fillStyle = gr;
            ctx.fill();
            // Surveyed profile axes; vertical scale varies independently of zoom.
            ctx.font = `${11 * dpr}px Inter`; ctx.textAlign = 'left';
            ctx.fillStyle = '#c2d1dc';
            ctx.fillText('TERRAIN TRANSECT · south ← north →', 14 * dpr, 111 * dpr);
            ctx.fillText(`Elevation ${compact ? 'm' : 'in m'} · vertical exaggeration ×${fmt(profileExaggeration(span, w, h, hmax), 1)}${compact ? '' : ' · vehicle symbols enlarged'}`, 14 * dpr, 130 * dpr);
            if(compact)ctx.fillText('Vehicle symbols enlarged',14*dpr,147*dpr);
            for (let z = -2000; z <= 6000; z += 1000) {
              const yy = Y(z); if (yy < (compact ? 164 : 145) * dpr || yy > h - 36 * dpr) continue;
              ctx.strokeStyle = '#c3d1dc24'; ctx.lineWidth = dpr; ctx.setLineDash([3 * dpr, 5 * dpr]);
              ctx.beginPath(); ctx.moveTo(50 * dpr, yy); ctx.lineTo(w, yy); ctx.stroke(); ctx.setLineDash([]);
              ctx.fillStyle = '#c2d1dc'; ctx.fillText(`${z}`, 8 * dpr, yy - 4 * dpr);
            }
            // Site detail is shown only when there is room for the labels.
            ctx.font = `${11 * dpr}px Inter`;
            ctx.textAlign = 'center';
            ctx.lineWidth = dpr;
            for (const f of span < 80e3 ? tr.features : []) {
              const col = f.kind === 'ice' ? '#bfe6ff' : f.kind === 'hill' ? '#ffc46b' : '#5be3a4';
              ctx.fillStyle = col;
              ctx.strokeStyle = col; ctx.lineWidth = 5 * dpr;
              ctx.beginPath();
              for (let px = Math.max(0, X(f.x0)); px <= Math.min(w, X(f.x1)); px += 3 * dpr) {
                const yy = Y(tr.height(cx + ((px - w / 2) / w) * span)) + 3 * dpr;
                px === Math.max(0, X(f.x0)) ? ctx.moveTo(px, yy) : ctx.lineTo(px, yy);
              }
              ctx.stroke();
              if(!compact)ctx.fillText(f.kind === 'ice' ? 'Ice field' : f.kind === 'hill' ? 'Hill foot' : 'Flat plain', (X(f.x0) + X(f.x1)) / 2, Y(2300));
            }
            if (span < 80e3) {
              ctx.fillStyle = '#ffc46b';
              ctx.fillText('Summit', X(tr.hillX), Y(tr.height(tr.hillX)) - 10 * dpr);
            }
            const rail = base + 24 * dpr;
            for (let px = 0; px < w; px += 4 * dpr) {
              const position = cx + (px - w / 2) / w * span;
              if (Math.abs(position) > STRIP) continue;
              ctx.fillStyle = GROUND[groundAt(sys.seed, position, tr)].color;
              ctx.fillRect(px, rail, 4 * dpr, 4 * dpr);
            }
            const labels: { x: number; y: number; width: number }[] = [];
            for (const mark of REGIONAL_SITES) {
              const px = X(mark.x);
              if (px < 0 || px > w) continue;
              const y = Y(tr.height(mark.x));
              ctx.strokeStyle = mark.kind === 'edge' ? '#ffa969' : '#a6d9f7';
              ctx.fillStyle = ctx.strokeStyle;
              const label = mark.label;
              const width = ctx.measureText(label).width + 12 * dpr;
              const x = Math.max(width / 2, Math.min(w - width / 2, px));
              let labelY = y - 36 * dpr;
              while (labels.some(other => Math.abs(other.y - labelY) < 16 * dpr && Math.abs(other.x - x) < (other.width + width) / 2)) {
                labelY -= 17 * dpr;
              }
              labels.push({ x, y: labelY, width });
              ctx.beginPath();ctx.moveTo(px,y);ctx.lineTo(px,labelY+7*dpr);ctx.stroke();
              ctx.fillText(label,x,labelY);
            }
            for (const d of known) {
              const dx = X(d.x);
              ctx.fillStyle = remainingIce(sf,d) > 0 ? '#bfe6ff' : '#596580';
              ctx.fillRect(dx-2*dpr,Y(tr.height(d.x))-11*dpr,4*dpr,8*dpr);
            }
            for (const event of weather) {
              if (event.at > t || event.end <= t) continue;
              ctx.fillStyle = event.kind === 'frost' ? '#88c9fa39' : '#e9a57135';
              ctx.fillRect(X(event.x-event.width),base+29*dpr,X(event.x+event.width)-X(event.x-event.width),6*dpr);
            }
            // Finds the scanner has seen.
            for (const f of finds) {
              if (!sf.found.includes(f.id)) continue;
              const done = sf.collected.includes(f.id);
              ctx.globalAlpha = done ? 0.35 : 1;
              ctx.font = `${16 * dpr}px Inter`;
              ctx.fillText(FIND_TEXT[f.kind].icon, X(f.x), Y(tr.height(f.x)) - 10 * dpr);
              ctx.globalAlpha = 1;
            }
            // Camp and rover.
            drawStarship(ctx, X(shipX), Y(tr.height(shipX)) - 13 * dpr, 0, 28 * dpr, { now, legs: 1, shield: false, light: 1 });
            if (shipX !== campX) {
              const x = X(campX), y = Y(tr.height(campX));
              ctx.fillStyle = '#e2b586';ctx.fillRect(x-10*dpr,y-12*dpr,20*dpr,12*dpr);
              ctx.fillText('Habitat',x,y-17*dpr);
            }
            const rx = roverShownAt(t);
            if (rx !== null) drawRover(ctx, X(rx), Y(tr.height(rx)), 30 * dpr, { now, lights: true, flip: busy && (sf.task!.toX ?? campX) < (sf.roverX ?? campX) });
            if (target !== null && !busy) {
              ctx.strokeStyle = driveQuote?.chargeSeconds ? 'rgba(255,196,107,0.65)' : 'rgba(108,196,255,0.7)';
              ctx.setLineDash([4 * dpr, 4 * dpr]);
              ctx.beginPath();
              ctx.moveTo(X(roverX), base + 14 * dpr);
              ctx.lineTo(X(target), base + 14 * dpr);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            if (target !== null) {
              ctx.strokeStyle = '#6cc4ff';
              ctx.lineWidth = 2 * dpr;
              ctx.beginPath();
              ctx.moveTo(X(target), Y(tr.height(target)) - 40 * dpr);
              ctx.lineTo(X(target), Y(tr.height(target)));
              ctx.stroke();
            }
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.font = `${11 * dpr}px JetBrains Mono`;
            ctx.textAlign = 'left';
            ctx.fillText(`${fmt((cx - span / 2) / 1000, 0)} km`, 8 * dpr, h - 10 * dpr);
            ctx.textAlign = 'right';
            ctx.fillText(`${fmt((cx + span / 2) / 1000, 0)} km`, w - 8 * dpr, h - 10 * dpr);
          }}
        />}
      </div>
      <div className="tool-side">
        <HandlingSummary/>
        <ToolHeader title="Surface map" sub={survey ? 'Follow the rover along the camp meridian.' : 'Drag to pan, scroll or pinch to zoom, tap to choose a spot.'} />
        {canSurvey && <div className="panel panel-pad row surface-map-views" role="group" aria-label="Surface map view">
          <button className={`btn small ${!survey ? 'primary' : ''}`} aria-pressed={!survey} onClick={() => s.set({ surfaceMapView: 'camp' })}>Camp strip</button>
          <button className={`btn small ${survey ? 'primary' : ''}`} aria-pressed={!!survey} onClick={() => s.set({ surfaceMapView: 'north' })}>North survey</button>
        </div>}
        {survey ? <section className="panel panel-pad stack" aria-label="North survey itinerary">
          <h2>North survey</h2>
          <span className="mono">Camp to north station · {fmt(survey.station / 1000, 1)} km</span>
          <button className="btn primary" onClick={() => s.go('gnomon')}>Open shadow instrument</button>
          <NorthSurveyReadout route={survey} now={t} />
        </section> : <>
        <section className="panel panel-pad stack surface-card" aria-label="Regional surface map">
          <div className="row surface-wrap"><button className="btn small" onClick={() => { view.current.cx = 0; view.current.span = REGION_WIDTH * 1.04; }}>Fit region</button>
            <button className="btn small" onClick={() => { view.current.cx = campX; view.current.span = 30_000; }}>Center on camp</button>
            <button className="btn small" aria-expanded={nightFix} onClick={() => showNightFix(!nightFix)}>Night navigation</button></div>
          <p className="muted">Surveyed meridian profile, not a plan-view map. North is to the right; height is exaggerated by the amount printed on the view.</p>
          <div className="surface-profile-key" aria-label="Ground material legend">{Object.entries(GROUND).map(([key, material]) => <span key={key}><i style={{ '--material': material.color } as React.CSSProperties} />{material.name}</span>)}</div>
          {tr.starterTrack && <p className="muted">A graded service track links the recommended landing plain and the exposed starter seam.</p>}
          <details><summary>Choose a regional site</summary>
            <div className="surface-site-list">{REGIONAL_SITES.map(mark =>
              <button className="btn small" key={mark.id} onClick={() => select(mark.x, true)}>{mark.label}</button>)}</div></details>
          <label className="field">Survey coordinate (km north of landing basin)<input className="input" type="number" min="-500" max="500" step=".1"
            value={target === null ? '' : Math.round(target / 100) / 10} onChange={e => { if (Number.isFinite(e.target.valueAsNumber)) select(e.target.valueAsNumber * 1000,true); else setTarget(null); }} /></label>
          <dl className="kv">
            <dt>Habitat</dt><dd>{fmt(campX/1000,1)} km · hill {fmt(s.camp?.hillKm ?? 0,1)} km away</dd>
            <dt>Ship</dt><dd>{shipX === campX ? 'at the habitat' : `${fmt((shipX-campX)/1000,1)} km from habitat`}</dd>
            <dt>Rover</dt><dd>{airborne ? 'hitched to the camp' : northAway ? 'on the north survey' : longTrip ? 'with the parallax camera' : sf.roverX === null ? 'at camp' : `${fmt((sf.roverX-campX)/1000,1)} km from camp`}</dd>
            <dt>Charge</dt><dd>{sf.economy ? `${fmt(charge * ROVER_KWH_PER_EQUIVALENT_M, 2)} / ${fmt(roverRange(s) * ROVER_KWH_PER_EQUIVALENT_M, 2)} kWh` :
              `${fmt(charge/1000,0)} / ${fmt(roverRange(s)/1000,0)} km-equivalent`}</dd>
            <dt>Hop tank</dt><dd>{fmt(hopTank,0)} / {rules.hopTank} m/s</dd>
          </dl>
          {(sf.roverImpacts ?? 0) >= 3 && sf.roverX === null && !busy && !longTrip && <button className="btn small" disabled={s.settings.survival && s.survival.parts < 1}
            onClick={() => { const current = useGame.getState(); if (current.settings.survival && current.survival.parts < 1) return;
              useGame.setState({surface:{...current.surface,roverImpacts:0},survival:{...current.survival,parts:current.survival.parts-(current.settings.survival?1:0)}}); }}>Repair rover suspension{s.settings.survival ? ' · 1 spare part' : ''}</button>}
          {busy && <div className="amber" role="status">{taskProgress[sf.task!.kind]} · {fmt((sf.task!.done-t)/HOUR,1)} h left. Use Next event to advance to completion.</div>}
          {sf.economy && <button className="btn small" onClick={() => s.go('resources')}>Open camp resources</button>}
          {sf.task && (sf.task.repeat ?? 0) > 1 && <button className="btn small" onClick={() => {
            const current = useGame.getState();
            if (current.surface.task) useGame.setState({ surface: { ...current.surface, task: { ...current.surface.task, repeat: 1 } } });
          }}>Finish this haul and stop</button>}
          {airborne ? <button className="btn primary" onClick={() => useGame.setState({screen:'drive',driveTarget:sf.tow!.target})}>Resume manual tow</button> : <>
            {target !== null && driveQuote && <div className="stack">
              <strong>Selected point · {fmt(Math.abs(target-campX)/1000,1)} km {target >= campX ? 'north' : 'south'}</strong>
              <p className="muted">{tripDescription(driveQuote)}. Rock and ledges cover about {fmt(driveQuote.rock*100,0)}% of the surveyed route. Check Surface conditions for temporary hazards.</p>
              {returnQuote && <section className="surface-return-plan" aria-label="Return-energy forecast">
                <div className="row between surface-wrap"><b>Return from this waypoint</b><span className={returnQuote.reachable === false ? 'amber' : 'mono'}>{returnQuote.reachable === false ? 'Return not reachable as planned' : `${fmt(returnQuote.finalCharge * ROVER_KWH_PER_EQUIVALENT_M,2)} kWh on reaching camp`}</span></div>
                <p className={returnQuote.reachable === false ? 'amber' : 'muted'}>{tripDescription(returnQuote)}. Forecast starts after the outward leg and includes its remaining charge; changing weather or your driving can change the result.</p>
              </section>}
              <div className="row surface-wrap">
                <button className="btn primary small" disabled={busy || longTrip} onClick={driveManually}>Drive rover yourself</button>
                <button className="btn small" disabled={busy || longTrip || driveQuote.reachable === false || !tripSeconds(driveQuote)} onClick={drive}>Auto-drive rover</button>
                <button className="btn small" onClick={() => { view.current.cx = target; view.current.span = 30_000; }}>Zoom to waypoint</button>
              </div>
            </div>}
            {target === null && <button className="btn small" disabled={busy || longTrip} onClick={driveManually}>Take the rover for a drive</button>}
            {sf.roverX !== null && <button className="btn small" disabled={busy || longTrip} onClick={bringHome}>Bring the rover home</button>}
          </>}
          {atFind && <div className="callout tip"><strong>{FIND_TEXT[atFind.kind].name}</strong><p>{FIND_TEXT[atFind.kind].text}</p><button className="btn small" onClick={() => collect(atFind)}>Collect</button></div>}
        </section>
        {site && <SurfaceSitePanel sys={sys} site={site} at={t} nearby={!busy && !longTrip && (Math.min(Math.abs(site.x-roverX),Math.abs(site.x-campX)) < 750)} />}
        {nightFix && <NightFix sys={sys} catalog={catalog} at={t} camp={campX} x={roverX} onKeep={latitude => {
          const now = useGame.getState();
          useGame.setState({surface:fieldNote(now.surface,clock.t,'Star fix kept',`Measured latitude ${fmt(Math.abs(latitude),1)}° ${latitude >= 0 ? 'north' : 'south'} at the rover.`)});
        }} />}
        {target !== null && !airborne && <section className="panel panel-pad stack surface-card" aria-label="Camp relocation">
          <details><summary>Tow and redeploy camp</summary>
            <label className="field">Tow configuration<select className="input" value={assembly} onChange={e => setAssembly(e.target.value as typeof assembly)}>
              <option value="habitat">Detachable habitat</option><option value="cradle">Whole-ship cradle</option>
            </select></label>
            <p>{assembly === 'habitat' ? 'The powered habitat trailer leaves the ship at this site.' : 'The powered cradle moves the ship and habitat together.'}
              {' '}{fmt(ROVER_RIG[assembly].trailerKg / 1000, 1)} t towed mass, with independent trailer brakes.</p>
            {towQuote && <p className="muted">{tripDescription(towQuote)} for this load. Packing adds 30 min to an automatic tow.</p>}
            <p>Panels and plant packed · {Object.values(tracksToPack(s)).filter(Boolean).length} trackers suspended in transit · redeploy together.</p>
            <div className="row surface-wrap"><button className="btn small" disabled={busy || longTrip || towQuote?.reachable === false || Math.abs(target-campX)<200} onClick={()=>tow(false)}>Pack and auto-tow · {CREW[dutyOperator(s,'tow')].name}</button>
              <button className="btn small" disabled={busy || longTrip || Math.abs(target-campX)<200 || charge<2000} onClick={()=>tow(true)}>Pack and tow manually</button></div>
            {shipX !== campX && <button className="btn small" onClick={() => select(shipX,true)}>Set waypoint at the ship</button>}
          </details>
          <details><summary>Fly a surface hop</summary>
            {pads.length ? <div className="row surface-wrap">{pads.map((x,i) => <button className={`btn small ${pad === x ? 'primary' : ''}`} key={x} aria-pressed={pad === x} onClick={()=>setPadChoice(x)}>Pad {i+1} · {fmt(Math.abs(x-target),0)} m offset</button>)}</div> : <p>The scan found no safe pads near this point.</p>}
            <p className="muted">Sortie reference mass {fmt(hopMass / 1000, 2)} t before propellant. The main launch reserve uses its own mission rating.</p>
            <label className="row"><input type="checkbox" checked={carryRover} onChange={e=>setCarryRover(e.target.checked)} /> Carry rover aboard</label>
            <label className="row"><input type="checkbox" checked={crossfeed} onChange={e=>setCrossfeed(e.target.checked)} /> Open launch-fuel cross-feed</label>
            {hopInfo && <p>{fmt(hopInfo.est,0)} m/s estimated{hopAvailable && allocation ? ` · ${fmt(hopFuelUse(allocation.load, hopInfo.est).kg, 1)} kg propellant` : ''} · {fmt(hopInfo.seconds/60,1)} min{hopInfo.regional ? ` · ballistic coast tops out ${fmt(hopInfo.regional.apex/1000,1)} km above the surface` : ''}. {crossfeed && allocation ? `Up to ${fmt(allocation.load.launchKg, 1)} kg from launch stock (${fmt(reserveDebit(launchReserve, MAIN_DRY_KG, allocation.load.launchKg), 0)} m/s of launch reserve).` : 'The hop tank supplies this flight.'}</p>}
            {hopInfo && !hopAvailable && <p className="amber">The permitted tanks are short for this hop. Process ice, choose a closer pad, or authorize cross-feed.</p>}
            <button className="btn primary small" disabled={busy || longTrip || !hopAvailable} onClick={hop}>{hopInfo?.regional ? 'Open regional hop flight' : 'Fly to selected pad'}</button>
          </details>
        </section>}
        {deposit && <IceFieldPanel sys={sys} deposit={deposit} roverHere={iceAtRover && !longTrip && !airborne} campHere={iceAtCamp} busy={busy || airborne}
          onMine={()=>mine(false)} onHaul={sf.economy ? automatedHaul && rawRemaining(s, deposit) > 0 ? () => mine(true) : undefined :
            !iceAtCamp && !iceAtRover && !longTrip && sf.roverX === null && haul ? ()=>mine(true) : undefined}
          repeats={haulRepeats} changeRepeats={setHaulRepeats}
          haulInfo={automatedHaul ? `First haul · ${fmt(automatedHaul.raw,0)} kg raw material · ${fmt((automatedHaul.done - automatedHaul.start) / HOUR,1)} h including extraction.` :
            !sf.economy && !iceAtCamp && !iceAtRover && haul ? `Round trip from camp · ${tripDescription(haul)}` : undefined} />}
        {!sf.economy && <section className="panel panel-pad stack surface-card" aria-label="Surface fuel processing">
          <h3>Fuel from ice</h3>
          <p>Recover water from each load and split it into hydrogen and oxygen using the plant. Dirt in the sample reduces the yield.</p>
          <dl className="kv"><dt>Loads waiting</dt><dd>{sf.iceLoads}</dd><dt>Launch fuel made</dt><dd>{fmt(sf.fuelMade,0)} / {fmt(Math.max(0,iceCap),0)} m/s</dd></dl>
          <button className="btn small primary" disabled={busy || airborne || iceCapped || sf.iceLoads < 1} onClick={()=>queue('process',rules.isruDays*24*HOUR)}>Process a load · {rules.isruDays} {rules.isruDays === 1 ? 'day' : 'days'}{iceToHop ? ' · hop tank' : ''}</button>
        </section>}
        <details className="panel panel-pad surface-card"><summary>Surface conditions</summary>
          {weather.length ? <ul className="surface-goals">{weather.slice(0,6).map(event => <li key={event.id}>
            <strong>{SURFACE_EVENT_NAME[event.kind]}</strong><span>{event.at <= t ? 'Active' : `In ${fmt((event.at-t)/HOUR,1)} h`} · around {fmt(event.x/1000,1)} km</span>
          </li>)}</ul> : <p>No local surface events forecast.</p>}
        </details>
        <FieldLog />
        </>}
      </div>
    </div>
  );
}

