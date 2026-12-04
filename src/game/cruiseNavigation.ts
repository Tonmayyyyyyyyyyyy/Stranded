import { ARCSEC, DAY, G } from '../engine/constants';
import { variantOf } from '../engine/chapters';
import { deriveAll } from '../engine/chain';
import { diskAngle, heading, rotatePlanar, type CruiseBody, type NavigationFix, type NavigationModel, type OpticalSighting } from '../engine/cruiseNavigation';
import { planetPos } from '../engine/ephemeris';
import type { CorrectionCraft } from '../engine/cruiseCorrection';
import type { CoastStart, CruiseBurn } from '../engine/launch';
import { propagate } from '../engine/orbits';
import { modelFromPrimaries, posAt, targetState, velAt } from '../engine/planner';
import { mulberry32 } from '../engine/rng';
import { planetPhase, type PlanetPhase } from '../engine/planetPhase';
import type { StarSystem } from '../engine/types';
import { add, norm, scale, sub, unit, type Vec3 } from '../engine/vec';
import type { Outcome } from './store';

export interface CruiseNavigation {
  coast: CoastStart;
  observations: OpticalSighting[];
  fix?: NavigationFix;
  finished?: boolean;
  echoObservations?: boolean;
  correction?: {
    craft: CorrectionCraft;
    heading: number;
    dv: number;
  };
  burn?: { requested: CruiseBurn; delivered: CruiseBurn; predictedSeparation: number; pilot: 'manual' | 'echo' | 'none' };
}

export interface OpticalPlate {
  center: number;
  field: number;
  bodyOffset: number;
  diameter: number;
  resolved: boolean;
  bearingSigma: number;
  diskSigma: number;
  /** Instrument point-spread FWHM; distinct from bearing/diameter uncertainty. */
  resolutionFwhm: number;
  phase: PlanetPhase;
}

export const bodyName = (body: CruiseBody) => body === 'home' ? 'Departure planet' : 'Destination planet';

export function watchTimes(departedAt: number, arrivalAt: number, elapsed: number) {
  const end = Math.min((arrivalAt - departedAt) / 2, elapsed);
  if (!Number.isFinite(end) || end < DAY) return [];
  return [0.18, 0.50, 0.91].map((part) => departedAt + end * part);
}

/** The fixed star frame uses the direction away from the Sun at escape as zero. */
export function cruiseSource(sys: StarSystem, coast: CoastStart) {
  const reference = heading(planetPos(sys.home, coast.at));
  return {
    coast: {
      at: coast.at, position: rotatePlanar(coast.position, -reference), velocity: rotatePlanar(coast.velocity, -reference),
    },
    mu: G * sys.star.mass,
    positionAt: (body: CruiseBody, at: number) => rotatePlanar(planetPos(sys[body], at), -reference),
    radii: { home: sys.home.radius, target: sys.target.radius },
  };
}

export function cruiseModel(outcome: Outcome, sys: StarSystem): NavigationModel | null {
  const variant = variantOf(sys.features);
  const m = modelFromPrimaries(outcome.sheet, variant);
  if (!m) return null;
  const d = deriveAll(outcome.sheet, variant);
  const { plan } = outcome;
  const at = outcome.navigation?.coast.at ?? plan.departTime;
  const home = posAt(m.a1, m.P1, m, at);
  const orbitalVelocity = velAt(m.a1, m.P1, m, at);
  const reference = heading(home);
  const excess = add(scale(unit(home), plan.vInfRadial), scale(unit(orbitalVelocity), plan.vInfPrograde));
  const velocity = add(orbitalVelocity, excess);
  const mu = G * m.Mstar;
  const a1Sigma = d.a1?.sigma ?? 0;
  const periodSigma = outcome.sheet.P1?.sigma ?? 0;
  const positionSigma = Math.max(Math.hypot(a1Sigma, 0.005 * m.a1), 1);
  const velocitySigma = Math.max(norm(velocity) * Math.hypot(a1Sigma / m.a1, periodSigma / m.P1, 0.005), 1);
  const radius = { home: { value: m.R1, sigma: outcome.sheet.R1?.sigma ?? 0 }, target: { value: m.R2, sigma: d.R2?.sigma ?? 0 } };
  if (![positionSigma, velocitySigma, mu, ...home, ...velocity, radius.home.sigma, radius.target.sigma].every(Number.isFinite) || mu <= 0) return null;
  return {
    departure: { at, position: rotatePlanar(home, -reference), velocity: rotatePlanar(velocity, -reference) },
    mu, arrivalAt: plan.departTime + plan.tof, radius, positionSigma, velocitySigma,
    positionAt: (body, epoch) => rotatePlanar(body === 'home' ? posAt(m.a1, m.P1, m, epoch) : targetState(m, epoch)[0], -reference),
  };
}

export function opticalPlate(
  source: { coast: CoastStart; mu: number; positionAt: (body: CruiseBody, at: number) => Vec3; radii: Record<CruiseBody, number> },
  at: number, body: CruiseBody, seed: number,
): OpticalPlate {
  const [ship] = propagate(source.coast.position, source.coast.velocity, at - source.coast.at, source.mu);
  const look = sub(source.positionAt(body, at), ship);
  const rnd = mulberry32(seed ^ Math.floor(at / 60) ^ (body === 'home' ? 1289 : 7937));
  const signed = () => (rnd() - 0.5) * 2;
  const bearingSigma = 3 * ARCSEC;
  const diskSigma = 1 * ARCSEC;
  const diameter = Math.max(0, diskAngle(source.radii[body], norm(look)) + signed() * diskSigma);
  const resolved = diameter >= 4 * ARCSEC;
  const field = Math.max(28 * ARCSEC, Math.min(diameter * 3.2, 0.7));
  const center = heading(look) + signed() * field * 0.18;
  const phase = planetPhase(look,scale(ship,-1));
  return { center, field, bodyOffset: heading(look) + signed() * bearingSigma - center, diameter, resolved, bearingSigma, diskSigma,
    resolutionFwhm:1.6*ARCSEC, phase };
}

/** These are telescope readings produced by the same instrument as the manual watches. */
export function echoSightings(sys: StarSystem, coast: CoastStart, arrivalAt: number, elapsed: number): OpticalSighting[] {
  const source = cruiseSource(sys, coast);
  return watchTimes(coast.at, arrivalAt, elapsed).map((at, i) => {
    const body = i === 1 ? 'home' : 'target';
    const plate = opticalPlate(source, at, body, sys.seed);
    return { at, body, bearing: plate.center + plate.bodyOffset, bearingSigma: plate.bearingSigma,
      ...(plate.resolved && { disk: { angle: plate.diameter, sigma: plate.diskSigma } }) };
  });
}
