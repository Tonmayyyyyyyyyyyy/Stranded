import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../game/store';
import type { ExerciseId } from '../../game/training';
import { startSchoolExercise } from '../tutorial/schoolPractice';

const WAIT_MS = 3 * 60_000;

/** Offers a short Flight School exercise when a player seems stuck in a real tool. */
export function PracticeNudge({ exercise, readingKey }: { exercise: ExerciseId; readingKey?: string }) {
  const s = useGame();
  const count = readingKey ? s.readings.filter((r) => r.key === readingKey).length : 0;
  const discarded = readingKey ? s.readings.filter((r) => r.key === readingKey && !r.kept).length : 0;
  const start = useRef(count);
  const [late, setLate] = useState(false);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    start.current = count; setLate(false);
    const id = window.setTimeout(() => setLate(true), WAIT_MS);
    return () => window.clearTimeout(id);
  }, [count]);
  const practising = !!s.practiceReturn || s.tutorial.active || !!s.schoolSession || s.settings.freeRoam || s.firstDiscovery;
  if (closed || practising || (!late && discarded < 2)) return null;
  return <div className="practice-nudge" role="status">
    <span>Stuck? Practise it for a minute. Your game is saved.</span>
    <button className="btn small primary" onClick={() => startSchoolExercise(exercise, Math.floor(Math.random() * 2147483647))}>Practise</button>
    <button className="btn small ghost" aria-label="Dismiss" onClick={() => setClosed(true)}>✕</button>
  </div>;
}
