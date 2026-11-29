import { angleDifference } from './attitude';
import { ASCENT_ORBIT_ALTITUDE, minimumOrbitAltitude, type AscentOrbitModel, type AscentState } from './ascent';
import { DAY, TAU } from './constants';
import { departCost, propagate } from './orbits';
import { add, cross, dot, norm, scale, sub, unit, type Vec3 } from './vec';

export interface DepartureCraft {
  position: Vec3;
  velocity: Vec3;
  heading: number;
  elapsed: number;
  spent: number;
  ignition: number | null;
}

export interface DepartureCue {
  at: number;
  heading: number;
  dv: number;
  spentBefore: number;
  position: Vec3;
  orbit: Vec3[];
}

export const DEPARTURE_THRUST = 22; // m/s² at full throttle

const polar = (angle: number): Vec3 => [Math.cos(angle), Math.sin(angle), 0];
const headingOf = (vector: Vec3) => Math.atan2(vector[1], vector[0]);
const twiceEnergy = (mu: number, r: Vec3, v: Vec3) => dot(v, v) - 2 * mu / norm(r);

/** Express the flown orbit in the home planet's launch-time radial/prograde frame. */
export function departureFromAscent(ascent: AscentState): DepartureCraft {
  const radial = polar(ascent.th);
  const tangent = polar(ascent.th + Math.PI / 2);
  return {
    position: scale(radial, ascent.r),
    velocity: add(scale(radial, ascent.vr), scale(tangent, ascent.vt)),
    heading: ascent.th + Math.PI / 2 - ascent.pitch,
    elapsed: ascent.t,
    spent: 0,
    ignition: null,
  };
}

function orbitShape(mu: number, r: Vec3, v: Vec3) {
  const h = cross(r, v);
  const eccentricity = sub(scale(cross(v, h), 1 / mu), unit(r));
  const e = norm(eccentricity);
  const periapsis = dot(h, h) / (mu * (1 + e));
  return { h, eccentricity, e, periapsis };
}

export function parkingOrbit(model: AscentOrbitModel, craft: DepartureCraft) {
  const { position: r, velocity: v } = craft;
  return twiceEnergy(model.mu, r, v) < 0 && orbitShape(model.mu, r, v).periapsis > model.R + minimumOrbitAltitude({ orbitAlt: ASCENT_ORBIT_ALTITUDE });
}

function outgoingDirection(mu: number, r: Vec3, v: Vec3): Vec3 {
  const { h, eccentricity, e } = orbitShape(mu, r, v);
  if (norm(h) < 1 || e < 1e-8) return unit(r);
  const peri = unit(eccentricity);
  const transverse = cross(unit(h), peri);
  const cos = -1 / Math.max(1, e);
  return add(scale(peri, cos), scale(transverse, Math.sqrt(1 - cos * cos)));
}

/** Positive energy and outward motion allow the heliocentric patched-conic handoff. */
export function departureEscape(mu: number, craft: DepartureCraft): Vec3 | null {
  const { position: r, velocity: v } = craft;
  const energy = twiceEnergy(mu, r, v);
  return energy > 0 && dot(r, v) >= 0 ? scale(outgoingDirection(mu, r, v), Math.sqrt(energy)) : null;
}

/** A coast uses exact Kepler propagation. During thrust, split the impulse around a gravitational drift. */
export function stepDeparture(mu: number, craft: DepartureCraft, seconds: number, heading: number, requestedDv: number): DepartureCraft {
  if (!(seconds > 0)) return craft;
  const half = scale(polar(heading), requestedDv / 2);
  const [position, coastVelocity] = propagate(craft.position, add(craft.velocity, half), seconds, mu);
  return {
    position,
    velocity: add(coastVelocity, half),
    heading,
    elapsed: craft.elapsed + seconds,
    spent: craft.spent + requestedDv,
    ignition: craft.ignition ?? (requestedDv > 0 ? craft.elapsed : null),
  };
}

export function parkingBurnEstimate(model: AscentOrbitModel, altitude: number, vInf: number) {
  const circular = Math.sqrt(model.mu / (model.R + altitude));
  return Math.hypot(vInf, Math.SQRT2 * circular) - circular;
}

/** Translate the surface-impulse budget to a flown reference ascent. The
 * allowance is independent of the route and actual pilot performance. */
