// The chapter 2 probe: launched from camp toward the blue planet, it flies
// past on a hyperbola and radios back its speed and its height at closest
// approach. The aim is the player's; the navigation scatter is real.

import { DAY } from '../engine/constants';
import { flyby, PROBE_COST, probeTransitDays } from '../engine/probe';
import { hash32 } from '../engine/rng';
import type { StarSystem } from '../engine/types';
import type { GameState } from './store';
import { presetProbeWindows, type ProbeWindow } from './probeListening';

export interface ProbeState {
  /** Requested closest approach from the planet's centre (m). */
  aim: number;
  launchedAt: number;
  arriveAt: number;
  vInf: number;
  rPeri: number;
  vPeak: number;
  crashed: boolean;
  /** Absent in saves from the original automatic receiver. */
  windows?: ProbeWindow[];
}

export const MAX_PROBES = 2;
export function probeLaunchBlock(sys: StarSystem, s: GameState, now: number, radius?: number) {
  if (!(radius && Number.isFinite(radius) && radius > 0)) return { kind: 'radius', reason: 'Planet radius R₂ is missing. Measure distance and angular diameter at the same observing time, or complete orbital timing to relate different dates.' };
  if (s.probe && now < s.probe.arriveAt) return { kind: 'flight', reason: 'A probe is still in transit. Use its receiver and wait for arrival before launching another.' };
  const losses = (s.probeLog ?? []).filter(p => p.crashed && p.arriveAt <= now).length;
  if (s.probesLaunched - losses >= MAX_PROBES) return { kind: 'stock', reason: 'Both probes have been launched. Select a flight record below to analyse its received telemetry.' };
  if (sys.fuelDv - s.penaltyDv < PROBE_COST) return { kind: 'fuel', reason: `A launch needs ${PROBE_COST} m/s of ship fuel. The remaining flight allowance is insufficient.` };
  return null;
}

/** Launch: the probe's real closest approach scatters by ~6% around the aim. */
export function launchProbe(sys: StarSystem, s: GameState, aim: number, now: number): Partial<GameState> {
  const u1 = hash32(sys.seed, Math.round(now), 0x9b) / 4294967296;
  const u2 = hash32(sys.seed, Math.round(now), 0x9c) / 4294967296;
  const gauss = Math.sqrt(-2 * Math.log(Math.max(1e-9, u1))) * Math.cos(2 * Math.PI * u2);
  const rPeri = aim * (1 + 0.06 * gauss);
  const vInf = sys.hohmann.vInfArrive * 1.35;
  const f = flyby(sys, vInf, rPeri);
  const arriveAt = now + probeTransitDays(sys) * DAY;
  const probe: ProbeState = {
    aim,
    launchedAt: now,
    arriveAt,
    vInf,
    rPeri,
    vPeak: f.vPeak,
    crashed: f.crashed,
    windows: presetProbeWindows(now, arriveAt),
  };
  return { probe, probeLog: [...(s.probeLog ?? []), probe], penaltyDv: s.penaltyDv + PROBE_COST };
}

/**
 * True flyby values, for scoring. With two probes the sheet may hold readings from
 * either, so each reading is scored against the probe it is closest to.
 */
export function probeTruth(s: Pick<GameState, 'probe' | 'probeLog' | 'sheet'>) {
  const flown = [...(s.probeLog ?? []), ...(s.probe ? [s.probe] : [])].filter((p) => !p.crashed);
  if (!flown.length) return {};
  const pick = (k: 'vInf' | 'vPeak' | 'rPeri') => {
    const v = (s.sheet as Record<string, { value: number } | undefined>)[k]?.value;
    if (v === undefined) return flown[flown.length - 1][k];
    return flown.reduce((best, p) => (Math.abs(p[k] - v) < Math.abs(best - v) ? p[k] : best), flown[0][k]);
  };
  return { vInf: pick('vInf'), vPeak: pick('vPeak'), rPeri: pick('rPeri') };
}
