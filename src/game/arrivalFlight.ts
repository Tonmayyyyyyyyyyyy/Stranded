import { flightAtmosphere } from '../engine/atmosphere';
import { G, DAY } from '../engine/constants';
import { arrivalRoutes, type EntryPlanet, type EntryRoute } from '../engine/entry';
import type { StarSystem } from '../engine/types';
import { cross, dot, norm } from '../engine/vec';
import type { DestinationPad } from './arrivalSites';
import type { Outcome } from './store';

export const arrivalPlanet = (sys: StarSystem): EntryPlanet => ({
  radius: sys.target.radius, mu: G * sys.target.mass, ...flightAtmosphere(!!sys.features.real, true),
});

/** Charge only entry/descent time actually flown, including an interrupted leg. */
export function arrivalProgress(outcome: Outcome, seconds: number, thermal?: { peakFlux: number; peakPressure: number; heat: number }): Outcome {
  const elapsed = Number.isFinite(seconds) ? Math.max(0,seconds) : 0;
  const cruise = outcome.cruise;
  return {...outcome, approach:outcome.approach && {...outcome.approach,...thermal},
    cruise:cruise && {...cruise,elapsed:cruise.elapsed+elapsed,
      airLeft:cruise.airLeft===undefined?undefined:Math.max(0,cruise.airLeft-elapsed/DAY),
      foodLeft:cruise.foodLeft===undefined?undefined:Math.max(0,cruise.foodLeft-elapsed/DAY)}};
}

export function routeOptions(outcome: Outcome, sys: StarSystem) {
  const { result } = outcome;
  const e = result.encounter;
  if (!e || !['success', 'flyby'].includes(result.outcome)) return [];
  const speed2 = dot(e.velocity, e.velocity);
  const travel = Math.max(0, -dot(e.position, e.velocity) / Math.max(1, speed2));
  const planet = arrivalPlanet(sys);
  const distance = norm(e.position);
  const excess = Math.sqrt(Math.max(0, speed2 - 2 * planet.mu / distance));
  return arrivalRoutes(planet, excess, e.parkingRadius, e.aimCost, travel, {
    distance, radial: dot(e.position, e.velocity) / distance, tangential: cross(e.position, e.velocity)[2] / distance,
  });
}

export function routeFits(outcome: Outcome, option: EntryRoute) {
  const { result, cruise } = outcome;
  const remaining = result.fuelLeft + result.captureCost;
  const availableDays = Math.min(cruise?.airLeft ?? Infinity, cruise?.foodLeft ?? Infinity);
  return option.cost <= remaining && option.forecast.condition === 'descent' &&
    option.setupSeconds + option.forecast.state.seconds <= availableDays * DAY;
}

export function useArrivalRoute(outcome: Outcome, route: EntryRoute, pad?: DestinationPad): Outcome {
  const { result, cruise } = outcome;
  const elapsed = route.setupSeconds;
  return {
    ...outcome, approach: { route, pad },
    result: { ...result, outcome: 'success', captureCost: route.cost, totalCost: result.departCost + result.correctionCost + route.cost,
      fuelLeft: result.fuelLeft + result.captureCost - route.cost },
    cruise: cruise && { ...cruise, elapsed: cruise.elapsed + elapsed,
      airLeft: cruise.airLeft === undefined ? undefined : Math.max(0, cruise.airLeft - elapsed / DAY),
      foodLeft: cruise.foodLeft === undefined ? undefined : Math.max(0, cruise.foodLeft - elapsed / DAY) },
  };
}
