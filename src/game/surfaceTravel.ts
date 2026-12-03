import { DAY, HOUR } from '../engine/constants';
import { panelIrradiance, ROVER_KWH_PER_EQUIVALENT_M } from '../engine/resourceFlows';
import { parallaxSite, surfaceGravity } from '../engine/measure';
import type { Site, StarSystem } from '../engine/types';
import { ROVER_RIG, roverForces, roverRoadEnergy, type RoverRig } from '../engine/roverMotion';
import { northSite } from './shadowObservation';
import { inStorm } from './survival';
import { coordinateAt, REGIONAL_SITES, groundAt, groundGrade, GROUND } from '../engine/surfaceRegion';
import type { Terrain } from '../engine/descent';
import type { GameState } from './store';

export const ROVER_KMH = 15;
export const TOW_KMH = ROVER_RIG.habitat.towSpeed * 3.6;
export const ROVER_RANGE = 120_000;
export const CHARGE_PER_HOUR = 10_000;

type Equipment = Pick<GameState, 'settings' | 'survival'> & Partial<Pick<GameState, 'seed' | 'surface'>>;
const rangeFactor = (s: Equipment) => s.settings.challenges?.includes('rover') ? .5 : 1;
const upgraded = (s: Equipment) => s.settings.survival && s.survival.upgrades.includes('rover');
export const roverRange = (s: Equipment) => ROVER_RANGE * (upgraded(s) ? 1.5 : 1) * rangeFactor(s);
export const localRoverSpeed = (s: Equipment) => ROVER_KMH * rangeFactor(s);
export const expeditionRoverSpeed = (s: Equipment) => (upgraded(s) ? 700 : 400) * 1000 * rangeFactor(s);

export interface RoverTrip {
  from: number;
  to: number;
  driveSeconds: number;
  chargeSeconds: number;
  energy: number;
  initialCharge: number;
  finalCharge: number;
  reachable?: boolean;
  blocked?: 'sun' | 'grade';
  stopX?: number;
  detourMetres?: number;
}

export function roverTrip(s: Equipment, from: number, to: number, energy: number, speed: number, factor = 1): RoverTrip {
  const initialCharge = Math.max(0, Math.min(roverRange(s), energy));
  const distance = Math.abs(to - from);
  const required = Math.max(0, distance * factor);
  const solar = Math.max(0, required - initialCharge);
  return { from, to, driveSeconds: distance / Math.max(1e-6, speed), chargeSeconds: solar / CHARGE_PER_HOUR * 2 * HOUR,
    energy: required, initialCharge, finalCharge: Math.max(0, initialCharge - required) };
}

export const FIELD_WING_KW = 1.8;
export const FIELD_SOLAR_LOOKAHEAD_DAYS = 8;
export const FIELD_CHARGE_RESERVE = .08;
/** A round-trip survey supported by the current battery alone, in 10 km steps.
 * Keep the normal field reserve after returning; never invent solar charging. */
export function batteryRoundTripBaselineKm(s: Equipment) {
  const capacity = roverRange(s), charge = Math.max(0, Math.min(capacity, s.surface?.roverBattery ?? capacity));
  return Math.max(0, Math.floor((charge - FIELD_CHARGE_RESERVE * capacity) / 20_000) * 10);
}
export const RELAY_WING_KW = 4.5;
export const fieldWingAt = (x: number) => REGIONAL_SITES.some(site =>
  (site.kind === 'relay' || site.id === 'high-plateau') && Math.abs(site.x - x) < 1200) ? RELAY_WING_KW : FIELD_WING_KW;

export function chargeField(s: Equipment, sys: StarSystem, at: number, site: Site, ratedPower: number, kwhNeeded: number,
  timeLimit = FIELD_SOLAR_LOOKAHEAD_DAYS * DAY) {
  let seconds = 0;
  let received = 0;
  while (received + 1e-8 < kwhNeeded && seconds < timeLimit) {
    const step = Math.min(HOUR / 4, timeLimit - seconds);
    const mid = at + seconds + step / 2;
    const storm = s.settings.survival && inStorm(s.seed ?? sys.seed, Math.floor(mid / DAY));
    received += step / HOUR * ratedPower * panelIrradiance(sys, mid, site, null, storm, 0);
    seconds += step;
  }
  return { seconds, received };
}

interface ChargingRoute {
  sys: StarSystem;
  at: number;
  location: (x: number) => Site;
  ratedPower: (x: number) => number;
}

function routeWithSun(s: Equipment, trip: RoverTrip, { sys, at, location, ratedPower }: ChargingRoute): RoverTrip {
  if (trip.energy <= 0) return trip;
  const capacity = roverRange(s);
  const reserve = FIELD_CHARGE_RESERVE * capacity;
  let charge = trip.initialCharge;
  let remaining = trip.energy;
  let time = at;
  let stopped = 0;
  while (remaining > 1e-6) {
    const progress = 1 - remaining / trip.energy;
    const usable = Math.max(0, charge - reserve);
    const next = Math.min(remaining, usable > 1 ? usable : .5 * capacity);
    if (charge < next + reserve) {
      const x = trip.from + (trip.to - trip.from) * progress;
      const site = location(x);
      const rate = ratedPower(x);
      const setup = 10 * 60;
      const supply = chargeField(s, sys, time + setup, site, rate, (next + reserve - charge) * ROVER_KWH_PER_EQUIVALENT_M,
        FIELD_SOLAR_LOOKAHEAD_DAYS * DAY - setup);
      time += setup + supply.seconds;
      stopped += setup + supply.seconds;
      charge = Math.min(capacity, charge + supply.received / ROVER_KWH_PER_EQUIVALENT_M);
      if (charge + 1e-5 < next + reserve) return { ...trip, reachable: false, blocked: 'sun', stopX: x,
        chargeSeconds: stopped, finalCharge: Math.max(0, charge) };
    }
    charge -= next;
    remaining -= next;
    time += trip.driveSeconds * next / trip.energy;
  }
  return { ...trip, reachable: true, chargeSeconds: stopped, finalCharge: Math.max(0, charge) };
}

