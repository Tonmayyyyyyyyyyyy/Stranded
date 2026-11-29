import { DAY, DEG } from '../engine/constants';
// Achievements, evaluated at the end of a run.

import type { QuantityKey } from '../engine/chain';
import type { QuantityScore } from '../engine/scoring';
import type { StarSystem } from '../engine/types';
import type { GameState } from './store';

export const ACHIEVEMENTS: Record<string, { name: string; icon: string; text: string }> = {
  investigator: { name: 'Evidence Keeper', icon: '✧', text: 'Complete a recorded controlled investigation.' },
  retrograde: { name: 'Retrograde Witness', icon: '↶', text: 'Record both directions of a planet’s apparent turn and mark an opposition.' },
  landed: { name: 'Homeward', icon: '🌍', text: 'Reach orbit around the blue planet.' },
  eratosthenes: { name: 'Eratosthenes', icon: '📐', text: 'Planet radius within 1%.' },
  galileo: { name: 'Galileo', icon: '⏱', text: 'Surface gravity within 0.5%.' },
  kepler: { name: 'Kepler', icon: '🪐', text: 'Star mass within 3%.' },
  cassini: { name: 'Cassini & Richer', icon: '🔭', text: 'Parallax distance within 2%.' },
  honest: { name: 'Honest Navigator · legacy', icon: '⚖️', text: 'Historical award: every submitted value inside its range. Retained; no longer awarded.' },
  tycho: { name: 'Tycho', icon: '📒', text: 'Keep 30 distinct acquisitions across three methods or three star-observing days.' },
  lean: { name: 'Lean Burn', icon: '⛽', text: 'Arrive with at least 15% of your fuel.' },
  unaided: { name: 'No Help Needed', icon: '🧠', text: 'Succeed without hints or verification.' },
  survivor: { name: 'Survivor', icon: '🔥', text: 'Succeed in survival mode.' },
  oracle: { name: 'Called It', icon: '🎯', text: 'A prediction inside its range, scoring 80 points or more.' },
  seer: { name: 'Halley', icon: '☄️', text: 'Three predictions inside their ranges in one run.' },
  early: { name: 'Early Bird', icon: '🐦', text: 'Launch with more than a third of life support left.' },
};

export function evaluateAchievements(s: GameState, sys: StarSystem, outcome: string, rows: { k: QuantityKey; sc: QuantityScore | null }[]) {
  const got: string[] = [];
  const rel = (k: QuantityKey) => {
    const r = rows.find((x) => x.k === k);
    return r?.sc ? r.sc.z * r.sc.relSigma : Infinity;
  };
  const ok = outcome === 'success';
  if (ok && !s.foldJump) got.push('landed');
  if (rel('R1') < 0.01) got.push('eratosthenes');
  if (rel('g') < 0.005) got.push('galileo');
  if (rel('Mstar') < 0.03) got.push('kepler');
  if (rel('dPar') < 0.02) got.push('cassini');
  if ((s.settings.rulesetVersion ?? 1) < 12 && rows.every((r) => !r.sc || r.sc.inside) && rows.some((r) => r.sc)) got.push('honest');
  const sources = new Set(s.readings.map(r => r.pendulum?.technique?.releaseId ? `swing:${r.pendulum.technique.releaseId}` : r.micrometer?.sightingId ? `image:${r.micrometer.sightingId}` : r.parallax?.captureId ? `pair:${r.parallax.captureId}` : `${r.key}:${r.at}`));
  s.starObs.filter(o=>o.source!=='tracker').forEach(o=>sources.add(`star:${o.at}`));
  const methods = new Set(s.readings.map(r=>r.key));
  if (sources.size >= 30 && (methods.size >= 3 || new Set(s.starObs.filter(o=>o.source!=='tracker').map(o=>Math.floor(o.at/DAY))).size>=3)) got.push('tycho');
  if (Object.keys(s.sharpEyeAwards ?? {}).length) got.push('investigator');
  if(witnessedRetrograde(s.track,s.oppPicks)) got.push('retrograde');
  if (ok && s.outcome && s.outcome.result.fuelLeft / sys.fuelDv >= 0.15) got.push('lean');
  if (ok && s.hintsUsed === 0 && s.checksUsed === 0) got.push('unaided');
  if (ok && s.settings.survival) got.push('survivor');
  if (ok && s.outcome && (sys.lifeSupport - s.outcome.plan.departTime) / sys.lifeSupport > 1 / 3) got.push('early');
  const hits = s.predictions.filter((p) => p.result && p.result.z <= 1);
  if (hits.some((p) => p.result!.points >= 80)) got.push('oracle');
  if (hits.length >= 3) got.push('seer');
  return got;
}

/** Both directions must persist across several dated samples; one noisy
 * reversal at a stationary point is not a witnessed retrograde loop. */
export function witnessedRetrograde(track:{at:number;v:number}[],oppositions:number[]) {
 const rows=[...new Map(track.filter(r=>Number.isFinite(r.at)&&Number.isFinite(r.v)).map(r=>[r.at,r])).values()].sort((a,b)=>a.at-b.at);
 if(rows.length<10||!oppositions.some(t=>t>=rows[0].at&&t<=rows.at(-1)!.at))return false;
 const turns:{from:number;to:number;sign:number}[]=[];
 for(let i=4;i<rows.length;i++){
   if(rows[i].at-rows[i-4].at<DAY)continue;
   const deltas=rows.slice(i-3,i+1).map((r,j)=>Math.atan2(Math.sin(r.v-rows[i-4+j].v),Math.cos(r.v-rows[i-4+j].v)));
   const displacement=deltas.reduce((a,b)=>a+b,0),sign=Math.sign(displacement);
   if(Math.abs(displacement)>.05*DEG&&deltas.filter(d=>Math.sign(d)===sign).length>=3)turns.push({from:i-4,to:i,sign});
 }
 return turns.some(a=>turns.some(b=>b.from>a.to&&b.sign!==a.sign));
}
