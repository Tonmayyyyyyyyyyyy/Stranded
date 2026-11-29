import { angleDifference } from './attitude';
import type { CoastStart } from './launch';
import { propagate } from './orbits';
import { norm, sub, type Vec3 } from './vec';

export type CruiseBody = 'home' | 'target';

export interface OpticalSighting {
  at: number;
  body: CruiseBody;
  bearing: number;
  bearingSigma: number;
  disk?: { angle: number; sigma: number; wires?: [number, number] };
}

export interface NavigationModel {
  departure: CoastStart;
  mu: number;
  arrivalAt: number;
  positionAt: (body: CruiseBody, at: number) => Vec3;
  radius: Record<CruiseBody, { value: number; sigma: number }>;
  // One-sigma departure uncertainty per axis (m, m/s).
  positionSigma: number;
  velocitySigma: number;
}

export interface NavigationFix extends CoastStart {
  // In x, y, vx, vy order, in SI units, at the fix epoch.
  covariance: number[][];
  arrivalSeparation: number;
  arrivalPositionSigma: number;
}

export const heading = (v: Vec3) => Math.atan2(v[1], v[0]);
export const diskAngle = (radius: number, distance: number) => 2 * Math.asin(Math.min(1, radius / distance));

export function rotatePlanar(v: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}

export function logSighting(log: OpticalSighting[], sighting: OpticalSighting) {
  return [...log.filter((old) => old.at !== sighting.at || old.body !== sighting.body), sighting].sort((a, b) => a.at - b.at);
}

const N = 6;
const STEP = 0.0001;
const zeros = (n: number) => Array<number>(n).fill(0);

/** Invert I + JᵀWJ, which is positive definite even for one bearing or parallel bearings. */
function inverse(matrix: number[][]) {
  const rows = matrix.map((row, i) => [...row, ...zeros(N).map((_, j) => Number(i === j))]);
  for (let i = 0; i < N; i++) {
    const pivot = rows[i][i];
    rows[i] = rows[i].map((x) => x / pivot);
    for (let j = 0; j < N; j++) {
      if (j === i) continue;
      const factor = rows[j][i];
      rows[j] = rows[j].map((x, k) => x - rows[i][k] * factor);
    }
  }
  return rows.map((row) => row.slice(N));
}

const product = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const meanSquare = (v: number[]) => product(v, v);
const projection = (a: number[], covariance: number[][], b: number[]) => product(a, covariance.map((row) => product(row, b)));

// Parameters are in units of their prior sigmas for conditioning. Both
// diameter readings of a body share one radius parameter and one prior.
export function fitNavigation(model: NavigationModel, log: OpticalSighting[], at: number): NavigationFix {
  const { departure, mu, radius } = model;
  const p = model.positionSigma, v = model.velocitySigma;
  function state(x: number[], epoch: number) {
    const r: Vec3 = [departure.position[0] + x[0] * p, departure.position[1] + x[1] * p, 0];
    const velocity: Vec3 = [departure.velocity[0] + x[2] * v, departure.velocity[1] + x[3] * v, 0];
    return epoch === departure.at ? [r, velocity] : propagate(r, velocity, epoch - departure.at, mu);
  }
  const readings = log.filter((s) => s.at <= at);
  const observed = readings.flatMap((s) => [
    { value: s.bearing, sigma: s.bearingSigma, angular: true },
    ...(s.disk ? [{ value: s.disk.angle, sigma: s.disk.sigma, angular: false }] : []),
  ]);
  const bodyPositions = readings.map((s) => model.positionAt(s.body, s.at));
  function predict(x: number[]) {
    return readings.flatMap((s, i) => {
      const look = sub(bodyPositions[i], state(x, s.at)[0]);
      const a = radius[s.body];
      const physicalRadius = Math.max(a.value * 0.01, a.value + a.sigma * x[s.body === 'home' ? 4 : 5]);
      return s.disk ? [heading(look), diskAngle(physicalRadius, norm(look))] : [heading(look)];
    });
  }
  const difference = (a: number, b: number, angular: boolean) => angular ? angleDifference(a, b) : a - b;
  function jacobian(x: number[], f: (x: number[]) => number[], angles: boolean[]) {
    const columns = x.map((_, i) => {
      const lo = [...x], hi = [...x];
      lo[i] -= STEP;
      hi[i] += STEP;
      const below = f(lo);
      return f(hi).map((y, j) => difference(y, below[j], angles[j]) / (2 * STEP));
    });
    return columns[0].map((_, i) => columns.map((column) => column[i]));
  }
  function residual(x: number[]) {
    return predict(x).map((y, i) => difference(observed[i].value, y, observed[i].angular) / observed[i].sigma);
  }
  function linearize(x: number[]) {
    const j = jacobian(x, predict, observed.map((s) => s.angular)).map((row, i) => row.map((d) => d / observed[i].sigma));
    const normal = x.map((_, row) => x.map((_, col) => j.reduce((sum, d) => sum + d[row] * d[col], Number(row === col))));
    return { j, covariance: inverse(normal) };
  }

  let x = zeros(N);
  for (let i = 0; i < 10 && observed.length; i++) {
    const r = residual(x);
    const { j, covariance } = linearize(x);
    const gradient = x.map((xi, k) => j.reduce((sum, d, n) => sum + d[k] * r[n], -xi));
    const delta = covariance.map((row) => product(row, gradient));
    if (meanSquare(delta) < 1e-8) break;
    const cost = meanSquare(r) + meanSquare(x);
    let improved = false;
    for (let fraction = 1; fraction >= 1 / 128; fraction /= 2) {
      const next = x.map((xi, k) => xi + fraction * delta[k]);
      if (meanSquare(residual(next)) + meanSquare(next) >= cost) continue;
      x = next;
      improved = true;
      break;
    }
    if (!improved) break;
  }

  const { covariance } = linearize(x);
  const shipJacobian = jacobian(x, (params) => {
    const [r, velocity] = state(params, at);
    return [r[0], r[1], velocity[0], velocity[1]];
  }, []);
  const arrivalJacobian = jacobian(x, (params) => state(params, model.arrivalAt)[0].slice(0, 2), []);
  const [position, velocity] = state(x, at);
  const [arrival] = state(x, model.arrivalAt);
  const arrivalPositionSigma = Math.sqrt(Math.max(0, arrivalJacobian.reduce((sum, axis) => sum + projection(axis, covariance, axis), 0)));
  return {
    at, position, velocity,
    covariance: shipJacobian.map((a) => shipJacobian.map((b) => projection(a, covariance, b))),
    arrivalSeparation: norm(sub(arrival, model.positionAt('target', model.arrivalAt))),
    arrivalPositionSigma,
  };
}

export function fixEllipse(fix: NavigationFix) {
  const [[xx, xy], [, yy]] = fix.covariance;
  const spread = Math.hypot(xx - yy, 2 * xy);
  return {
    major: Math.sqrt(Math.max(0, (xx + yy + spread) / 2)),
    minor: Math.sqrt(Math.max(0, (xx + yy - spread) / 2)),
    heading: Math.atan2(2 * xy, xx - yy) / 2,
  };
}
