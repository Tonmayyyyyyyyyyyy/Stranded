import { Icon } from './common/Icon';
import { Adventures } from './Adventures';
import { RadiusFieldNotes } from './common/RadiusCrossCheck';
import { SchoolLogbook } from './SchoolRewards';
import { useEffect, useState } from 'react';
import type { Difficulty } from '../engine/types';
import { MODES, MODE_ORDER } from '../game/modes';
import { useGame } from '../game/store';
import { EXERCISES, TRAINING_GROUPS, recommendedTraining, recordTraining, type TrainingGroup } from '../game/training';
import { LESSONS, lessonNeedsPractice, type LessonId } from './tutorial/lessons';
import { CrashCourse } from './CrashCourse';
import { LessonModal } from './tutorial/Tutorial';
import { startSchoolExercise } from './tutorial/schoolPractice';
import { startFlightPractice } from './common/flightPractice';
import { Modal } from './common/widgets';
import { clock } from '../game/clock';
import { ESTIMATION_DRILLS, type EstimationId } from '../game/estimation';
import { EstimationWorkshop } from './tutorial/EstimationWorkshop';

const SHORT_GROUP: Record<string, string> = { instruments: 'Instruments', predictions: 'Uncertainty', navigation: 'Navigation', ascent: 'Ascent', advanced: 'Advanced' };

