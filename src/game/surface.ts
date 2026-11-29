import { identityKey, identityOf } from './expeditionRecord';
import { ROVER_KWH_PER_EQUIVALENT_M } from '../engine/resourceFlows';
import { CREW } from './narrativeState';
// The landing area as a place to explore (docs/DESIGN-V2.md §10): rover trips
// to finds, moving the camp (towing or hopping the ship) and turning ice into
// rocket propellant. All distances are along the 1D landing strip (m).

import { siteLocation } from '../engine/flightSites';
import { coordinateAt, iceDeposits, LOCAL_LIMIT, REGIONAL_SITES, REGION_LIMIT, regionalTerrain } from '../engine/surfaceRegion';
import { economyHaul, finishEconomyHaul } from './economy';
import { fieldNote } from './surfaceMissions';
import { CHARGE_PER_HOUR, roverRange } from './surfaceTravel';
import { eventActive, surfaceEvents, SURFACE_EVENT_NAME } from './surfaceWeather';
import { DAY, DEG, HOUR } from '../engine/constants';
import { hash32 } from '../engine/rng';
import { makeTerrain, siteAt, type Terrain } from '../engine/descent';
import { starAltitude } from '../engine/sky';
import type { StarSystem } from '../engine/types';
import type { Difficulty } from '../engine/types';
import type { GameState } from './store';

export const STRIP = REGION_LIMIT;
export { ROVER_KMH, TOW_KMH, roverRange } from './surfaceTravel';
export const ICE_LOAD_DV = 100; // m/s of launch fuel per processed load

export type FindKind = 'parts' | 'meteorite' | 'clue';
export interface Find {
  id: string;
  kind: FindKind;
  x: number;
}

const rnd = (seed: number, i: number) => hash32(seed, i, 0x7a1) / 4294967296;

/** Deterministic finds scattered over the strip, revealed by the rover's scanner. */
export function findsFor(seed: number): Find[] {
  const kinds: FindKind[] = ['parts', 'parts', 'parts', 'meteorite', 'meteorite', 'clue'];
  const local = kinds.map((kind, i) => ({ id: `${kind}-${i}`, kind, x: (rnd(seed, i) * 2 - 1) * (LOCAL_LIMIT - 3e3) }));
  const regional: Find[] = [
    { id: 'halcyon-survey-cache', kind: 'clue', x: -383_000 },
    { id: 'basalt-metal', kind: 'meteorite', x: -104_000 + 3000 * rnd(seed, 31) },
    { id: 'relay-spares', kind: 'parts', x: 46_000 },
    { id: 'white-basin-meteorite', kind: 'meteorite', x: 323_000 + 3000 * rnd(seed, 32) },
    { id: 'cairn-spares', kind: 'parts', x: 95_000 + 2200 * rnd(seed, 33) },
  ];
  return [...local, ...regional];
}

export const SCAN_RANGE = 1500;

/** The nearest spot to x (within 400 m) gentle enough to land a hop on. */
export function safePad(tr: Terrain, x: number) {
  const slope = (q: number) => Math.abs(tr.height(q + 6) - tr.height(q - 6)) / 12;
  const ok = (q: number) => Math.abs(q) <= STRIP - 100 && [-6, 0, 6].every((k) => slope(q + k) < 0.1);
  for (let r = 0; r <= 400; r += 2) {
    if (ok(x + r)) return x + r;
    if (ok(x - r)) return x - r;
  }
  return x;
}

const terrains = new WeakMap<StarSystem, Terrain>();
export function terrainFor(sys: StarSystem): Terrain {
  const prior = terrains.get(sys);
  if (prior) return prior;
  const terrain = regionalTerrain(makeTerrain(sys.seed, sys.hillHeight), sys.seed);
  terrains.set(sys, terrain);
  return terrain;
}

export function depositsFor(sys: StarSystem) {
  const ice = terrainFor(sys).features.find(f => f.kind === 'ice')!;
  return iceDeposits(sys.seed, ice);
}

export function relocateCamp(s: GameState, sys: StarSystem, x: number) {
  const site = campDistances(terrainFor(sys), x);
  const position = { ...coordinateAt(sys, s.camp?.x ?? 0, x), height: terrainFor(sys).height(x) };
  return { ...site, x, landing: s.camp?.landing ?? 'clean' as const,
    coordinate: siteLocation(sys, 'home', position, site.site) };
}

