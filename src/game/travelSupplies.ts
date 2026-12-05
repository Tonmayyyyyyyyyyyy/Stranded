import { DAY } from '../engine/constants';
import { heading, rotatePlanar } from '../engine/cruiseNavigation';
import { planetPos } from '../engine/ephemeris';
import { launchCoastStart, simulateLaunch, type CruiseBurn, type FlownEscape, type LaunchPlan } from '../engine/launch';
import type { StarSystem } from '../engine/types';
import { lifeSupportEnd, o2Rate } from './survival';
import type { GameState, Outcome } from './store';

// Sealed cruise stores are fixed provisioning, independent of the measured
// orbit. They keep the existing surface observation window viable.
const CRUISE_RESERVE: Readonly<Record<number, number>> = { 4: 430, 5: 125, 6: 65, 7: 1750, 9: 245 };
export const cruiseReserve = (chapter: number) => CRUISE_RESERVE[chapter] ?? 255;

export interface CruiseSupplies {
  air: number; // days of air at the ship's cruise rate
  food?: number; // survival only
  needs: number; // days of cruise
  canDepart: boolean;
}

export function cruiseSupplies(s: GameState, sys: StarSystem, now: number, plan: LaunchPlan): CruiseSupplies | null {
  if (s.settings.freeRoam || s.tutorial.active) return null;
  const end = lifeSupportEnd(s, sys, now);
  const reserve = cruiseReserve(s.chapter);
  const departure = Math.max(now, plan.departTime);
  const daysWaiting = (departure - now) / DAY;
  const needs = plan.tof / DAY;
  const canDepart = departure < end;
  return s.settings.survival
    ? { air: reserve + Math.max(0, s.survival.o2 - daysWaiting * o2Rate(s.survival)),
        food: reserve + Math.max(0, s.survival.food - daysWaiting), needs, canDepart }
    : { air: reserve + Math.max(0, (end - departure) / DAY), needs, canDepart };
}

export function cruiseLimit(supplies: CruiseSupplies) {
  return Math.min(supplies.air, supplies.food ?? Infinity);
}

export function flyTransfer(s: GameState, sys: StarSystem, budget: number, plan: LaunchPlan, escape?: FlownEscape): Outcome {
  const flown = escape ? { ...plan, departTime: escape.at, tof: plan.departTime + plan.tof - escape.at } : plan;
  const supplies = cruiseSupplies(s, sys, plan.departTime, flown);
  const campEnd = lifeSupportEnd(s, sys, plan.departTime);
  const limit = supplies ? cruiseLimit(supplies) * DAY : Infinity;
  const result = simulateLaunch({ ...sys, fuelDv: budget, lifeSupport: supplies?.canDepart === false ? -Infinity : Infinity }, plan, limit, escape, undefined, !s.tutorial.active);
  if (result.outcome === 'no-escape' || supplies?.canDepart === false) return { plan, result, sheet: s.sheet };
  const elapsed = result.elapsed ?? Math.min(limit, flown.tof);
  return {
    plan, result, sheet: s.sheet,
    ...(!plan.flyby && elapsed > 0 && { navigation: { coast: launchCoastStart(sys, plan, escape), observations: [] } }),
    cruise: { elapsed, ...(escape && { departedAt: escape.at }), departureMargin: (campEnd - flown.departTime) / campEnd, budget, ...(Number.isFinite(limit) && { limit }), ...(supplies && {
      airLeft: Math.max(0, supplies.air - elapsed / DAY),
      foodLeft: supplies.food === undefined ? undefined : Math.max(0, supplies.food - elapsed / DAY),
    }) },
  };
}

/** Settle the route once, from the actual departure, delivered burn and available stores. */
export function settleCruise(outcome: Outcome, sys: StarSystem, report: NonNullable<NonNullable<Outcome['navigation']>['burn']>): Outcome {
  const { cruise, navigation, plan } = outcome;
  if (!cruise || !navigation || cruise.budget === undefined || navigation.finished) return outcome;
  // A deliberate coast is a zero command, not a failed attempt at the proposal.
  if(report.pilot==='none') report={...report,requested:{vector:[0,0,0],spent:0},delivered:{vector:[0,0,0],spent:0}};
  const departure = { ...navigation.coast, spent: outcome.result.departCost };
  const angle = heading(planetPos(sys.home, departure.at));
  const burn: CruiseBurn = { ...report.delivered, vector: rotatePlanar(report.delivered.vector, angle) };
  const result = simulateLaunch({ ...sys, fuelDv: cruise.budget, lifeSupport: Infinity }, plan, cruise.limit ?? Infinity, departure, burn);
  const elapsed = result.elapsed ?? cruise.elapsed;
  const reserve = (cruise.elapsed - elapsed) / DAY;
  return { ...outcome, result, navigation: { ...navigation, correction: undefined, finished: true, burn: report },
    cruise: { ...cruise, elapsed,
      airLeft: cruise.airLeft === undefined ? undefined : Math.max(0, cruise.airLeft + reserve),
      foodLeft: cruise.foodLeft === undefined ? undefined : Math.max(0, cruise.foodLeft + reserve),
    } };
}
