import { Icon } from './common/Icon';
import { ViewLabel } from './common/ViewLabel';
import { Adventures } from './Adventures';
import { AttitudeGuide } from './common/AttitudeGuide';
import { RadiusFieldNotes } from './common/RadiusCrossCheck';
import { SchoolLogbook } from './SchoolRewards';
import { useEffect, useState } from 'react';
import type { Difficulty } from '../engine/types';
import { MODES, MODE_ORDER } from '../game/modes';
import { useGame } from '../game/store';
import { EXERCISES, TRAINING_GROUPS, recommendedTraining, recordTraining, type TrainingGroup } from '../game/training';
import { LESSONS, lessonNeedsPractice, type LessonId } from './tutorial/lessons';
import { LessonModal } from './tutorial/Tutorial';
import { startSchoolExercise } from './tutorial/schoolPractice';
import { startFlightPractice } from './common/flightPractice';
import { Modal } from './common/widgets';
import { clock } from '../game/clock';
import { ESTIMATION_DRILLS, type EstimationId } from '../game/estimation';
import { EstimationWorkshop } from './tutorial/EstimationWorkshop';

export function FlightSchool({ onClose, recommendedChapter }: { onClose: () => void; recommendedChapter?: number }) {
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
  const [estimation, setEstimation] = useState<EstimationId | null>(null);
  const recommended = recommendedChapter ? recommendedTraining(recommendedChapter) : [];
  const recommendedActivity = recommended.find(id => s.training?.[id]?.status !== 'completed') ?? recommended[0];
  const featuredLesson = recommendedActivity?.startsWith('lesson:') ? recommendedActivity.slice(7) as LessonId : null;
  const featured = EXERCISES.find(exercise => `exercise:${exercise.id}` === recommendedActivity) ?? EXERCISES.find(exercise => exercise.id === 'gravity')!;
  const featuredTitle = featuredLesson ? LESSONS[featuredLesson].title : featured.title;
  const startFeatured = () => featuredLesson ? setLesson(featuredLesson) : startSchoolExercise(featured.id, Math.floor(Math.random() * 2147483647));
  const query = search.trim().toLocaleLowerCase();
  const matches = (title: string) => !query || title.toLocaleLowerCase().includes(query);
  const groups = TRAINING_GROUPS.filter((g) => (group === 'all' || group === g.id) && (
    g.lessons.some((id) => matches(LESSONS[id].title)) || EXERCISES.some((m) => m.group === g.id && matches(m.title)) ||
    (g.id === 'ascent' && matches('Practice ascent')) || (g.id === 'landing' && matches('Practice entry and landing')) ||
    (g.id === 'predictions' && ESTIMATION_DRILLS.some((drill) => matches(drill.title)))
  ));

  const card = (id: string, title: string, description: string, action: () => void, kind: string) => {
    if (!matches(title)) return null;
    const progress = s.training?.[id];
    const viewed = id.startsWith('lesson:') && s.tutorial.lessons.includes(id.slice(7));
    const status = progress?.status === 'completed' ? `Completed${progress.assisted ? ' with help' : ''}` : progress?.status === 'skipped' ? 'Skipped for now' : progress?.status === 'started' || viewed ? id.startsWith('lesson:') ? 'Viewed · not completed' : 'Started' : 'Not started';
    return <article className="school-card panel panel-pad stack" key={id} data-training={id}>
      <div className="row between"><span className="meter-label">{kind}</span>{recommended.includes(id) && <span className="chip">Recommended</span>}</div>
      <h3>{title}</h3><div className="muted" style={{ fontSize: 13 }}>{description}</div>
      <span className={progress?.status === 'completed' ? 'green' : 'faint'} style={{ fontSize: 12 }}>{status}</span>
      <div className="row">
        <button className="btn small primary" onClick={action} aria-label={id.startsWith('flight:') ? title : undefined}>{progress?.status === 'completed' ? 'Repeat' : 'Open'} · {title}</button>
        {id.startsWith('exercise:') && <button className="btn small" onClick={() => startSchoolExercise(id.slice(9) as typeof EXERCISES[number]['id'], Math.floor(Math.random() * 2147483647))}>New system</button>}
        {progress?.status !== 'completed' && <button className="btn small ghost" onClick={() => recordTraining(id, 'skipped')}>Skip for now</button>}
      </div>
    </article>;
  };
  return <>
    {adventures&&<Adventures onClose={()=>setAdventures(false)}/>}
    <Modal onClose={onClose}>
      <div className="school-library" role="region" aria-label="Flight School library">
        <h2>Flight School</h2>
        <p className="school-intro muted">Hands-on, unscored practice. Your expedition is preserved. Every skill is available now.</p>
        <section className="school-start" aria-label="Start a hands-on activity">
          <div className="school-start-heading"><Icon name={featuredLesson || featured.group !== 'instruments' ? 'compass' : 'pendulum'} size={26}/><div><span className="eyebrow">Try it yourself</span><h3>{featuredTitle}</h3></div><ViewLabel kind="teaching"/></div>
          <p>{featuredLesson ? lessonNeedsPractice(featuredLesson) ? 'Operate the controls and make the requested observation. Your expedition is preserved.' : 'Explore an interactive explanation. Your expedition is preserved.' : featured.description}</p>
          <div className="row school-start-actions"><button className="btn primary" onClick={startFeatured}>Try this activity <Icon name="right" size={16}/></button><button className="btn" onClick={() => startFlightPractice('landing', difficulty)}>Try a landing</button></div>
        </section>
        {recommendedChapter && <div className="callout tip">Recommended for chapter {recommendedChapter}. You can jump into the campaign at any time.</div>}
        <div className="school-filters">
          <label className="field">Skill group<select className="input" value={group} onChange={(e) => setGroup(e.target.value as typeof group)}>
            <option value="all">All skills</option>{TRAINING_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select></label>
          <label className="field">Find a module<input className="input" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pendulum, parallax, flight…" /></label>
        </div>
        {groups.some((g) => g.id === 'ascent' || g.id === 'landing') && <label className="field" style={{ margin: '12px 0' }}>Practice handling · flight drills
          <select className="input" aria-label="Practice handling" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
            {MODE_ORDER.map((id) => <option key={id} value={id}>{MODES[id].name}{MODES[id].landingAssist ? ' · landing stabilization' : ' · manual handling'}</option>)}
          </select>
        </label>}
        {groups.length === 0 && <p className="muted" role="status">No modules match. Try another search or skill group.</p>}
        <div className="school-module-heading"><h3>Choose a skill</h3><span className="muted">Explore in any order</span></div>
        {groups.map((g) => <section key={g.id} className="school-group" aria-label={g.title}>
          <h3>{g.title}</h3>
          <div className="school-grid">
            {EXERCISES.filter((m) => m.group === g.id).map((m) => card(`exercise:${m.id}`, m.title, m.description, () => startSchoolExercise(m.id), 'Guided exercise'))}
            {g.lessons.map((id) => card(`lesson:${id}`, LESSONS[id].title, lessonNeedsPractice(id) ? 'Hands-on activity. Make the requested observation or trial to enable “Got it”. Close and return any time.' : 'Interactive explanation. Explore its controls; “Got it” records finishing, not an exam.', () => setLesson(id), 'Interactive lesson'))}
            {g.id === 'predictions' && ESTIMATION_DRILLS.map((drill) => card(`estimate:${drill.id}`, drill.title, drill.description, () => { recordTraining(`estimate:${drill.id}`, 'started'); setEstimation(drill.id); }, 'Estimation exercise'))}
            {g.id === 'ascent' && card('flight:ascent', 'Practice ascent', 'Control pitch and thrust, reach parking orbit and inspect your fuel use.', () => startFlightPractice('ascent', difficulty), 'Flight drill')}
            {g.id === 'landing' && card('flight:landing', 'Practice entry and landing', 'Fly the entry corridor, deploy a parachute and control the touchdown.', () => startFlightPractice('landing', difficulty), 'Flight drill')}
          </div>
        </section>)}
        <section className="school-reference" aria-label="Practice reference and records"><h3>Reference & records</h3><p className="muted">Optional explanations, control preferences and the work you have kept.</p>
        <details className="panel panel-pad"><summary>Put the skills together · nine crew adventures</summary><p>Drive a rescue route, stabilize a solar supply, make a photographic observation, land or rendezvous. You use the controls yourself; pause and slower practice are always available.</p><p>Handling records measure touchdown speed and pad error, ascent Δv and peak pressure, burn-vector error, tow alignment and rover impacts. Gold is a local handling target, not proof that the scientific model is correct. Assistance is recorded separately; repeats add no campaign points.</p><p>Your Atlas keeps field work and calibration separately. A one-sigma interval has about 68% coverage under a suitable normal model, not in every small sample. Related measurements share errors, so the profile weights distinct systems equally and shows a conservative uncertainty band.</p><button className="btn" onClick={()=>setAdventures(true)}>Open the crew’s field book</button></details>
        <details className="panel panel-pad"><summary>Find controls that feel comfortable</summary><p>Open Access (or press F2) before a drill. Try larger targets, fine telescope pointing, tap-to-hold steering and optional swing counting. These change how you operate the tools, not the difficulty’s scientific rules.</p><p>In the pendulum exercise, place the ruler hairline with its number field, release the bob, and start the watch at an endpoint. Watch the automatic counter complete a full there-and-back cycle. Stop at the same endpoint; partial cycles are excluded. You still need a measured length, careful endpoints and an honest uncertainty.</p><p>For slow practice, choose ½× pace. The bob, watch and expedition clock slow together; the seconds displayed are experiment seconds. Normal scored expeditions keep 1× timing. Counting automation and slow trials appear in the Journal, while equivalent keyboard and touch controls carry no flight-score penalty.</p><p>Try a short rover drive using tap-to-hold: tap a direction, then tap it again to stop applying power. Opposite directions release each other. Pausing or leaving the window releases held inputs. During flight, Cut stops thrust immediately.</p><button className="btn" onClick={() => window.dispatchEvent(new Event('stranded-access'))}>Set up my controls</button></details>
        <details className="panel panel-pad"><summary>Understand landing: nose direction, speed and view controls</summary><AttitudeGuide descent/><p>Altitude is height above the ground beneath you. Falling/climbing is vertical speed; drifting is signed sideways speed. Tilt is the nose angle from upright. Use all four together: low falling speed alone does not make a sideways landing safe.</p><p>Dynamic pressure measures atmospheric loading. “Chute envelope” tells you whether deploying the parachute is allowed at the current pressure. The descent tank is separate from your later launch fuel.</p><p>Landing view changes the camera zoom, flag and lights. Scan terrain compares possible sites. Neither tool flies the ship.</p><button className="btn" onClick={()=>startFlightPractice('landing',difficulty)}>Try the landing controls</button></details>
      <SchoolLogbook />
        <RadiusFieldNotes />
<p className="muted">“Completed” records finishing an activity, with help labeled. It is not an exam or a requirement to play.</p></section>
      </div>
    </Modal>
    {lesson && <LessonModal key={lesson} id={lesson} onClose={() => setLesson(null)} />}
    {estimation && <EstimationWorkshop key={estimation} id={estimation} onClose={() => setEstimation(null)} />}
  </>;
}