export function scanRoute(sf: GameState['surface'], sys: StarSystem, from: number, to: number) {
  const lo = Math.min(from, to) - SCAN_RANGE;
  const hi = Math.max(from, to) + SCAN_RANGE;
  const findIds = findsFor(sys.seed).filter(f => f.x >= lo && f.x <= hi && !sf.found.includes(f.id)).map(f => f.id);
  const iceIds = depositsFor(sys).filter(d => d.x + d.width / 2 >= lo && d.x - d.width / 2 <= hi && !(sf.scanned ?? []).includes(d.id)).map(d => d.id);
  return !findIds.length && !iceIds.length ? sf : { ...sf, found: [...sf.found, ...findIds], scanned: [...sf.scanned ?? [], ...iceIds] };
}

export function markSurfaceVisit(sf: GameState['surface'], x: number, at: number) {
  const arrived = REGIONAL_SITES.find(site => site.kind !== 'edge' && Math.abs(site.x - x) < 750);
  if (!arrived || (sf.visited ?? []).includes(arrived.id)) return sf;
  return fieldNote({ ...sf, visited: [...sf.visited ?? [], arrived.id] }, at, arrived.label, arrived.description);
}

export function remainingIce(sf: GameState['surface'], deposit: { id: string; loads: number }) {
  return Math.max(0, deposit.loads - (sf.deposits?.[deposit.id] ?? 0));
}

export function campDistances(tr: Terrain, x: number) {
  const ice = tr.features.find((f) => f.kind === 'ice')!;
  return {
    site: siteAt(tr, x),
    hillKm: Math.abs(x - tr.hillX) / 1000,
    iceKm: x < ice.x0 ? (ice.x0 - x) / 1000 : x > ice.x1 ? (x - ice.x1) / 1000 : 0,
  };
}

/**
 * Textbook Δv for an impulsive ballistic hop of distance d (45° launch). Real
 * hops cost far more (finite thrust, drag, the landing): see engine/hop.ts.
 */
export const hopCost = (g: number, d: number) => 2 * Math.sqrt(g * Math.max(0, d));

export interface SurfaceRules {
  /** Capacity of the separate hop tank (m/s); 0 = hops use launch fuel. */
  hopTank: number;
  /** How the hop tank refills: at each expedition-day boundary, over three days, only from ice, or never. */
  hopRefill: 'nightly' | 'slow' | 'ice' | 'none';
  /** Days to process one load of ice. */
  isruDays: number;
  /** Most fuel ice can add, as a share of the mode's spare fuel. */
  isruCap: number;
}

export const SURFACE_RULES: Record<Difficulty, SurfaceRules> = {
  // Sized from flown hops (engine/hop.ts): a well-flown 5 km hop at 1 g takes about 1.3 km/s.
  stargazer: { hopTank: 6000, hopRefill: 'nightly', isruDays: 1, isruCap: 0.4 },
  cadet: { hopTank: 4000, hopRefill: 'nightly', isruDays: 2, isruCap: 0.4 },
  navigator: { hopTank: 2200, hopRefill: 'slow', isruDays: 3, isruCap: 0.25 },
  astronomer: { hopTank: 1400, hopRefill: 'ice', isruDays: 4, isruCap: 0.15 },
  legend: { hopTank: 1150, hopRefill: 'ice', isruDays: 5, isruCap: 0.1 },
};

/** Spare fuel of the system above the ideal transfer (the base for the ice cap). */
export const spareFuel = (sys: StarSystem) => sys.fuelDv - sys.hohmann.departCost - sys.hohmann.captureCost;


