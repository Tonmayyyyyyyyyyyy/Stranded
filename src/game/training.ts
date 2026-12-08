import { discoveryCard, earnSchoolPatch, earnSchoolMilestone, freshSchoolRewards, type DiscoveryArtifact } from './schoolRewards';
import type { LessonId } from '../ui/tutorial/lessons';
import { useGame } from './store';
import { chapterOf } from './campaign';

export const TRAINING_GROUPS = [
  { id: 'instruments', title: 'Instruments', lessons: ['measure', 'ice-prospecting', 'energy-loops', 'pendulum', 'horizon', 'twinkle', 'year', 'parallax', 'distance-scale', 'angular', 'moon'] },
  { id: 'predictions', title: 'Predictions and uncertainty', lessons: ['estimate', 'honesty', 'propagation'] },
  { id: 'navigation', title: 'Navigation and planning', lessons: ['mass', 'retrograde', 'synodic', 'kepler', 'deltav', 'hohmann', 'cruise-navigation', 'course-correction', 'landing-latitude'] },
  { id: 'ascent', title: 'Ascent', lessons: ['max-q'] },
  { id: 'landing', title: 'Entry and landing', lessons: ['atmospheric-entry'] },
  { id: 'advanced', title: 'Advanced chapter techniques', lessons: ['mars-chemistry', 'flyby', 'refraction', 'inner', 'ellipse', 'locked', 'slingshot', 'stellar'] },
] as const satisfies readonly { id: string; title: string; lessons: readonly LessonId[] }[];
export type TrainingGroup = typeof TRAINING_GROUPS[number]['id'];

export const EXERCISES = [
  { id: 'basic', group: 'instruments', title: 'Basic Training', first: 'welcome', last: 'graduate', description: 'The whole journey, step by step.' },
  { id: 'gravity', group: 'instruments', title: 'Use the pendulum', first: 'lesson-pendulum', last: 'pend-send', description: 'Time the swings, get gravity.' },
  { id: 'shadows', group: 'instruments', title: 'Measure with two noon shadows', first: 'shadow-lesson', last: 'shadow-send', description: 'Two shadows, two places: the planet’s size.' },
  { id: 'radius', group: 'instruments', title: 'Read the horizon dip', first: 'lesson-horizon', last: 'hill-send', description: 'Climb, read the dip, get the planet’s size.' },
  { id: 'sky', group: 'instruments', title: 'Find and track a planet', first: 'lesson-twinkle', last: 'sky-moon', description: 'Spot the steady light and track it.' },
  { id: 'year', group: 'instruments', title: 'Log and fit the year', first: 'lesson-year', last: 'year-send', description: 'Watch the sky drift and find the year.' },
  { id: 'distance', group: 'instruments', title: 'Drive and measure parallax', first: 'lesson-parallax', last: 'rover-send', description: 'Two sites, one shift: the distance.' },
  { id: 'size', group: 'instruments', title: 'Use the micrometer', first: 'lesson-angular', last: 'micro-send', description: 'Measure how big a planet looks.' },
  { id: 'moon', group: 'instruments', title: 'Fit the moon’s swing', first: 'lesson-moon', last: 'moon-fit', description: 'Fit the moon’s orbit.' },
  { id: 'sheet', group: 'navigation', title: 'Use the progress sheet', first: 'lesson-mass', last: 'sheet-checks', description: 'See how your values fill the Sheet.' },
  { id: 'opposition', group: 'navigation', title: 'Mark an opposition', first: 'lesson-retro', last: 'opp-send', description: 'Find the middle of the backward loop.' },
  { id: 'synodic', group: 'navigation', title: 'Measure the synodic period', first: 'lesson-synodic', last: 'opp2-send', description: 'Time how often the planet comes back.' },
  { id: 'planning', group: 'navigation', title: 'Plan a transfer', first: 'lesson-hohmann', last: 'launch-window', description: 'Pick a launch day: time vs fuel.' },
  { id: 'estimate-pendulum', group: 'predictions', title: 'Predict a measured swing', first: 'pend-send', last: 'pend-send', description: 'Guess a swing, then time it.' },
  { id: 'estimate-star', group: 'predictions', title: 'Predict from your star logs', first: 'year-send', last: 'year-send', description: 'Guess where a star will be, then check.' },
] as const satisfies readonly { id: string; group: TrainingGroup; title: string; first: string; last: string; description: string }[];
export type ExerciseId = typeof EXERCISES[number]['id'];
export interface TrainingProgress { status: 'started' | 'completed' | 'skipped'; updated: number; assisted?: boolean }
export type TrainingHistory = Partial<Record<string, TrainingProgress>>;

/** Completion records acknowledge practice, not a test or a campaign gate. */
export function recordTraining(id: string, status: TrainingProgress['status'], assisted = false, artifact?: DiscoveryArtifact) {
  const s = useGame.getState();
  if (s.training?.[id]?.status === 'completed' && status !== 'completed') return;
  useGame.setState({ training: { ...s.training, [id]: { status, updated: Date.now(), ...(assisted ? { assisted: true } : {}) } }, ...(status === 'completed' ? { schoolRewards: earnSchoolPatch(s.schoolRewards ?? freshSchoolRewards(), discoveryCard(s, id, assisted, artifact)) } : {}) });
}

/** Recommendations are optional; all lessons and exercises remain open. */
export function recommendedTraining(chapter: number) {
  const basics = chapter === 1 ? ['lesson:measure', 'exercise:gravity', 'exercise:radius', 'lesson:estimate', 'exercise:planning', 'lesson:cruise-navigation'] : [];
  return [...basics, ...(chapter === 9 ? ['lesson:mars-chemistry'] : []), ...chapterOf(chapter).lessons.map((id) => `lesson:${id}`)];
}

export function recordSchoolMilestone(id: string, assisted = false) {
  const s = useGame.getState(), before = s.schoolRewards ?? freshSchoolRewards();
  const schoolRewards = earnSchoolMilestone(before, id, assisted);
  if (schoolRewards !== before) useGame.setState({ schoolRewards });
}
