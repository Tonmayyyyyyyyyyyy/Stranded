// The Atlas: a finished card for every system you measured — even failed
// runs — and the calibration profile built from them: how often the truth
// really fell inside your ± ranges (DESIGN-V2 §12.1).

import type { QuantityKey } from '../engine/chain';
import type { PrimaryKey } from '../engine/chain';
import type { Difficulty } from '../engine/types';
import type { GameState } from './store';
import type { ExpeditionRecord } from './expeditionRecord';

export interface SystemNames {
  star?: string;
  home?: string;
  target?: string;
  moon?: string;
}

export interface AtlasRow {
  k: QuantityKey;
  value: number;
  sigma: number;
  truth: number;
  z: number;
  method?: string;
}

export interface AtlasCard {
  id: number;
  seed: number;
  mode: Difficulty;
  survival: boolean;
  date: number;
  names: SystemNames;
  outcome: string;
  grade: string;
  score: number;
  /** The journey is preserved, but excluded from scores and expert unlocks. */
  assisted?: boolean;
  /** Missing on historical cards; their recorded grades are not rewritten. */
  sharpEyePolicy?: 'investigation-v1';
  landingPrecision?: number;
  camp: GameState['camp'];
  predictions: { made: number; inside: number };
  rows: AtlasRow[];
  record?: ExpeditionRecord;
  status?: 'unfinished' | 'finished';
}

export const DEFAULT_NAMES: Required<SystemNames> = { star: 'the star', home: 'home planet', target: 'the blue planet', moon: 'the moon' };

export const nameOf = (names: SystemNames, k: keyof SystemNames) => names[k]?.trim() || DEFAULT_NAMES[k];

/** Which tool produced each primary value, for the per-tool calibration. */
export const TOOL_OF: Record<PrimaryKey, string> = {
  g: 'Pendulum',
  R1: 'Hill (horizon dip)',
  P1: 'Year (star drift)',
  tOpp: 'Tracker (opposition)',
  S2: 'Tracker (synodic period)',
  dPar: 'Rover (parallax)',
  alpha2: 'Micrometer',
  thetaM: 'Moon (elongation)',
  Pm: 'Moon (period)',
  vInf: 'Probe (Doppler)',
  vPeak: 'Probe (Doppler)',
  rPeri: 'Probe (altimeter)',
  Porb: 'Orbit fit',
  ecc: 'Orbit fit',
  wPeri: 'Orbit fit',
  Sg: 'Tracker (giant)',
  tOppG: 'Tracker (giant)',
  thetaMg: 'Giant’s moon',
  Pmg: 'Giant’s moon',
  pStarA: 'Stellar parallax',
  pStarB: 'Stellar parallax',
  pStarC: 'Stellar parallax',
};

export type CoverageVerdict = 'honest' | 'overconfident' | 'underconfident' | 'too few';
export interface Coverage { n: number; runs: number; frac: number; low: number; high: number; verdict: CoverageVerdict }
export interface Calibration extends Coverage {
  inside: number; excluded: number;
  perTool: (Coverage & { tool: string })[];
}
export const NORMAL_ONE_SIGMA_COVERAGE = 0.6826894921370859;
/** Hoeffding finite-sample bound on independent [0,1] system proportions.
 * Arbitrary dependence within a system is allowed. Equal system weight avoids
 * rewarding chapters with more fields. Independence between systems is an
 * explicit assumption, not something inferred from the number of rows. */
export function coverageSummary(groups: number[][]): Coverage {
  const usable = groups.filter(g => g.length);
  const runs = usable.length, n = usable.reduce((a,g) => a + g.length, 0);
  const frac = runs ? usable.reduce((a,g) => a + g.reduce((x,y)=>x+y,0) / g.length, 0) / runs : 0;
  const radius = runs ? Math.sqrt(Math.log(40) / (2 * runs)) : 1;
  const low = Math.max(0, frac - radius), high = Math.min(1, frac + radius);
  const verdict: CoverageVerdict = runs < 12 ? 'too few' : high < NORMAL_ONE_SIGMA_COVERAGE ? 'overconfident'
    : low > NORMAL_ONE_SIGMA_COVERAGE ? 'underconfident' : 'honest';
  return { n, runs, frac, low, high, verdict };
}

export function calibration(atlas: AtlasCard[]): Calibration {
  const seen = new Set<string>();
  const groups: number[][] = [], tools = new Map<string, number[][]>();
  let inside = 0, excluded = 0;
  for (const c of [...atlas].sort((a,b)=>a.date-b.date)) {
    const identity = c.record?.identity;
    // Legacy cards have no trustworthy chapter/assistance provenance. Preserve
    // their original results without inventing evidence for the new profile.
    if (!identity || c.status === 'unfinished' || !c.record?.revealed || identity.practice || identity.assisted || c.assisted) { excluded++; continue; }
    const key = identity.chapter===9?'solar-system':`${identity.seed}:${identity.chapter}`;
    if (seen.has(key)) { excluded++; continue; }
    const rows = [...new Map(c.rows.filter(r => r.k in TOOL_OF && Number.isFinite(r.value) && Number.isFinite(r.sigma) && r.sigma > 0 && Number.isFinite(r.truth) && Number.isFinite(r.z) && r.z >= 0).map(r=>[r.k,r])).values()];
    if (!rows.length) continue;
    seen.add(key);
    groups.push(rows.map(r=>r.z<=1?1:0));
    const per = new Map<string, number[]>();
    for (const r of rows) {
      const name = r.method || TOOL_OF[r.k as PrimaryKey], hit = r.z <= 1 ? 1 : 0;
      inside += hit;
      per.set(name, [...per.get(name) ?? [], hit]);
    }
    for (const [name, values] of per) tools.set(name, [...tools.get(name) ?? [], values]);
  }
  return { ...coverageSummary(groups), inside, excluded,
    perTool: [...tools].map(([tool, g]) => ({ tool, ...coverageSummary(g) })) };
}

/** Syllable names for when the player wants a suggestion (always private). */
const SYL_A = ['Ve', 'Ka', 'Tho', 'Ri', 'Su', 'Al', 'Ne', 'Mo', 'Ira', 'Ce', 'Lo', 'Da', 'Ny', 'Ost', 'Ha'];
const SYL_B = ['ra', 'len', 'mir', 'tis', 'van', 'ra', 'lo', 'dun', 'phe', 'ria', 'sca', 'thea', 'nor', 'quil'];
const SYL_C = ['', '', 'a', 'on', 'is', 'e', 'ar', 'ys'];
export function suggestName() {
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  return pick(SYL_A) + pick(SYL_B) + pick(SYL_C);
}
