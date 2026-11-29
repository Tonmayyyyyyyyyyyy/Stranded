import { DEG } from './constants';
import { ROVER_KWH_PER_EQUIVALENT_M } from './resourceFlows';
import { clampSurface, GROUND, groundAt, groundGrade, type Ground } from './surfaceRegion';
import type { Terrain } from './descent';

export const ROVER_MASS_KG = 800;
export const ROVER_DRIVE_EFFICIENCY = .70;
export const WINCH_FORCE_N = 12_000;
export const WINCH_REACH_M = 50;
export const MAX_WHEEL_STEP_M = .26;

export type RoverRig = 'solo' | 'habitat' | 'cradle';
export const ROVER_RIG: Record<RoverRig, { trailerKg: number; drivenShare: number; towSpeed: number }> = {
  solo: { trailerKg: 0, drivenShare: 0, towSpeed: Infinity },
  habitat: { trailerKg: 1600, drivenShare: .60, towSpeed: 2 / 3.6 },
  cradle: { trailerKg: 5000, drivenShare: .76, towSpeed: 1.2 / 3.6 },
};

const PACKED_ROLLING_COEFFICIENT = .0252;
const JOULES_PER_KWH = 3.6e6;
const ENERGY_UNIT_J = ROVER_KWH_PER_EQUIVALENT_M * JOULES_PER_KWH;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

export interface RoverMotion {
  x: number;
  v: number;
  battery: number;
  hitch: number;
  impacts: number;
  stress: number;
  obstruction?: 'step' | 'grip';
}

export interface RoverInput {
  throttle: number;
  gear: 'auto' | 'crawl' | 'high';
  brake: boolean;
  assistance: boolean;
  trailer: boolean;
  cradle?: boolean;
  payloadKg?: number;
  winch?: number;
}

export function roverForces(ground: Ground, slope: number, g: number, rig: RoverRig, payloadKg = 0, crawl = true) {
  const material = GROUND[ground];
  const hardware = ROVER_RIG[rig];
  const rover = ROVER_MASS_KG + payloadKg;
  const mass = rover + hardware.trailerKg;
  const normalPerKg = g * Math.cos(slope);
  const drivenMass = rover + hardware.trailerKg * hardware.drivenShare;
  const grip = material.grip * drivenMass * normalPerKg;
  const rolling = PACKED_ROLLING_COEFFICIENT * material.rolling * mass * normalPerKg;
  const grade = mass * g * Math.sin(slope);
  const motor = drivenMass * (crawl ? .8 : .38) * 10;
  // Both powered trailers have independent wheel brakes.
  const brakes = material.grip * mass * normalPerKg * .88;
  return { mass, rolling, grade, drive: Math.min(grip, motor), brakes };
}

export function roverRoadEnergy(forces: ReturnType<typeof roverForces>, direction: number) {
  return Math.max(0, forces.rolling + forces.grade * direction) / ROVER_DRIVE_EFFICIENCY / ENERGY_UNIT_J;
}

export function idealRoverRise(speed: number, gravity: number) {
  return speed ** 2 / (2 * gravity);
}