export function orbitalClimbAllowance(model: AscentOrbitModel, referenceAscentDv: number) {
  const idealAscentShare = departCost(0, model.mu, model.R) - parkingBurnEstimate(model, ASCENT_ORBIT_ALTITUDE, 0);
  return Math.max(0, referenceAscentDv - idealAscentShare);
}

function fireProgram(mu: number, start: DepartureCraft, impulse: Vec3) {
  const dv = norm(impulse);
  const duration = dv / DEPARTURE_THRUST;
  const steps = Math.max(1, Math.ceil(duration / 2));
  const heading = headingOf(impulse);
  let craft = start;
  for (let i = 0; i < steps; i++) craft = stepDeparture(mu, craft, duration / steps, heading, dv / steps);
  return craft;
}

/** Use the measured orbit to choose a burn point and solve for a constant-heading finite burn. */
export function departureCue(model: AscentOrbitModel, craft: DepartureCraft, desired: Vec3): DepartureCue | null {
  const speed = norm(desired);
  const mu = model.mu;
  if (![speed, mu, model.R].every(Number.isFinite) || speed < 1 || mu <= 0 || model.R <= 0 || !parkingOrbit(model, craft)) return null;
  const semiMajor = -mu / twiceEnergy(mu, craft.position, craft.velocity);
  const period = TAU * Math.sqrt(semiMajor ** 3 / mu);
  if (!Number.isFinite(period) || period > DAY * 2) return null;

  const targetHeading = headingOf(desired);
  let bestError = Infinity;
  let midpoint = craft;
  const orbit: Vec3[] = [];
  for (let i = 0; i < 96; i++) {
    const candidate = stepDeparture(mu, craft, (i * period) / 96, craft.heading, 0);
    if (!candidate.position.every(Number.isFinite) || !candidate.velocity.every(Number.isFinite)) return null;
    if (i % 4 === 0) orbit.push(candidate.position);
    const eccentricity = 1 + norm(candidate.position) * speed ** 2 / mu;
    const asymptote = headingOf(candidate.position) + Math.acos(-1 / eccentricity);
    const error = Math.abs(angleDifference(targetHeading, asymptote));
    if (error < bestError) {
      bestError = error;
      midpoint = candidate;
    }
  }

  const tangent = polar(headingOf(midpoint.position) + Math.PI / 2);
  let impulse = sub(scale(tangent, Math.hypot(speed, Math.sqrt(2 * mu / norm(midpoint.position)))), midpoint.velocity);
  const at = Math.max(craft.elapsed, midpoint.elapsed - norm(impulse) / (2 * DEPARTURE_THRUST));
  const start = stepDeparture(mu, craft, at - craft.elapsed, craft.heading, 0);
  if (!(norm(impulse) > 0 && norm(impulse) < 40000)) return null;

  const residual = (candidate: Vec3): [number, number] => {
    const end = fireProgram(mu, start, candidate);
    const direction = outgoingDirection(mu, end.position, end.velocity);
    return [
      (twiceEnergy(mu, end.position, end.velocity) - speed ** 2) / Math.max(speed ** 2, 1e6),
      angleDifference(headingOf(direction), targetHeading),
    ];
  };
  for (let i = 0; i < 9; i++) {
    const [energy, angle] = residual(impulse);
    const error = Math.hypot(energy, angle);
    if (error < 1e-5) return { at, heading: headingOf(impulse), dv: norm(impulse), spentBefore: craft.spent, position: start.position, orbit };
    const step = 2;
    const [er, ar] = residual(add(impulse, [step, 0, 0]));
    const [et, atg] = residual(add(impulse, [0, step, 0]));
    const det = (er - energy) * (atg - angle) - (et - energy) * (ar - angle);
    if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
    const update: Vec3 = [
      step * ((et - energy) * angle - (atg - angle) * energy) / det,
      step * ((ar - angle) * energy - (er - energy) * angle) / det,
      0,
    ];
    let improved = false;
    for (const fraction of [1, .5, .25, .125]) {
      const next = add(impulse, scale(update, fraction));
      if (norm(next) < 40000 && Math.hypot(...residual(next)) < error) {
        impulse = next;
        improved = true;
        break;
      }
    }
    if (!improved) return null;
  }
  return null;
}
