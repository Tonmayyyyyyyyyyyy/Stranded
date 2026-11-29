import { DEG, G } from '../engine/constants';
import { makeTerrain, type DescentParams, type Terrain } from '../engine/descent';
import { planetPos } from '../engine/ephemeris';
import { descentHandoff, type EntryRoute } from '../engine/entry';
import { destinationSite, skyAtDestination, type ObservationSite } from '../engine/flightSites';
import { surveyLandingSites, type LandingSite } from '../engine/landingScan';
import type { StarSystem } from '../engine/types';
import { scale, type Vec3 } from '../engine/vec';
import { arrivalPlanet } from './arrivalFlight';
import type { Outcome } from './store';

export interface DestinationPad extends LandingSite {
  id: string;
  label: string;
  coordinate: ObservationSite;
  daylight: boolean;
}

export function destinationTerrain(sys: StarSystem): Terrain {
  const tr = makeTerrain(sys.seed + 101, Math.round(sys.hillHeight * .7));
  const names = { flat: 'Beacon Plain', ice: 'Glacier Shelf', hill: 'Survey Ridge' };
  return { ...tr, features: tr.features.map(f => ({ ...f, label: names[f.kind] })) };
}

export function descentParameters(sys: StarSystem, assist: boolean): DescentParams {
  const planet = arrivalPlanet(sys);
  const g = G * sys.target.mass / sys.target.radius ** 2;
  return { g, rho0: planet.rho0, scaleH: planet.scaleH, thrust: 2.6 * g,
    bodyCdA: .0025, chuteCdA: .1, chuteMaxQ: 3600, chuteMaxSpeed: 315, turnAccel: 1.4, assist };
}

function incomingFootprint(sys: StarSystem, outcome: Outcome, downrange = 0): Vec3 {
  const encounter = outcome.result.encounter;
  const epoch = encounter?.at ?? outcome.plan.departTime + outcome.plan.tof;
  if (!encounter) return scale(planetPos(sys.target, epoch), -1);
  const angle = downrange / sys.target.radius;
  const [x, y, z] = encounter.position;
  return [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z];
}

export function touchdownCoordinate(sys: StarSystem, outcome: Outcome, at: number, x: number, id: string, downrange = 0) {
  return destinationSite(sys, at, incomingFootprint(sys, outcome, downrange * (outcome.approach?.route.trackSense ?? 1)), x, id);
}

export function scanDestination(sys: StarSystem, outcome: Outcome, route: EntryRoute, descentFuel: number, assist: boolean): DestinationPad[] {
  if (route.forecast.condition !== 'descent') return [];
  const tr = destinationTerrain(sys);
  const at = (outcome.result.encounter?.at ?? outcome.plan.departTime + outcome.plan.tof) + route.setupSeconds + route.forecast.state.seconds;
  const p = descentParameters(sys, assist);
  const start = { x: -3500, ...descentHandoff(route.forecast.state), th: 0, om: 0, fuel: descentFuel, chute: 'stowed' as const, t: 0 };
  const land = surveyLandingSites(p, start, tr, 1);
  return land.map((site) => {
    const coordinate = destinationSite(sys, at, incomingFootprint(sys, outcome, route.forecast.state.downrange * (route.trackSense ?? 1)), site.x, site.kind);
    return { ...site, id: site.kind, label: tr.features.find(f => f.kind === site.kind)!.label, coordinate,
      daylight: skyAtDestination(sys, at, coordinate).sun.alt > -0.8 * DEG };
  });
}

export function landingPrecision(pad: DestinationPad | undefined, x: number, clean: boolean) {
  if (!pad || !clean || Math.abs(pad.x - x) > 125) return undefined;
  return Math.abs(pad.x - x);
}
