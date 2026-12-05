// Flight simulation. The player's plan is built from *their* numbers; this
// module flies it through the *true* system and reports what happens.
//
// Model: closed-loop ascent guidance delivers the planned escape excess
// velocity (so departure costs the true surface->escape delta-v), the ship
// coasts, performs one optical-navigation correction at mid-course aimed at
// the real planet 2, then brakes into a parking orbit.

import { DAY, G } from './constants';
import { planetPos, planetVel } from './ephemeris';
import { captureCost, departCost, lambert, propagate } from './orbits';
import type { StarSystem } from './types';
import { add, norm, scale, sub, unit, type Vec3 } from './vec';
import { flyFlyby, planFlyby, type FlybyPlan } from './flyby';

export interface LaunchPlan {
  departTime: number; // s since landing
  tof: number; // planned flight time (s)
  /** Escape excess velocity relative to planet 1, split into radial / prograde parts (m/s). */
  vInfRadial: number;
  vInfPrograde: number;
  /** Chapter 7: a gravity assist at the giant, reached `tof1` after departure. */
  flyby?: FlybyPlan & { tof1: number; muModel: number; rpMin: number };
}

export type LaunchOutcome = 'success' | 'flyby' | 'lost' | 'no-escape' | 'expired';

export interface LaunchResult {
  outcome: LaunchOutcome;
  departCost: number;
  correctionCost: number;
  captureCost: number;
  totalCost: number;
  fuelLeft: number; // m/s, negative when the plan could not be flown
  missUncorrected: number; // closest approach if no correction was made (m)
  arrivalVInf: number;
  encounter?: ArrivalEncounter;
  correctedMiss?: number;
  elapsed?: number;
  /** Heliocentric path samples for animation (actual flown path). */
  path: Vec3[];
}

/** Planet-relative patched-conic handoff at the sphere of influence. */
export interface ArrivalEncounter {
  at: number;
  position: Vec3;
  velocity: Vec3;
  influence: number;
  parkingRadius: number;
  aimCost: number;
}

export interface CruiseBurn {
  vector: Vec3;
  spent: number;
}

export interface CoastStart {
  at: number;
  position: Vec3;
  velocity: Vec3;
}

export interface FlownEscape extends CoastStart {
  spent: number; // ascent and departure Δv already delivered
}

function nearestPass(sys: StarSystem, r0: Vec3, v0: Vec3, t0: number, span: number) {
  const mu = G * sys.star.mass;
  const dist = (dt: number) => norm(sub(propagate(r0, v0, dt, mu)[0], planetPos(sys.target, t0 + dt)));
  const n = 300;
  let bestI = 0;
  let best = Infinity;
  for (let i = 0; i <= n; i++) {
    const d = dist((span * i) / n);
    if (d < best) [best, bestI] = [d, i];
  }
  // Refine around the coarse minimum with a golden-section search.
  let a = (span * Math.max(0, bestI - 1)) / n;
  let b = (span * Math.min(n, bestI + 1)) / n;
  const k = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < 60; i++) {
    const c = b - k * (b - a);
    const d = a + k * (b - a);
    if (dist(c) < dist(d)) b = d;
    else a = c;
  }
  const refined = 0.5 * (a + b);
  const distance = dist(refined);
  return distance < best ? { seconds: refined, distance } : { seconds: (span * bestI) / n, distance: best };
}

export function closestApproach(sys: StarSystem, r0: Vec3, v0: Vec3, t0: number, span: number) {
  return nearestPass(sys, r0, v0, t0, span).distance;
}

function guidedEscape(sys: StarSystem, plan: LaunchPlan): FlownEscape {
  const at = plan.departTime;
  const position = planetPos(sys.home, at);
  const orbitalVelocity = planetVel(sys.home, at);
  const vInf = add(scale(unit(position), plan.vInfRadial), scale(unit(orbitalVelocity), plan.vInfPrograde));
  return { at, position, velocity: add(orbitalVelocity, vInf), spent: departCost(norm(vInf), G * sys.home.mass, sys.home.radius) };
}

export function launchCoastStart(sys: StarSystem, plan: LaunchPlan, escape?: FlownEscape): CoastStart {
  const { at, position, velocity } = escape ?? guidedEscape(sys, plan);
  return { at, position, velocity };
}