export function FlightSchool({ onClose, recommendedChapter, initialCrash }: { onClose: () => void; recommendedChapter?: number; initialCrash?: boolean }) {
  const s = useGame();
  useEffect(() => {
    const runId = useGame.getState().runId;
    const wasPaused = clock.paused;
    clock.paused = true; clock.emit();
    return () => { if (useGame.getState().runId === runId) { clock.paused = wasPaused; clock.emit(); } };
  }, []);
  const [adventures,setAdventures]=useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>(s.settings.difficulty);
  const [group, setGroup] = useState<TrainingGroup | 'all'>('all');
  const [search, setSearch] = useState('');
  const [lesson, setLesson] = useState<LessonId | null>(null);
  const [crash, setCrash] = useState(!!initialCrash);
  const [estimation, setEstimation] = useState<EstimationId | null>(null);
  const recommended = recommendedChapter ? recommendedTraining(recommendedChapter) : [];
  const recommendedActivity = recommended.find(id => s.training?.[id]?.status !== 'completed') ?? recommended[0];
  const featuredLesson = recommendedActivity?.startsWith('lesson:') ? recommendedActivity.slice(7) as LessonId : null;
  const featured = EXERCISES.find(exercise => `exercise:${exercise.id}` === recommendedActivity) ?? EXERCISES.find(exercise => exercise.id === 'gravity')!;
  const featuredTitle = featuredLesson ? LESSONS[featuredLesson].title : featured.title;
  const startFeatured = () => featuredLesson ? setLesson(featuredLesson) : startSchoolExercise(featured.id, Math.floor(Math.random() * 2147483647));
  const query = search.trim().toLocaleLowerCase();
  const matches = (title: string) => !query || title.toLocaleLowerCase().includes(query);
  const groups = TRAINING_GROUPS.filter((g) => g.id !== 'landing' && (group === 'all' || group === g.id) && (
    g.lessons.some((id) => matches(LESSONS[id].title)) || EXERCISES.some((m) => m.group === g.id && matches(m.title)) ||
    (g.id === 'ascent' && matches('Practice ascent')) ||
    (g.id === 'predictions' && ESTIMATION_DRILLS.some((drill) => matches(drill.title)))
  ));

  const card = (id: string, title: string, description: string, action: () => void, kind: string) => {
    if (!matches(title)) return null;
    const done = s.training?.[id]?.status === 'completed';
    return <article className={`school-card panel panel-pad${done ? ' done' : ''}`} key={id} data-training={id}>
      <div className="row between school-card-top"><span className="meter-label">{kind}</span>{done ? <span className="school-stamp" aria-label="Done">✓ Done</span> : recommended.includes(id) && <span className="chip">For now</span>}</div>
      <h3>{title}</h3>{description && <p className="muted">{description}</p>}
      <button className="btn small primary" onClick={action} aria-label={`${done ? 'Again' : 'Start'} · ${title}`}>{done ? 'Again' : 'Start'}</button>
    </article>;
  };
  return <>
    {adventures&&<Adventures onClose={()=>setAdventures(false)}/>}
    <Modal onClose={onClose} access={false} className="school-modal">
      {crash ? <CrashCourse onClose={() => setCrash(false)} onFinish={onClose} finishLabel={s.phase === 'title' ? 'Back to the start screen' : 'Back to the mission'} onLesson={setLesson} /> : <div className="school-library" role="region" aria-label="Flight School library">
        <h2>Flight School</h2>
        <p className="school-intro muted">Practise anything. No score. Your game stays saved.</p>
        <button className="school-crash" onClick={() => setCrash(true)}><span className="eyebrow">New to astronomy?</span><b>Crash course</b><span className="muted">The whole game in 5 minutes, in plain words.</span><Icon name="right" size={18}/></button>
        <section className="school-start" aria-label="Start a hands-on activity">
          <div className="school-start-heading"><Icon name={featuredLesson || featured.group !== 'instruments' ? 'compass' : 'pendulum'} size={26}/><div><span className="eyebrow">Start here</span><h3>{featuredTitle}</h3>{!featuredLesson && <p>{featured.description}</p>}</div></div>
          <button className="btn primary" onClick={startFeatured}>Start <Icon name="right" size={16}/></button>
        </section>
        <div className="school-filters">
          <div className="school-chips" role="group" aria-label="Skill group">
            <button className={`btn small ${group === 'all' ? 'primary' : ''}`} aria-pressed={group === 'all'} onClick={() => setGroup('all')}>All</button>
            {TRAINING_GROUPS.filter((g) => g.id !== 'landing').map((g) => <button key={g.id} className={`btn small ${group === g.id ? 'primary' : ''}`} aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{SHORT_GROUP[g.id] ?? g.title}</button>)}
          </div>
          <input className="input school-search" type="search" aria-label="Search lessons" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" />
        </div>
        {groups.length === 0 && <p className="muted" role="status">Nothing matches.</p>}
        {groups.map((g) => <section key={g.id} className="school-group" aria-label={g.title}>
          <h3>{SHORT_GROUP[g.id] ?? g.title}</h3>
          {g.id === 'ascent' && <label className="field school-handling">Handling<select className="input" aria-label="Practice handling" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
            {MODE_ORDER.map((id) => <option key={id} value={id}>{MODES[id].name}</option>)}
          </select></label>}
          <div className="school-grid">
            {EXERCISES.filter((m) => m.group === g.id).map((m) => card(`exercise:${m.id}`, m.title, m.description, () => startSchoolExercise(m.id), 'Exercise'))}
            {g.lessons.map((id) => card(`lesson:${id}`, LESSONS[id].title, '', () => setLesson(id), lessonNeedsPractice(id) ? 'Hands-on' : 'Explainer'))}
            {g.id === 'predictions' && ESTIMATION_DRILLS.map((drill) => card(`estimate:${drill.id}`, drill.title, drill.description, () => { recordTraining(`estimate:${drill.id}`, 'started'); setEstimation(drill.id); }, 'Estimate'))}
            {g.id === 'ascent' && card('flight:ascent', 'Practice ascent', 'Fly to orbit and see the fuel you used.', () => startFlightPractice('ascent', difficulty), 'Flight')}
          </div>
        </section>)}
        <details className="school-more"><summary>More</summary><div className="stack">
          <div className="row surface-wrap"><button className="btn small" onClick={()=>setAdventures(true)}>Crew adventures</button><button className="btn small" onClick={() => window.dispatchEvent(new Event('stranded-access'))}>Controls & access</button></div>
          <SchoolLogbook />
          <RadiusFieldNotes />
          <details className="school-fine"><summary>How records work</summary><p className="muted">Done means you finished it. Help you used is noted. Nothing here is scored or needed to play.</p></details>
        </div></details>
      </div>}
    </Modal>
    {lesson && <LessonModal key={lesson} id={lesson} onClose={() => setLesson(null)} />}
    {estimation && <EstimationWorkshop key={estimation} id={estimation} onClose={() => setEstimation(null)} />}
  </>;
}
