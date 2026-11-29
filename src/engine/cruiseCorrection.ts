import type { CoastStart, CruiseBurn } from './launch';
import type { NavigationModel } from './cruiseNavigation';
import { heading } from './cruiseNavigation';
import { lambert, propagate } from './orbits';
import { add, norm, scale, sub, type Vec3 } from './vec';

export const CRUISE_THRUST = 5; // m/s², during the finite cockpit burn
export const CRUISE_BURN_RATE = 12; // simulated seconds per real second

export interface CorrectionCraft extends CruiseBurn {
  heading: number;
  seconds: number;
}

export const correctionStart = (angle: number): CorrectionCraft => ({ heading: angle, seconds: 0, spent: 0, vector: [0, 0, 0] });

export function stepCorrection(craft: CorrectionCraft, dt: number, angle: number, throttle: number, budget: number): CorrectionCraft {
  const delivered = Math.min(Math.max(0, budget - craft.spent), CRUISE_THRUST * dt * Math.max(0, Math.min(1, throttle)));
  const vector: Vec3 = [Math.cos(angle) * delivered, Math.sin(angle) * delivered, 0];
  return { heading: angle, seconds: craft.seconds + dt, spent: craft.spent + delivered, vector: add(craft.vector, vector) };
}

export function estimatedSeparation(model: NavigationModel, fix: CoastStart, correction: Vec3) {
  const [arrival] = propagate(fix.position, add(fix.velocity, correction), model.arrivalAt - fix.at, model.mu);
  return norm(sub(arrival, model.positionAt('target', model.arrivalAt)));
}

export function correctionCue(model: NavigationModel, fix: CoastStart) {
  const span = model.arrivalAt - fix.at;
  if (!(span > 0)) return null;
  const solution = lambert(fix.position, model.positionAt('target', model.arrivalAt), span, model.mu);
  if (!solution) return null;
  const vector = sub(solution[0], fix.velocity);
  if (!vector.every(Number.isFinite)) return null;
  return { vector, dv: norm(vector), heading: heading(vector) };
}

export function commandedBurn(angle: number, dv: number): CruiseBurn {
  return { vector: scale([Math.cos(angle), Math.sin(angle), 0], dv), spent: dv };
}
