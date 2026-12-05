import { ascentParameters, autopilotDv } from '../engine/ascent';
import { G } from '../engine/constants';
import type { StarSystem } from '../engine/types';

/** Guided surface departure uses the standard flight allowance, adjusted by
 * the reference climb's wind cost. Manual orbital flight charges its actual
 * ascent and burns instead; this adjustment must not also be charged there. */
const reference = new WeakMap<StarSystem, { params: ReturnType<typeof ascentParameters>; dv: number }>();
export function guidedWindCost(sys: StarSystem, wind?: number) {
  if (wind === undefined || wind === 0) return 0;
  let base = reference.get(sys);
  if (!base) {
    const params = ascentParameters({ mu: G * sys.home.mass, R: sys.home.radius }, !!sys.features.real);
    base = { params, dv: autopilotDv(params) }; reference.set(sys, base);
  }
  return autopilotDv({ ...base.params, wind }) - base.dv;
}
export function guidedLaunchBudget(sys: StarSystem, penaltyDv: number, wind?: number) {
  return sys.fuelDv - penaltyDv - guidedWindCost(sys, wind);
}