export function remoteRoverTrip(s: Equipment, from: number, to: number,
  context?: { sys: StarSystem; at: number; heading: 'north' | 'parallax' }) {
  // Remote itineraries can stop and unfold the solar wing. Two hours per
  // 10 km-equivalent budgets for daylight and the packing cycle.
  const route = roverTrip(s, from, to, s.surface?.roverBattery ?? roverRange(s), expeditionRoverSpeed(s) / DAY);
  if (s.surface?.economy && context) {
    const { sys, at, heading } = context;
    return routeWithSun(s, route, { sys, at, ratedPower: () => FIELD_WING_KW,
      location: x => heading === 'north' ? northSite(sys.site, x, sys.home.radius) : parallaxSite(sys, sys.site, x) });
  }
  // Model-only consumers without equipment state request drive time.
  return s.surface ? route : { ...route, chargeSeconds: 0 };
}

export function terrainTravel(seed: number, terrain: Terrain, from: number, to: number, gravity = 10, rig: RoverRig = 'solo', payloadKg = 0) {
  const distance = Math.abs(to - from);
  const n = Math.max(1, Math.ceil(distance / 125));
  const direction = Math.sign(to - from);
  let energy = 0;
  let slow = 0;
  let detourMetres = 0;
  let rock = 0;
  let blockedAt: number | undefined;
  for (let i = 0; i < n; i++) {
    const x0 = from + (to - from) * i / n;
    const x1 = from + (to - from) * (i + 1) / n;
    const x = (x0 + x1) / 2;
    const material = groundAt(seed, x, terrain);
    const positions = [x0, x, x1];
    const local = positions.map(q => ({ ground: groundAt(seed, q, terrain), grade: Math.tan(groundGrade(terrain, q)) }));
    function safe(factor: number) {
      return local.every(({ ground, grade }) => {
        const forces = roverForces(ground, Math.atan(grade / factor), gravity, rig, payloadKg);
        const pull = forces.grade * direction;
        return pull + forces.rolling <= forces.drive && -pull - forces.rolling <= forces.brakes;
      });
    }
    // Stable slopes may be crossed via surveyed switchbacks. The map is a
    // transect, so only the north/south projection is drawn. Very steep faces
    // still need a different route or recovery equipment.
    const detour = [1, 1.5, 2, 3].find(safe);
    if (!detour) blockedAt ??= x;
    const factor = detour ?? 1;
    const stride = (distance / n) * factor;
    const averageSlope = Math.atan((terrain.height(x1) - terrain.height(x0)) / Math.max(1e-9, stride) * direction);
    const forces = roverForces(material, averageSlope, gravity, rig, payloadKg);
    energy += roverRoadEnergy(forces, direction) * stride;
    slow += factor / GROUND[material].speed;
    detourMetres += (factor - 1) * distance / n;
    if (material === 'scree' || material === 'ledge') rock++;
  }
  return { energy, timeFactor: slow / n, rock: rock / n, detourMetres, blockedAt };
}

interface LocalRouteContext { sys: StarSystem; at: number; camp: number; payloadKg?: number }

export function plannedSurfaceTrip(s: Equipment, seed: number, terrain: Terrain, from: number, to: number, charge: number, load: false | true | 'cradle' = false,
  context?: LocalRouteContext) {
  const rig = load === 'cradle' ? 'cradle' : load ? 'habitat' : 'solo';
  const gravity = context ? surfaceGravity(context.sys) : 10;
  const road = terrainTravel(seed, terrain, from, to, gravity, rig, context?.payloadKg ?? s.surface?.economy?.bin ?? 0);
  const cruise = Math.min(localRoverSpeed(s) / 3.6, ROVER_RIG[rig].towSpeed);
  const storm = !!context && s.settings.survival && inStorm(s.seed ?? seed, Math.floor(context.at / DAY));
  const speed = cruise / road.timeFactor * (storm ? .65 : 1);
  const distance = Math.abs(to - from);
  const trip = roverTrip(s, from, to, charge, speed, (distance ? road.energy / distance : 0) * (storm ? 1.14 : 1));
  if (context && road.blockedAt !== undefined) return { ...trip, rock: road.rock, reachable: false, blocked: 'grade' as const, stopX: road.blockedAt };
  const itinerary = { ...trip, detourMetres: road.detourMetres };
  const plan = context ? routeWithSun(s, itinerary, { sys: context.sys, at: context.at, ratedPower: fieldWingAt,
    location: x => coordinateAt(context.sys, context.camp, x) }) : itinerary;
  return { ...plan, rock: road.rock };
}

export function roverReserved(s: Pick<GameState, 'rover' | 'northTrip'> & Partial<Pick<GameState, 'surface'>>, at: number) {
  return s.rover.arriveAt > at || s.rover.dist > 0 || s.rover.target > 0 ||
    s.northTrip.arriveAt > at || s.northTrip.dist > 0 || !!s.surface?.tow;
}
