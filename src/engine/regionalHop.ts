import { lambert, propagate } from './orbits';
import { norm } from './vec';
import type { Vec3 } from './vec';

export const REGIONAL_HOP_START = 45_000;

export interface RegionalHop {
  coast: number;
  apex: number;
  burn: number;
  speed: number;
  points: { x: number; y: number }[];
}

/** Surface-to-surface coast in a central gravity field. Pad operations are
 * budgeted as additional finite-thrust altitude/braking maneuvers. */
export function regionalHop(radius: number, mu: number, distance: number, atmosphere: number): RegionalHop | null {
  const span = Math.abs(distance);
  if (!(span >= REGIONAL_HOP_START && span <= 1_000_000 && radius > 0 && mu > 0)) return null;
  const angle = span / radius;
  const r1: Vec3 = [radius, 0, 0];
  const r2: Vec3 = [radius * Math.cos(angle), radius * Math.sin(angle), 0];
  const gravity = mu / radius ** 2;
  const base = Math.sqrt(2 * span / gravity);
  let best: RegionalHop | null = null;
  for (const ratio of [.87, 1.03, 1.18, 1.32, 1.46]) {
    const coast = base * ratio;
    const sol = lambert(r1, r2, coast, mu);
    if (!sol) continue;
    const arrivalSpeed = norm(sol[1]);
    const points = Array.from({length: 33}, (_, i) => {
      const [r] = propagate(r1, sol[0], coast * i / 32, mu);
      return { x: Math.atan2(r[1], r[0]) * radius * Math.sign(distance), y: norm(r) - radius };
    });
    if (points.some(p => !Number.isFinite(p.y) || p.y < -1)) continue;
    const burn = norm(sol[0]) + arrivalSpeed + 130 + Math.min(250, atmosphere * 100);
    const apex = Math.max(...points.map(p => p.y));
    if (!best || burn < best.burn) best = { coast, apex, burn, speed: arrivalSpeed, points };
  }
  return best;
}

export function hopPads(terrain: { height: (x: number) => number }, target: number, bound: (x: number) => number) {
  const pads: number[] = [];
  for (let i = 0; i <= 900 && pads.length < 3; i += 25) {
    for (const x of i ? [target - i, target + i] : [target]) {
      if (bound(x) !== x || pads.some(p => Math.abs(p - x) < 120)) continue;
      if ([-6, 0, 6].every(k => Math.abs(terrain.height(x + k + 6) - terrain.height(x + k - 6)) / 12 < .095)) pads.push(x);
      if (pads.length === 3) break;
    }
  }
  return pads;
}