export function simulateLaunch(sys: StarSystem, requested: LaunchPlan, coastLimit = Infinity, escape?: FlownEscape, flownBurn?: CruiseBurn, resolveEncounter = false): LaunchResult {
  const plan = escape ? { ...requested, departTime: escape.at, tof: requested.departTime + requested.tof - escape.at } : requested;
  const mu = G * sys.star.mass;
  const budget = sys.fuelDv;
  const { at: t0, position: r1, velocity: v0, spent: dep } = escape ?? guidedEscape(sys, plan);

  const base = { departCost: dep, correctionCost: 0, captureCost: 0, arrivalVInf: 0 };
  if (escape && !(plan.tof > 0)) {
    return { ...base, outcome: 'lost', totalCost: dep, fuelLeft: budget - dep, missUncorrected: 0, path: [] };
  }
  const missUncorrected = closestApproach(sys, r1, v0, t0, plan.tof * 1.5);
  const coast = sampleCoast(r1, v0, plan.tof, mu);

  if (t0 > sys.lifeSupport) {
    return { ...base, outcome: 'expired', totalCost: 0, fuelLeft: budget, missUncorrected, path: [] };
  }
  if (dep > budget) {
    return { ...base, outcome: 'no-escape', totalCost: dep, fuelLeft: budget - dep, missUncorrected, path: [] };
  }

  if (plan.flyby && sys.giant) return simulateSlingshot(sys, plan, { r1, v0, dep, missUncorrected, coast }, coastLimit, resolveEncounter);

  const half = plan.tof / 2;
  if (coastLimit <= half) return exhausted(dep, budget, missUncorrected, sampleCoast(r1, v0, coastLimit, mu));
  const [rm, vm] = propagate(r1, v0, half, mu);
  if (flownBurn) {
    const window = plan.tof + Math.min(3 * DAY, plan.tof * .04);
    return coastAfterBurn(sys, { at: t0 + half, position: rm, velocity: vm },
      Math.min(coastLimit, window) - half, sampleCoast(r1, v0, half, mu, 48), half,
      dep, missUncorrected, flownBurn, coastLimit <= window);
  }
  const tArr = t0 + plan.tof;
  const r2 = planetPos(sys.target, tArr);
  const sol = lambert(rm, r2, half, mu);
  if (!sol) {
    return { ...base, outcome: 'lost', totalCost: Infinity, fuelLeft: -Infinity, missUncorrected, path: coast };
  }
  const correction = norm(sub(sol[0], vm));
  const arrivalVInf = norm(sub(sol[1], planetVel(sys.target, tArr)));
  if (coastLimit <= plan.tof && dep + correction <= budget) {
    const path = [...sampleCoast(r1, v0, half, mu), ...sampleCoast(rm, sol[0], coastLimit - half, mu)];
    return exhausted(dep + correction, budget, missUncorrected, path, correction);
  }
  const cap = captureCost(arrivalVInf, G * sys.target.mass, sys.parkingRadius);
  const total = dep + correction + cap;
  const path = [...sampleCoast(r1, v0, half, mu), ...sampleCoast(rm, sol[0], half, mu)];
  const result = {
    departCost: dep,
    correctionCost: correction,
    captureCost: cap,
    totalCost: total,
    fuelLeft: budget - total,
    missUncorrected,
    arrivalVInf,
  };
  if (dep + correction > budget) return { ...result, outcome: 'lost', path: coast };
  if (total > budget) return { ...result, outcome: 'flyby', path };
  return { ...result, outcome: 'success', path };
}

