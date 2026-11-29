import { unitHash } from './rng';
import type { IceDeposit } from './surfaceRegion';

export interface IceCore {
  depth: number;
  wetMass: number;
  dryMass: number;
}

export interface IceEstimate {
  depth: number;
  depthSigma: number;
  fraction: number;
  fractionSigma: number;
}

export const MASS_RESOLUTION = 2; // g (one-sigma field balance allowance)
export const DEPTH_RESOLUTION = .025; // m

export function sampleIce(deposit: IceDeposit, seed: number, station: number): IceCore {
  const signed = (salt: number) => unitHash(seed, station, salt) * 2 - 1;
  const wetMass = Math.round(240 + 42 * signed(22));
  const fraction = Math.max(.05, Math.min(.99, deposit.purity + signed(23) * .075));
  return {
    depth: Math.round(Math.max(.02, deposit.depth + signed(21) * .09) * 100) / 100,
    wetMass,
    dryMass: Math.min(wetMass, Math.max(0, Math.round(wetMass * (1 - fraction) + signed(24) * MASS_RESOLUTION))),
  };
}

export const waterFraction = (core: IceCore) => (core.wetMass - core.dryMass) / core.wetMass;

function summarize(values: number[], floors: number[]) {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1);
  const noise = floors.reduce((a, b) => a + b * b, 0) / (n * n);
  return { mean, sigma: Math.sqrt(variance / n + noise) };
}

export function estimateIce(cores: IceCore[]): IceEstimate | null {
  if (!cores.length || cores.some(c => ![c.depth, c.wetMass, c.dryMass].every(Number.isFinite) || c.depth < 0 || c.wetMass <= 0 || c.dryMass < 0 || c.dryMass > c.wetMass)) return null;
  const depth = summarize(cores.map(c => c.depth), cores.map(() => DEPTH_RESOLUTION));
  const purity = summarize(cores.map(waterFraction), cores.map(c => MASS_RESOLUTION * Math.hypot(1 / c.wetMass, c.dryMass / c.wetMass ** 2)));
  return { depth: depth.mean, depthSigma: depth.sigma, fraction: purity.mean, fractionSigma: purity.sigma };
}
