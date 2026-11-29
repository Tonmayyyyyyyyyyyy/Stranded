import type { AtmosphereProfile } from './atmosphere';

export interface EntryPlanet extends AtmosphereProfile { radius: number; mu: number }
export interface EntryState {
  altitude: number;
  downrange: number;
  radial: number;
  tangential: number;
  heat: number; // J/m² accumulated convective load
  peakPressure: number;
  peakFlux: number;
  seconds: number;
}
export interface EntryRoute {
  kind: 'capture' | 'direct' | 'aerobrake';
  start: EntryState;
  cost: number;
  setupSeconds: number;
  trackSense?: number;
  forecast: EntryPass;
  aero?: { apoBefore: number; apoAfter: number; peakFlux: number };
}
export type EntryCondition = 'descent' | 'skip' | 'overload' | 'active';
export interface EntryPass { condition: EntryCondition; state: EntryState }

export const ENTRY_HEAT_LIMIT = 320e6;
export const ENTRY_PRESSURE_LIMIT = 110e3;
export const entryEdge = (p: EntryPlanet) => Math.max(70_000, 12 * p.scaleH);
export const entryEnergy = (p: EntryPlanet, s: EntryState) =>
  (s.radial ** 2 + s.tangential ** 2) / 2 - p.mu / (p.radius + s.altitude);

export function entryLoads(p: EntryPlanet, s: EntryState) {
  const density = p.rho0 * Math.exp(-Math.max(0, s.altitude) / p.scaleH);
  const speed = Math.hypot(s.radial, s.tangential);
  return { speed, pressure: .5 * density * speed ** 2,
    // Sutton–Graves approximation, normalized to a 1.2 m nose radius.
    flux: 1.83e-4 * Math.sqrt(density / 1.2) * speed ** 3 };
}

export function stepEntry(p: EntryPlanet, s: EntryState, lift: number, dt: number): EntryState {
  const r = p.radius + s.altitude;
  const { speed, pressure, flux } = entryLoads(p, s);
  const drag = .005 * pressure; // drag area per mass for this heat shield
  const lateral = drag * .27 * Math.max(-1, Math.min(1, lift));
  const denom = Math.max(speed, 1);
  const radial = s.radial + dt * ((s.tangential ** 2) / r - p.mu / r ** 2 + (-drag * s.radial + lateral * s.tangential) / denom);
  const tangential = s.tangential + dt * (-s.radial * s.tangential / r + (-drag * s.tangential - lateral * s.radial) / denom);
  return { altitude: s.altitude + radial * dt, downrange: s.downrange + tangential * dt, radial, tangential,
    heat: s.heat + flux * dt, peakPressure: Math.max(s.peakPressure, pressure), peakFlux: Math.max(s.peakFlux, flux), seconds: s.seconds + dt };
}

export function entryCondition(p: EntryPlanet, s: EntryState): EntryCondition {
  if (s.heat > ENTRY_HEAT_LIMIT || s.peakPressure > ENTRY_PRESSURE_LIMIT || s.altitude < 1000 || s.seconds > 3600) return 'overload';
  if (s.radial > 0 && s.altitude >= entryEdge(p) && s.seconds > 2) return 'skip';
  if (s.altitude <= 12_000 && Math.hypot(s.radial, s.tangential) < 520) return 'descent';
  return 'active';
}

/** Signed lift-to-drag fraction. The pilot can replace it at any time. */
export function entryGuidance(_p: EntryPlanet, s: EntryState): number {
  if (s.altitude > 34_000 && s.radial < -850) return .9;
  if (s.altitude > 34_000 && s.radial > -120) return -.72;
  return .16;
}

export function previewEntry(p: EntryPlanet, start: EntryState, guidance: (p: EntryPlanet, s: EntryState) => number = entryGuidance): EntryPass {
  let state = start;
  let condition = entryCondition(p, state);
  while (condition === 'active') {
    state = stepEntry(p, state, guidance(p, state), .25);
    condition = entryCondition(p, state);
  }
  return { condition, state };
}

function interfaceState(p: EntryPlanet, energy: number, periapsis: number): EntryState | null {
  const r = p.radius + entryEdge(p);
  const speed2 = 2 * (energy + p.mu / r);
  const tangential = (periapsis / r) * Math.sqrt(2 * (energy + p.mu / periapsis));
  if (!(tangential > 0 && speed2 > tangential ** 2)) return null;
  return { altitude: entryEdge(p), downrange: 0, radial: -Math.sqrt(speed2 - tangential ** 2),
    tangential, heat: 0, peakFlux: 0, peakPressure: 0, seconds: 0 };
}

function ellipseSpeed(mu: number, r: number, a: number) {
  return Math.sqrt(mu * (2 / r - 1 / a));
}