function coastAfterBurn(
  sys: StarSystem, mid: CoastStart, remaining: number, first: Vec3[], before: number,
  departed: number, missUncorrected: number, burn: CruiseBurn, supplyLimited: boolean, earlierCorrections = 0,
): LaunchResult {
  const mu = G * sys.star.mass;
  const budget = sys.fuelDv;
  const available = Math.max(0, budget - departed - earlierCorrections);
  const requested = Math.max(norm(burn.vector), burn.spent);
  const used = Math.min(requested, available);
  const velocity = add(mid.velocity, scale(burn.vector, requested ? used / requested : 0));
  const distanceAt = (seconds: number) => {
    const [r] = propagate(mid.position, velocity, seconds, mu);
    return norm(sub(r, planetPos(sys.target, mid.at + seconds)));
  };
  const pass = nearestPass(sys, mid.position, velocity, mid.at, remaining);
  const influence = sys.target.a * (sys.target.mass / sys.star.mass) ** 0.4;
  const correction = earlierCorrections + used;
  const totalSpent = departed + correction;
  const pathTo = (seconds: number) => [...first, ...sampleCoast(mid.position, velocity, seconds, mu, 48)];
  if (!Number.isFinite(pass.distance) || pass.distance >= influence) {
    const path = pathTo(remaining);
    if (supplyLimited) return { ...exhausted(totalSpent, budget, missUncorrected, path, correction), correctedMiss: pass.distance, elapsed: before + remaining };
    return { outcome: 'lost', departCost: departed, correctionCost: correction, captureCost: 0, totalCost: totalSpent,
      fuelLeft: budget - totalSpent, missUncorrected, correctedMiss: pass.distance, arrivalVInf: 0, elapsed: before + remaining, path };
  }

  // Find the inbound boundary, then price an approximate targeting trim.
  // It is charged in addition to the usual parking-orbit braking burn.
  let lo = 0, hi = pass.seconds;
  for (let i = 0; i < 48; i++) {
    const t = (lo + hi) / 2;
    if (distanceAt(t) > influence) lo = t;
    else hi = t;
  }
  const at = mid.at + hi;
  const [r, v] = propagate(mid.position, velocity, hi, mu);
  const position = sub(r, planetPos(sys.target, at));
  const relativeVelocity = sub(v, planetVel(sys.target, at));
  const arrivalVInf = norm(relativeVelocity);
  const aimCost = Math.max(0, pass.distance - sys.parkingRadius) / Math.max(1, pass.seconds - hi);
  const cap = aimCost + captureCost(arrivalVInf, G * sys.target.mass, sys.parkingRadius);
  const total = totalSpent + cap;
  return {
    outcome: total > budget ? 'flyby' : 'success', departCost: departed, correctionCost: correction, captureCost: cap,
    totalCost: total, fuelLeft: budget - total, missUncorrected, correctedMiss: pass.distance, arrivalVInf,
    encounter: { at, position, velocity: relativeVelocity, influence, parkingRadius: sys.parkingRadius, aimCost },
    elapsed: before + hi, path: pathTo(hi),
  };
}

function exhausted(burned: number, budget: number, missUncorrected: number, path: Vec3[], correctionCost = 0): LaunchResult {
  return {
    outcome: 'expired', departCost: burned - correctionCost, correctionCost, captureCost: 0, totalCost: burned,
    fuelLeft: budget - burned, missUncorrected, arrivalVInf: 0, path,
  };
}

/**
 * Chapter 7: depart, correct course at mid-leg to meet the REAL giant, fly past
 * it with its REAL mass (a wrong mass bends the path the wrong amount), correct
 * again at mid-leg to meet the target, and brake.
 */