/** Things that happen on the surface as time passes: tasks finishing, charging, refills. */
export function advanceSurface(s: GameState, sys: StarSystem, t0: number, t1: number): Partial<GameState> {
  const rules = SURFACE_RULES[s.settings.difficulty];
  let sf = s.surface;
  const patch: Partial<GameState> = {};
  const capacity = roverRange(s);
  const camp = s.camp?.x ?? 0;
  if (sf.roverBattery > capacity) sf = { ...sf, roverBattery: capacity };
  if (sf.hopTank < 0) sf = { ...sf, hopTank: rules.hopTank };
  const parallax = s.rover.trip;
  const survey = s.northTrip.trip;
  let settledRemote = false;
  if (parallax && s.rover.arriveAt > t0 && s.rover.arriveAt <= t1) {
    sf = { ...sf, roverBattery: parallax.finalCharge };
    settledRemote = true;
  }
  if (survey && s.northTrip.arriveAt > t0 && s.northTrip.arriveAt <= t1) {
    sf = { ...sf, roverBattery: survey.finalCharge };
    settledRemote = true;
  }
  const remote = s.rover.arriveAt > t1 || s.rover.target > 0 || s.rover.dist > 0 || s.northTrip.arriveAt > t1 || s.northTrip.dist > 0;
  if (!sf.economy && !remote && !settledRemote && !sf.manualDriving && !sf.task && !sf.tow && sf.roverBattery < capacity && t1 > t0) {
    let charged = 0;
    const roverX = sf.roverX;
    if (roverX === null) charged = (t1 - t0) / HOUR * CHARGE_PER_HOUR;
    else if (REGIONAL_SITES.some(site => (site.kind === 'relay' || site.id === 'high-plateau') && Math.abs(site.x - roverX) < 1200)) {
      const site = coordinateAt(sys, camp, roverX);
      for (let time = t0; time < t1 && sf.roverBattery + charged < capacity; time += HOUR) {
        const seconds = Math.min(HOUR, t1 - time);
        if (starAltitude(sys, time + seconds / 2, site) > 4 * DEG) charged += seconds / HOUR * CHARGE_PER_HOUR * .55;
      }
    }
    if (charged) sf = { ...sf, roverBattery: Math.min(capacity, sf.roverBattery + charged) };
  }

  const d0 = Math.floor(t0 / DAY);
  const d1 = Math.floor(t1 / DAY);
  if (!sf.economy && d1 > d0 && sf.hopTank < rules.hopTank) {
    if (rules.hopRefill === 'nightly') sf = { ...sf, hopTank: rules.hopTank };
    else if (rules.hopRefill === 'slow') sf = { ...sf, hopTank: Math.min(rules.hopTank, sf.hopTank + ((d1 - d0) * rules.hopTank) / 3) };
  }
  if (!s.tutorial.active && (sf.economy || s.settings.survival || sf.iceQueue?.length) && Math.floor(t1 / HOUR) !== Math.floor(t0 / HOUR)) {
    const latestForecast = Math.max(t0, Math.floor(t1 / DAY) * DAY - DAY);
    for (const event of surfaceEvents(sys, camp, latestForecast)) {
      if ((sf.events ?? []).includes(event.id) || !eventActive(event, Math.max(t0, event.at), camp) || event.at > t1) continue;
      if (event.kind === 'dust' && (s.settings.survival || sf.economy) && s.phase !== 'hop' && !sf.tow && sf.task?.kind !== 'tow') {
        if (sf.economy) sf = { ...sf, economy: { ...sf.economy, dust: sf.economy.dust * .45 } };
        else patch.survival = { ...s.survival, power: Math.min(100, s.survival.power + 5) };
        sf = fieldNote({ ...sf, events: [...sf.events ?? [], event.id].slice(-80) }, event.at, 'Panels cleared', 'A passing dust devil lifted dust from the solar panels.');
      }
      if (!sf.economy && event.kind === 'boil-off' && (sf.iceQueue?.length ?? 0) > 0) {
        sf = fieldNote({ ...sf, events: [...sf.events ?? [], event.id].slice(-80),
          iceQueue: sf.iceQueue?.map(load => ({ ...load, water: load.water * .96 })) }, event.at, SURFACE_EVENT_NAME[event.kind], 'Heat reduced the recoverable water in stored samples by 4%.');
      }
    }
  }

  const task = sf.task;
  if (task && t1 >= task.done) {
    const destination = task.toX ?? camp;
    const from = sf.roverX ?? camp;
    if (task.trip) sf = { ...sf, roverBattery: Math.min(capacity, task.trip.finalCharge) };
    if (task.kind === 'drive') {
      const parked = Math.abs(destination - camp) < 200;
      sf = scanRoute(sf, sys, from, destination);
      sf = markSurfaceVisit({ ...sf, roverX: parked ? null : destination,
        roverBattery: task.trip ? sf.roverBattery : Math.max(0, sf.roverBattery - Math.abs(destination - from)) }, destination, task.done);
    } else if (task.kind === 'tow' && s.camp) {
      const x = task.toX ?? sf.roverX ?? camp;
      patch.camp = relocateCamp(s, sys, x);
      if (task.trackers) Object.assign(patch, task.trackers);
      const assembly = task.assembly ?? sf.assembly ?? 'habitat';
      sf = fieldNote(markSurfaceVisit({ ...sf, roverX: null, tows: (sf.tows ?? 0) + 1,
        shipX: assembly === 'cradle' ? x : sf.shipX ?? camp, assembly }, x, task.done), task.done, 'Camp redeployed', `${CREW[task.operator ?? 'echo'].name} completed the tow. The packed equipment and trackers are back in service.`);
    } else if (sf.economy && task.kind === 'haul' && task.raw !== undefined && task.deposit) {
      sf = finishEconomyHaul({ ...s, surface: sf }, sys, task.deposit, task.raw, task.done);
    } else if (task.kind === 'mine' || task.kind === 'haul') {
      const deposit = depositsFor(sys).find(d => d.id === (task.deposit ?? 'starter'));
      if (deposit && remainingIce(sf, deposit) > 0) {
        sf = fieldNote({ ...sf, roverX: task.kind === 'haul' ? null : sf.roverX, iceLoads: sf.iceLoads + 1,
          roverBattery: task.kind === 'haul' && !task.trip ? Math.max(0, sf.roverBattery - 2 * Math.abs(deposit.x - camp)) : sf.roverBattery,
          deposits: { ...sf.deposits, [deposit.id]: (sf.deposits?.[deposit.id] ?? 0) + 1 },
          iceQueue: [...sf.iceQueue ?? [], { source: deposit.id, water: deposit.purity }] }, task.done, 'Ice recovered', 'One load of raw ice is ready for processing.');
      }
    } else if (task.kind === 'process' && sf.iceLoads > 0) {
      const cap = Math.max(0, rules.isruCap * spareFuel(sys));
      const legacy = sf.iceLoads > (sf.iceQueue?.length ?? 0);
      const water = legacy ? .78 : sf.iceQueue?.[0]?.water ?? .78;
      const yieldDv = ICE_LOAD_DV * water / .78;
      sf = { ...sf, iceLoads: Math.max(0, sf.iceLoads - 1), iceQueue: legacy ? sf.iceQueue : sf.iceQueue?.slice(1) };
      if (rules.hopRefill === 'ice' && sf.hopTank < rules.hopTank) {
        sf = fieldNote({ ...sf, hopTank: Math.min(rules.hopTank, sf.hopTank + yieldDv * 4) }, task.done, 'Hop tank refilled', 'The surface plant processed one load into propellant.');
      } else {
        const add = Math.max(0, Math.min(yieldDv, cap - sf.fuelMade));
        sf = fieldNote({ ...sf, fuelMade: sf.fuelMade + add }, task.done, 'Ice processed', 'Recovered water contributed to the launch reserve.');
        patch.penaltyDv = s.penaltyDv - add;
      }
    }
    if ((task.kind==='drive'||task.kind==='tow')&&task.trip&&Math.abs(task.trip.to-task.trip.from)>=100&&!s.tutorial.active&&!s.settings.freeRoam&&!s.schoolSession&&!s.settings.flightPractice) {
      const id=`${s.runId}:transport:${task.kind}:${task.start??0}:${task.done}`,quality=task.trip.finalCharge>=capacity*.1?90:65;
      if(!s.memories.medals.some(m=>m.id===id))patch.memories={...s.memories,medals:[...s.memories.medals,{id,kind:task.kind==='tow'?'tow':'rover',tier:quality>=85?'gold':'silver',quality,assisted:true,at:task.done,
        detail:`Delegated route · ${Math.abs(task.trip.to-task.trip.from).toFixed(0)} m · ${(task.trip.energy*ROVER_KWH_PER_EQUIVALENT_M).toFixed(2)} kWh drive work · ${(100*task.trip.finalCharge/capacity).toFixed(0)}% arrival charge.`,
        next:'Compare the route and charging windows before committing another leg.',context:`${identityKey(identityOf(s))}:${JSON.stringify({kind:task.kind,from:task.trip.from,to:task.trip.to,start:task.start,assembly:task.assembly,payload:s.surface.economy?.bin??0,initialCharge:task.trip.initialCharge})}`} ]};
    }
    sf = { ...sf, task: null };
    if (task.repeat && task.repeat > 1 && task.deposit && sf.economy) {
      const seam = depositsFor(sys).find(deposit => deposit.id === task.deposit);
      const next = seam && economyHaul({ ...s, surface: sf }, sys, seam, t1, task.repeat - 1);
      if (next) sf = { ...sf, task: next };
      else sf = fieldNote(sf, t1, 'Ice hauling paused', 'Check the seam, plant water storage and rover charging forecast before sending another haul.');
    }
  }
  if (sf !== s.surface) patch.surface = sf;
  return patch;
}
