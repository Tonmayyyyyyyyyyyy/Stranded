// Astronomer Challenges (docs/DESIGN-V2.md §4.3): optional realistic
// handicaps for Astronomer and Legend, unlocked by one Astronomer success.
// Each is something real expeditions have had to cope with.

import { DAY } from '../engine/constants';
import { unitHash } from '../engine/rng';
import type { GameState } from './store';
import { ANOMALIES } from './anomalies';
import { MODES } from './modes';
import type { Difficulty } from '../engine/types';

export type ChallengeId = 'stopwatch' | 'seeing' | 'rover' | 'noFormula' | 'survival' | 'handFit' | 'noSanity' | 'shortAir';

export const CHALLENGES: Record<ChallengeId, { name: string; icon: string; text: string }> = {
  stopwatch: { name: 'Worn stopwatch', icon: '⏱', text: 'The button sticks: every timing is late by up to 0.2 s.' },
  seeing: { name: 'Bad-seeing season', icon: '🌫', text: 'Turbulent air all season: the telescope image swims three times as much.' },
  rover: { name: 'Tired rover', icon: '🚙', text: 'Half the rover’s speed and range.' },
  noFormula: { name: 'No formula sheet', icon: '📕', text: 'You work from memory.' },
  survival: { name: 'Survival', icon: '🔥', text: 'Survival mode is on.' },
  handFit: { name: 'Fit by hand', icon: '✍️', text: 'No automatic fits: you read the drift and the moon’s swing off the charts yourself and type the values on the sheet.' },
  noSanity: { name: 'No safety net', icon: '🕳', text: 'No automatic measurement warnings from the crew or ECHO. Physical danger warnings remain.' },
  shortAir: { name: 'Short supplies', icon: '🫁', text: 'A quarter less spare air.' },
};

export const CHALLENGE_IDS = Object.keys(CHALLENGES) as ChallengeId[];

/** Unlocked after reaching orbit once in Astronomer (or Legend). */
export const challengesUnlocked = (s: Pick<GameState, 'atlas'>) => s.atlas.some((c) => !c.assisted && c.outcome === 'success' && (c.mode === 'astronomer' || c.mode === 'legend'));

export const hasChallenge = (s: Pick<GameState, 'settings'>, id: ChallengeId) => !!s.settings.challenges?.includes(id);

/** Score bonus: 5% per challenge. */
/** A challenge the mode already imposes (Legend's survival, formula sheet and warnings) earns nothing. */
export const challengeRedundant = (d: Difficulty, id: ChallengeId) =>
  (id === 'survival' && !!MODES[d].survivalForced) || (id === 'noFormula' && !!MODES[d].formulasLocked) || (id === 'noSanity' && !MODES[d].sanity);

export const challengeBonus = (s: Pick<GameState, 'settings'>) =>
  1 + 0.05 * effectiveChallenges(s.settings).length;

export function effectiveChallenges(settings: GameState['settings']) {
  return [...new Set(settings.challenges ?? [])].filter(c => CHALLENGE_IDS.includes(c) && !challengeRedundant(settings.difficulty, c));
}

/** Data-fitting restrictions do not disable vehicle control or arithmetic. */
export const automaticFitsAllowed = (s: Pick<GameState, 'settings'>) => !hasChallenge(s, 'handFit');

/** Telescope seeing multiplier for this night (bad-seeing season, or a real bad night in the hard modes). */
export function seeingFactor(s: Pick<GameState, 'settings' | 'seed'>, t: number) {
  const night = Math.floor(t / DAY);
  const base = hasChallenge(s, 'seeing') ? 3 : 1;
  // Real nights vary: in the harder modes some nights the air is rough (anomalies, §12.2).
  const rough = unitHash(s.seed, night, 0x5ee) < ANOMALIES[s.settings.difficulty].rough ? 2.2 : 1;
  return base * rough;
}
