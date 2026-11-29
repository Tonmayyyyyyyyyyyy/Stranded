import { HOP_DRY_KG, MAIN_DRY_KG, ROCKET_EXHAUST, propellantDv, propellantMass } from './resourceFlows';

/** Separate source inventories feed one sortie. Unburned stock stays with its source. */
export interface HopFuelLoad {
  dryMass: number;
  dedicatedKg: number;
  launchKg: number;
}

export function allocateHopFuel(hopDv: number, launchDv: number, authorized: boolean, dryMass: number, desiredDv: number) {
  const desired = propellantMass(desiredDv, dryMass);
  const dedicatedKg = Math.min(desired, propellantMass(hopDv, HOP_DRY_KG));
  const launchKg = authorized ? Math.min(desired - dedicatedKg, propellantMass(launchDv, MAIN_DRY_KG)) : 0;
  const load: HopFuelLoad = { dryMass, dedicatedKg, launchKg };
  return { load, budget: propellantDv(dedicatedKg + launchKg, dryMass) };
}

export function hopFuelUse(load: HopFuelLoad, flownDv: number) {
  const loaded = load.dedicatedKg + load.launchKg;
  const wetMass = load.dryMass + loaded;
  const kg = Math.max(0, Math.min(loaded, -wetMass * Math.expm1(-Math.max(0, flownDv) / ROCKET_EXHAUST)));
  const dedicatedKg = Math.min(kg, load.dedicatedKg);
  return { kg, dedicatedKg, launchKg: kg - dedicatedKg };
}

export function reserveDebit(stockDv: number, dryMass: number, spentKg: number) {
  return Math.max(0, stockDv - propellantDv(propellantMass(stockDv, dryMass) - spentKg, dryMass));
}

/** Calibration for the existing acceleration-based near-pad flight controls. */
export const hopThrustScale = (dryMass: number) => HOP_DRY_KG / dryMass;