function apoapsis(p: EntryPlanet, s: EntryState) {
  const energy = entryEnergy(p, s);
  if (energy >= 0) return Infinity;
  const a = -p.mu / (2 * energy);
  const angular = (p.radius + s.altitude) * s.tangential;
  return a * (1 + Math.sqrt(Math.max(0, 1 + 2 * energy * angular ** 2 / p.mu ** 2)));
}

/** Derive the actual interface from orbital energy and periapsis, then simulate the pass. */
export function arrivalRoutes(p: EntryPlanet, incomingSpeed: number, parking: number, aimCost: number, encounterSeconds: number, incomingState?: { distance: number; radial: number; tangential: number }): EntryRoute[] {
  parking = Math.max(parking, p.radius + entryEdge(p) + 45_000);
  const incoming = incomingSpeed ** 2 / 2;
  const parkSpeed = Math.sqrt(p.mu / parking);
  const capture = Math.sqrt(incomingSpeed ** 2 + 2 * p.mu / parking) - parkSpeed + aimCost;
  const routes: EntryRoute[] = [];

  function landing(kind: EntryRoute['kind'], apo: number, cost: number, seconds: number, aero?: EntryRoute['aero']) {
    let best: EntryRoute | undefined;
    for (const h of [-80_000, -48_000, -30_000, -18_000, -8_000, 0, 5000, 12_000, 20_000, 28_000]) {
      const peri = p.radius + h;
      if (!(peri > 0)) continue;
      const a = (apo + peri) / 2;
      const energy = kind === 'direct' ? incoming : -p.mu / (2 * a);
      const state = interfaceState(p, energy, peri);
      if (!state) continue;
      const forecast = previewEntry(p, state);
      const startAngular = (p.radius + state.altitude) * state.tangential;
      let deorbit = Math.sqrt(p.mu / apo) - ellipseSpeed(p.mu, apo, a);
      if (kind === 'direct') {
        if (incomingState) {
          const targetTangential = Math.sign(incomingState.tangential || 1) * startAngular / incomingState.distance;
          const speed2 = 2 * (incoming + p.mu / incomingState.distance);
          if (speed2 <= targetTangential ** 2) continue;
          const targetRadial = -Math.sqrt(speed2 - targetTangential ** 2);
          deorbit = Math.hypot(targetRadial - incomingState.radial, targetTangential - incomingState.tangential);
        } else deorbit = aimCost;
      }
      const option = { kind, start: state, trackSense: Math.sign(incomingState?.tangential || 1), cost: cost + deorbit, setupSeconds: seconds + (kind === 'direct' ? 0 : Math.PI * Math.sqrt(a ** 3 / p.mu)), forecast, aero };
      if (!best || (forecast.condition === 'descent' && (best.forecast.condition !== 'descent' || forecast.state.heat < best.forecast.state.heat))) best = option;
    }
    if (best) routes.push(best);
  }

  landing('capture', parking, capture, encounterSeconds);
  landing('direct', parking, 0, encounterSeconds);
  const high = parking * 2.75;
  const highEnergy = -p.mu / (high + parking);
  const initialBurn = Math.sqrt(incomingSpeed ** 2 + 2 * p.mu / parking) - ellipseSpeed(p.mu, parking, (high + parking) / 2) + aimCost;
  for (const portion of [.985, .965, .94, .915, .89, .865, .84, .815, .79, .765, .74, .7, .65, .6]) {
    const peri = p.radius + entryEdge(p) * portion;
    const a = (high + peri) / 2;
    const state = interfaceState(p, -p.mu / (2 * a), peri);
    if (!state) continue;
    const pass = previewEntry(p, state, () => 0);
    const apo = apoapsis(p, pass.state);
    if (pass.condition !== 'skip' || !(apo > parking && apo < high * .98)) continue;
    const lower = Math.sqrt(2 * (highEnergy + p.mu / high)) - ellipseSpeed(p.mu, high, a);
    const circularize = Math.sqrt(p.mu / apo) - pass.state.tangential * (p.radius + pass.state.altitude) / apo;
    const time = encounterSeconds + Math.PI * Math.sqrt(((high + parking) / 2) ** 3 / p.mu)
      + Math.PI * Math.sqrt(a ** 3 / p.mu) + pass.state.seconds + Math.PI * Math.sqrt(((apo + peri) / 2) ** 3 / p.mu);
    landing('aerobrake', apo, initialBurn + Math.max(0, lower) + Math.max(0, circularize), time,
      { apoBefore: high - p.radius, apoAfter: apo - p.radius, peakFlux: pass.state.peakFlux });
    break;
  }
  return routes;
}

export function descentHandoff(s: EntryState) {
  return { y: s.altitude, vx: s.tangential, vy: s.radial };
}
