import { AU, DAY, L_SUN } from './constants';
import { starAltitude, topocentric } from './sky';
import { norm } from './vec';
import type { Site, StarSystem } from './types';

export const H2_SHARE = 2.016 / 18.015;
export const O2_SHARE = 1 - H2_SHARE;
export const SPLIT_KWH_PER_KG = 6.4;
export const HYDROGEN_LHV_KWH_PER_KG = 120e6 / 3.6e6;
export const HYDROGEN_HHV_KWH_PER_KG = 141.8e6 / 3.6e6;
// The rover collects liquid water, so the heat budget includes condensation.
export const CELL_REACTANT_KWH_PER_KG = H2_SHARE * HYDROGEN_HHV_KWH_PER_KG;
export const CELL_KWH_PER_KG_WATER = 2.05;
export const CELL_NET_LHV_EFFICIENCY = CELL_KWH_PER_KG_WATER / (H2_SHARE * HYDROGEN_LHV_KWH_PER_KG);
export const CO2_KWH_PER_KG_O2 = 12;
export const CO2_PER_O2 = 88.02 / 32;
export const O2_PERSON_DAY = .84;
export const CRYO_CREW = 4;
export const CRYO_FRACTION = .18;
export const O2_CREW_DAY = O2_PERSON_DAY * (1 + CRYO_CREW * CRYO_FRACTION);
export const ROVER_KWH_PER_EQUIVALENT_M = .08 / 1000;
export const ROVER_BIN_KG = 500;
export const CAMP_CHARGER_KW = 5;
export const ROCKET_EXHAUST = 4500;
export const HOP_DRY_KG = 1800;
export const MAIN_DRY_KG = 4500;

export const propellantMass = (dv: number, dryMass: number) => dryMass * Math.expm1(Math.max(0, dv) / ROCKET_EXHAUST);
export const propellantDv = (kg: number, dryMass: number) => ROCKET_EXHAUST * Math.log1p(Math.max(0, kg) / dryMass);
export const matchedPropellant = (hydrogen: number, oxygen: number) => Math.min(hydrogen / H2_SHARE, oxygen / O2_SHARE);

/** Reference sized at one AU, with the panel pivoting in elevation toward the star. */
export function panelIrradiance(sys: StarSystem, at: number, site: Site, elevation: number | null, storm: boolean, dust: number) {
  const altitude = starAltitude(sys, at, site);
  if (altitude <= 0) return 0;
  const distance = norm(topocentric(sys, 'star', at, site));
  const irradiance = sys.star.luminosity / L_SUN * (AU / distance) ** 2;
  const incidence = elevation === null ? 1 : Math.max(0, Math.cos(altitude - elevation));
  const nearHorizon = Math.min(1, Math.sin(altitude) / .36);
  return irradiance * incidence * nearHorizon * (storm ? .20 : 1) * (1 - dust * .82);
}

export function resourceSol(sys: StarSystem) {
  const difference = Math.abs(1 / sys.home.siderealDay - 1 / sys.home.period);
  return sys.features.locked || difference < 1e-9 ? DAY : 1 / difference;
}

export function electrolysis(water: number, kwh: number, hydrogenRoom: number, oxygenRoom: number) {
  const used = Math.max(0, Math.min(water, kwh / SPLIT_KWH_PER_KG, hydrogenRoom / H2_SHARE, oxygenRoom / O2_SHARE));
  return { water: used, hydrogen: used * H2_SHARE, oxygen: used * O2_SHARE, energy: used * SPLIT_KWH_PER_KG };
}

export function fuelCell(hydrogen: number, oxygen: number, demand: number, waterRoom: number) {
  const water = Math.max(0, Math.min(matchedPropellant(hydrogen, oxygen), demand / CELL_KWH_PER_KG_WATER, waterRoom));
  return { water, hydrogen: water * H2_SHARE, oxygen: water * O2_SHARE, energy: water * CELL_KWH_PER_KG_WATER,
    heat: water * (CELL_REACTANT_KWH_PER_KG - CELL_KWH_PER_KG_WATER) };
}

export function marsOxygen(kwh: number, room: number) {
  const oxygen = Math.max(0, Math.min(kwh / CO2_KWH_PER_KG_O2, room));
  return { oxygen, co2: oxygen * CO2_PER_O2, exhaust: oxygen * (CO2_PER_O2 - 1), energy: oxygen * CO2_KWH_PER_KG_O2 };
}

/** CO₂ + 4 H₂ → CH₄ + 2 H₂O. Electricity covers the demonstration's pumps and heater. */
export function methaneDemonstration(co2: number, hydrogen: number, kwh: number) {
  const reacted = Math.max(0, Math.min(co2, hydrogen * 44.01 / 8.064, kwh * 44.01 / (16.043 * 2.4)));
  const methane = reacted * 16.043 / 44.01;
  const usedHydrogen = reacted * 8.064 / 44.01;
  return { co2: reacted, hydrogen: usedHydrogen, methane, water: reacted + usedHydrogen - methane, energy: methane * 2.4 };
}
