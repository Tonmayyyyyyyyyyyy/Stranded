import type { GameState } from './store';

/** Progress follows the player's saved observations, never hidden gravity or elapsed wall time. */
export function discoveryProgress(s: Pick<GameState, 'readings' | 'predictions'>) {
  const baseline = s.readings.find(r => r.kept && r.key === 'g' && r.pendulum?.technique?.source === 'manual' && r.pendulum.technique.releaseId && Number.isFinite(r.value) && r.value > 0 && r.pendulum.length > 0 && r.pendulum.period > 0);
  const trial = s.predictions.filter(p => p.kind === 'pendulum' && p.fieldTrial).at(-1);
  return { baseline, trial, stage: trial?.result ? 'reflect' : trial ? 'test' : baseline ? 'predict' : 'measure' } as const;
}
export const EXPERIENCE_INTERESTS = ['New to the instruments','Exploration','Scientific challenge','Quiet stargazing','Flying','Driving and logistics','Crew and story','Building a collection','Playing with friends','Teaching or club','A short return visit'] as const;
