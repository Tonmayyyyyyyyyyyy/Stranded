// Survival mode (optional): oxygen, food, power, weather, breakdowns and
// salvage. With survival off, life support is a fixed deadline and the sky is
// always clear.

import { DAY } from '../engine/constants';
import { O2_CREW_DAY } from '../engine/resourceFlows';
import { hash32, unitHash } from '../engine/rng';
import type { StarSystem } from '../engine/types';
import { clock } from './clock';
import type { GameState, SurvivalState } from './store';

export interface Upgrade {
  id: string;
  name: string;
  cost: number;
  text: string;
}

export const UPGRADES: Upgrade[] = [
  { id: 'tripod', name: 'Theodolite tripod', cost: 2, text: 'Cuts hand sway on the hill by 80%.' },
  { id: 'vernier', name: 'Vernier scale', cost: 2, text: 'Angle readings to 0.001° instead of 0.005°.' },
  { id: 'panels', name: 'Extra solar panels', cost: 2, text: '+40% power from the star.' },
  { id: 'recycler', name: 'O₂ recycler', cost: 3, text: 'Uses 20% less oxygen per day.' },
  { id: 'greenhouse', name: 'Hydroponic greenhouse', cost: 3, text: 'After 30 days it grows 0.35 days of food per day (needs power).' },
  { id: 'rover', name: 'Rover battery pack', cost: 3, text: 'Rover drives 700 km/day instead of 400 on long trips, with half again the range on the surface map.' },
];

const rand = (seed: number, day: number, salt: number) => hash32(seed, day, salt) / 4294967296;

/** Dust storms last two to four days, black out the sky and starve the solar panels. */
export function inStorm(seed: number, day: number) {
  for (let d = day; d > day - 7; d--) {
    // Rare and short: a storm is an event, not the weather (about 3% of days).
    if (unitHash(seed, d, 11) < 0.009) {
      const len = 2 + Math.floor(unitHash(seed, d, 12) * 3);
      if (day - d < len) return true;
    }
  }
  return false;
}

/** Deterministic weather: is the sky clouded over at time t? (Survival mode only.) */
export function isCloudy(seed: number, t: number) {
  const day = Math.floor(t / DAY);
  return inStorm(seed, day) || unitHash(seed, day, 77) < 0.06;
}

export const o2Rate = (sv: SurvivalState) => (sv.upgrades.includes('recycler') ? 0.8 : 1) * (sv.power <= 0 ? 1.5 : 1) + (sv.leak ? 0.5 : 0);
export const foodRate = () => 1;

export function lifeSupportEnd(s: GameState, sys: StarSystem, now = clock.t) {
  // Free Roam: the air never runs out; a horizon that moves with time keeps planning finite.
  if (s.settings.freeRoam) return now + 3 * sys.synodic;
  // Short supplies challenge: a quarter less of the slack after the second opposition.
  const short = s.settings.challenges?.includes('shortAir') ? 0.25 * Math.max(0, sys.lifeSupport - (sys.firstOpposition + sys.synodic)) : 0;
  if (!s.settings.survival) return sys.lifeSupport - short + (s.lifeExtra ?? 0);
  const sv = s.survival;
  const days = Math.min(sv.o2 / o2Rate(sv), sv.food / foodRate());
  return now + Math.max(0, days) * DAY;
}

/** Apply daily upkeep for every day boundary crossed. */
export function survivalDay(s: GameState, _sys: StarSystem, d0: number, d1: number): Partial<GameState> {
  const sv: SurvivalState = { ...s.survival, upgrades: [...s.survival.upgrades], log: [...s.survival.log] };
  const roverBusy = s.rover.arriveAt > d0 * DAY;
  const grid = s.surface.economy;
  const leakChance = grid ? { stargazer: .002, cadet: .004, navigator: .008, astronomer: .010, legend: .012 }[s.settings.difficulty] : .012;
  for (let day = d0 + 1; day <= d1; day++) {
    const storm = inStorm(s.seed, day);
    const solar = 48 * (storm ? 0.2 : 1) * (sv.upgrades.includes('panels') ? 1.4 : 1);
    const draw = 26 + (s.trackOn ? 5 : 0) + (s.moonTrackOn ? 4 : 0) + (roverBusy ? 10 : 0) + (sv.upgrades.includes('greenhouse') ? 5 : 0);
    const wasFlat = sv.power <= 0;
    if (!grid) sv.power = Math.max(0, Math.min(100, sv.power + solar - draw));
    sv.o2 -= Math.max(0, o2Rate(sv) - (sv.hopUpkeep?.air ?? 0));
    sv.food -= Math.max(0, foodRate() - (sv.hopUpkeep?.food ?? 0));
    sv.hopUpkeep = undefined;
    if (!grid && sv.greenhouseSince !== null && day * DAY - sv.greenhouseSince > 30 * DAY && sv.power > 0) sv.food += 0.35;
    if (storm && !inStorm(s.seed, day - 1)) sv.log.unshift(`Day ${day}: dust storm rolling in. Solar power down, sky blacked out.`);
    if (!sv.leak && rand(s.seed, day, 31) < leakChance) {
      sv.leak = true;
      sv.log.unshift(`Day ${day}: micrometeorite! Oxygen tank leaking — repair it in the workshop.`);
      sv.leakSince = day;
    }
    if (sv.power <= 0 && !wasFlat) sv.log.unshift(`Day ${day}: batteries flat — scrubbers struggling, oxygen use up 50%. Turn off trackers or build panels.`);
    if (sv.power > 0 && wasFlat) sv.log.unshift(`Day ${day}: power restored.`);
  }
  sv.log = sv.log.slice(0, 30);
  sv.lastDay = d1;
  return { survival: sv };
}

/** Salvage one load from the wreck: parts, and sometimes supplies. */
export function salvage(s: GameState): { survival: SurvivalState; found: string } {
  const sv = { ...s.survival };
  if (sv.salvageLeft <= 0) return { survival: sv, found: 'Nothing useful left in the wreck.' };
  const day = Math.floor(clock.t / DAY);
  const r = rand(s.seed, day * 13 + sv.salvageLeft, 51);
  sv.salvageLeft -= 1;
  if (r < 0.15) {
    sv.food += 12;
    return { survival: sv, found: 'Found a sealed crate of emergency rations: +12 days of food.' };
  }
  if (r < 0.25) {
    const capacity = (s.surface.economy?.airCapacity ?? Infinity) / O2_CREW_DAY;
    const transferred = Math.max(0, Math.min(8, capacity - sv.o2));
    sv.o2 += transferred;
    return { survival: sv, found: transferred > 0
      ? `Recovered and transferred ${transferred.toFixed(1)} crew-days of oxygen from a sealed canister.`
      : 'The oxygen tank is full. There is one spare fitting on the empty rack.', ...(!transferred && { survival: { ...sv, parts: sv.parts + 1 } }) };
  }
  const n = r < 0.7 ? 1 : 2;
  sv.parts += n;
  return { survival: sv, found: `Salvaged ${n} usable part${n > 1 ? 's' : ''}.` };
}