export function roverStep(s: RoverMotion, u: RoverInput, ground: Ground, terrain: Terrain, g: number, vmax: number, dt: number): RoverMotion {
  const material = GROUND[ground];
  const slope = groundGrade(terrain, s.x);
  const rig = u.trailer ? u.cradle ? 'cradle' : 'habitat' : 'solo';
  const crawl = u.gear === 'crawl' || u.gear === 'auto' && Math.abs(s.v) < vmax / 3;
  const gearSpeed = u.gear === 'crawl' ? 1 / 3 : 1;
  const compressionLimit = u.trailer ? 1 - Math.max(0, s.hitch - .7) * .55 : 1;
  const cap = Math.min(vmax * gearSpeed, ROVER_RIG[rig].towSpeed) * (u.assistance ? material.speed : .55 + .45 * material.speed) * compressionLimit;
  const limits = roverForces(ground, slope, g, rig, u.payloadKg, crawl);
  const thrust = clamp(u.throttle, -1, 1);
  const braking = u.brake || !thrust || s.battery <= 0;
  const winchDistance = (u.winch ?? s.x) - s.x;
  const winchDirection = Math.sign(winchDistance);
  const winchLoad = limits.rolling + limits.grade * winchDirection;
  const winching = s.battery > 0 && winchDistance !== 0 && Math.abs(winchDistance) <= WINCH_REACH_M &&
    rig !== 'cradle' && Math.abs(winchLoad) <= WINCH_FORCE_N;
  const direction = Math.sign(s.v) || Math.sign(thrust) || -Math.sign(limits.grade);
  const rolling = limits.rolling * direction;
  const coast = s.v - (limits.grade + rolling) / limits.mass * dt;
  const brakeForce = clamp(-coast * limits.mass / dt, -limits.brakes, limits.brakes);
  const throttleForce = thrust * limits.drive;
  const lift = winching ? 0 : braking ? brakeForce : throttleForce;
  let v = winching ? winchDirection * Math.min(.65, Math.abs(winchDistance) / dt) : coast + lift / limits.mass * dt;
  if (!winching && !braking) {
    // A speed governor can slow powered travel. On a descent it has the same finite brakes as the driver.
    const excess = Math.max(0, Math.abs(v) - cap);
    const assisted = clamp(excess * limits.mass / dt, 0, limits.brakes);
    v -= Math.sign(v) * assisted / limits.mass * dt;
    if (!s.v && Math.sign(v) === -Math.sign(thrust) && Math.abs(limits.grade) <= limits.brakes) v = 0;
  }
  const rollerDirection = Math.sign(winching ? v : s.v + v);
  const driven = !braking && rollerDirection === Math.sign(thrust);
  const travel = Math.abs(winching ? v * dt : (s.v + v) / 2 * dt);
  const deltaK = limits.mass * (v * v - s.v * s.v) / 2;
  const roadWork = (limits.rolling + limits.grade * rollerDirection) * travel;
  const work = winching ? Math.max(0, winchLoad * travel) / .55 :
    driven ? Math.max(0, roadWork + deltaK) / ROVER_DRIVE_EFFICIENCY : 0;
  const energy = work / ENERGY_UNIT_J;
  const fraction = energy > s.battery ? s.battery / energy : 1;
  const dx = rollerDirection * travel * fraction;
  const next = clampSurface(s.x + dx);
  const step = Math.abs(terrain.height(next) - terrain.height(s.x) - dx * Math.tan(slope));
  const stoppedAtStep = step > MAX_WHEEL_STEP_M && !winching;
  const x = stoppedAtStep ? s.x : next;

  // Compression is a one-dimensional load indicator, and reduces commanded speed.
  const backing = s.v !== 0 && thrust !== 0 && Math.sign(thrust) !== Math.sign(s.v);
  const descending = s.v * limits.grade < 0;
  const compression = u.trailer && (backing || braking && descending)
    ? Math.min(1.8, Math.abs((lift - limits.grade) / limits.mass) / (.45 * g)) : 0;
  const hitch = u.trailer ? clamp(s.hitch + (compression - .55 * s.hitch) * dt, 0, 1.5) : 0;
  const hit = stoppedAtStep || (ground === 'scree' || ground === 'ledge') && !u.assistance && Math.abs(v) > Math.min(vmax * .7, 2);
  const accumulated = Math.max(0, s.stress + (hit ? Math.abs(v) * dt / 10 : -dt / 20));
  const obstruction = stoppedAtStep ? 'step' : !braking && !winching && Math.abs(v) < .01 && limits.rolling + limits.grade * Math.sign(thrust) > limits.drive ? 'grip' : undefined;
  const hitEdge = next !== s.x + dx;
  const depleted = fraction < 1;
  return { x, v: stoppedAtStep || hitEdge || depleted ? 0 : v, hitch,
    impacts: s.impacts + Math.floor(accumulated), stress: accumulated % 1, obstruction,
    battery: Math.max(0, s.battery - energy * (travel ? Math.abs(x - s.x) / travel : 0)) };
}

export function winchAnchor(terrain: Terrain, seed: number, x: number, direction: number) {
  const dir = Math.sign(direction || 1);
  for (let d = 15; d <= WINCH_REACH_M; d += 5) {
    const at = x + d * dir;
    if (clampSurface(at) !== at) continue;
    const material = groundAt(seed, at, terrain);
    if (material !== 'scree' && material !== 'ledge' || Math.abs(groundGrade(terrain, at)) >= 32 * DEG) continue;
    // A rising rock lip can foul the cable even when the end point is in range.
    const clear = [1, 2, 3, 4].every(i => {
      const f = i / 5;
      const cable = terrain.height(x) * (1 - f) + terrain.height(at) * f + .9;
      return terrain.height(x + dir * d * f) <= cable;
    });
    if (clear) return at;
  }
  return null;
}