function simulateSlingshot(
  sys: StarSystem,
  plan: LaunchPlan,
  d: { r1: Vec3; v0: Vec3; dep: number; missUncorrected: number; coast: Vec3[] },
  coastLimit: number,
  resolveEncounter: boolean,
): LaunchResult {
  const mu = G * sys.star.mass;
  const budget = sys.fuelDv;
  const fb = plan.flyby!;
  const giant = sys.giant!;
  const t0 = plan.departTime;
  const t1 = t0 + fb.tof1;
  const tof2 = plan.tof - fb.tof1;
  const t2 = t1 + tof2;
  const lost = (correction: number, path: Vec3[]): LaunchResult => ({
    outcome: 'lost',
    departCost: d.dep,
    correctionCost: correction,
    captureCost: 0,
    totalCost: Infinity,
    fuelLeft: -Infinity,
    missUncorrected: d.missUncorrected,
    arrivalVInf: 0,
    path,
  });
  if (coastLimit <= fb.tof1 / 2) return exhausted(d.dep, budget, d.missUncorrected, sampleCoast(d.r1, d.v0, coastLimit, mu, 30));
  // Leg 1, with a mid-course correction aimed at the real giant.
  const [rm1, vm1] = propagate(d.r1, d.v0, fb.tof1 / 2, mu);
  const rG = planetPos(giant, t1);
  const vG = planetVel(giant, t1);
  const sol1 = lambert(rm1, rG, fb.tof1 / 2, mu);
  if (!sol1) return lost(0, d.coast);
  const corr1 = norm(sub(sol1[0], vm1));
  if (coastLimit <= fb.tof1 && d.dep + corr1 <= budget) {
    const path = [...sampleCoast(d.r1, d.v0, fb.tof1 / 2, mu, 30), ...sampleCoast(rm1, sol1[0], coastLimit - fb.tof1 / 2, mu, 30)];
    return exhausted(d.dep + corr1, budget, d.missUncorrected, path, corr1);
  }
  // On approach ECHO sights the real target and re-aims the flyby for it — but it can
  // only use the giant's mass from YOUR measurements. The real mass decides the bend.
  const vInfIn = sub(sol1[1], vG);
  const want = lambert(rG, planetPos(sys.target, t2), tof2, mu);
  const aim = want ? planFlyby(vInfIn, sub(want[0], vG), fb.muModel, fb.rpMin) : { ...fb, cost: Math.abs(fb.dv) + fb.extraDv };
  const vInfOut = flyFlyby(vInfIn, G * giant.mass, aim);
  const fbCost = aim.cost;
  if(!vInfOut) {
    const total=d.dep+corr1+fbCost;
    return {outcome:'lost',departCost:d.dep+fbCost,correctionCost:corr1,captureCost:0,totalCost:total,
      fuelLeft:budget-total,missUncorrected:d.missUncorrected,arrivalVInf:0,elapsed:fb.tof1,
      path:[...sampleCoast(d.r1,d.v0,fb.tof1/2,mu,30),...sampleCoast(rm1,sol1[0],fb.tof1/2,mu,30)]};
  }
  const vOut = add(vG, vInfOut);
  // Leg 2, with a second correction aimed at the real target.
  const [rm2, vm2] = propagate(rG, vOut, tof2 / 2, mu);
  const r2 = planetPos(sys.target, t2);
  const sol2 = lambert(rm2, r2, tof2 / 2, mu);
  const path1 = [...sampleCoast(d.r1, d.v0, fb.tof1 / 2, mu, 30), ...sampleCoast(rm1, sol1[0], fb.tof1 / 2, mu, 30)];
  const spentAtFlyby = d.dep + corr1 + fbCost;
  if (coastLimit <= fb.tof1 + tof2 / 2 && spentAtFlyby <= budget) {
    return exhausted(spentAtFlyby, budget, d.missUncorrected, [...path1, ...sampleCoast(rG, vOut, coastLimit - fb.tof1, mu, 30)], corr1);
  }
  if (!sol2) return lost(corr1, path1);
  const corr2 = norm(sub(sol2[0], vm2));
  if (resolveEncounter && spentAtFlyby <= budget) {
    const before = fb.tof1 + tof2 / 2;
    return coastAfterBurn(sys, { at: t0 + before, position: rm2, velocity: vm2 }, Math.min(coastLimit, plan.tof) - before,
      [...path1, ...sampleCoast(rG, vOut, tof2 / 2, mu, 30)], before, d.dep + fbCost,
      closestApproach(sys, rG, vOut, t1, tof2 * 1.5), { vector: sub(sol2[0], vm2), spent: corr2 }, coastLimit <= plan.tof, corr1);
  }
  const arrivalVInf = norm(sub(sol2[1], planetVel(sys.target, t2)));
  const cap = captureCost(arrivalVInf, G * sys.target.mass, sys.parkingRadius);
  const correction = corr1 + corr2;
  if (coastLimit <= plan.tof && spentAtFlyby + corr2 <= budget) {
    const path = [...path1, ...sampleCoast(rG, vOut, tof2 / 2, mu, 30), ...sampleCoast(rm2, sol2[0], coastLimit - fb.tof1 - tof2 / 2, mu, 30)];
    return exhausted(spentAtFlyby + corr2, budget, d.missUncorrected, path, correction);
  }
  const total = d.dep + fbCost + correction + cap;
  const path = [...path1, ...sampleCoast(rG, vOut, tof2 / 2, mu, 30), ...sampleCoast(rm2, sol2[0], tof2 / 2, mu, 30)];
  const result = {
    departCost: d.dep + fbCost,
    correctionCost: correction,
    captureCost: cap,
    totalCost: total,
    fuelLeft: budget - total,
    missUncorrected: closestApproach(sys, rG, vOut, t1, tof2 * 1.5),
    arrivalVInf,
  };
  if (d.dep + fbCost + correction > budget) return { ...result, outcome: 'lost', path: path1 };
  if (total > budget) return { ...result, outcome: 'flyby', path };
  return { ...result, outcome: 'success', path };
}

function sampleCoast(r0: Vec3, v0: Vec3, span: number, mu: number, n = 60): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i <= n; i++) out.push(propagate(r0, v0, (span * i) / n, mu)[0]);
  return out;
}
