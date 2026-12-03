import { LessonArtifactContext } from './lessonArtifact';
import type { DiscoveryArtifact } from '../../game/schoolRewards';
import { SchoolProgress } from '../SchoolRewards';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { sfx } from '../../game/audio';
import { anchors, exitTutorial } from '../../game/tutorial';
import { clock, setWarp } from '../../game/clock';
import { useGame } from '../../game/store';
import { LESSONS, lessonNeedsPractice, type LessonId } from './lessons';
import { STEPS, type TutStep } from './steps';
import { recordTraining } from '../../game/training';
import { finishSchoolExercise, schoolExerciseComplete } from './schoolPractice';
import { leaveFlightPractice } from '../common/flightPractice';
import { Modal } from '../common/widgets';
import { holdPresentation } from '../../game/presentationPause';
import { LessonCanvasContext } from '../common/CanvasView';
import { localSolarHours } from '../../game/time';
import { currentWorld } from '../../game/sim';
import { hasRecordedRetrogradeLoop } from '../../game/observedMotion';

/** Render **bold** markup. */
export function rich(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : <Fragment key={i}>{part}</Fragment>));
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

let lastScroll = 0;

/** Find the on-screen box of a step's target (first visible match), scrolling it into view if needed. */
function targetBox(target: string | undefined, follow = true): Box | null {
  if (!target) return null;
  for (const id of target.split(' ')) {
    if (id.startsWith('anchor:')) {
      const a = anchors.get(id.slice(7));
      if (a && performance.now() - a.at < 600) return { x: a.x - 22, y: a.y - 22, w: 44, h: 44 };
      continue;
    }
    const els = document.querySelectorAll<HTMLElement>(`[data-tut~="${id}"]`);
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (el.classList.contains('hotspot')) el.setAttribute('data-training-focus', 'true');
      // Keep the target clear of the HUD (top) and the nav bar (bottom).
      const navTop = document.querySelector('nav.nav')?.getBoundingClientRect().top ?? window.innerHeight;
      const hidden = r.top > navTop - 12 || r.bottom < 70 || (r.bottom > navTop && r.height < navTop * 0.5);
      if (follow && hidden && performance.now() - lastScroll > 800) {
        lastScroll = performance.now();
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      if (r.bottom > 0 && r.top < window.innerHeight) return { x: r.left, y: r.top, w: r.width, h: r.height };
    }
  }
  return null;
}

export function LessonModal({ id, onClose }: { id: LessonId; onClose: () => void }) {
  const L = LESSONS[id];
  const artifact = useRef<DiscoveryArtifact | undefined>(undefined);
  const attempt = useMemo(() => `${id}:${Date.now()}`, [id]);
  const requiresPractice = lessonNeedsPractice(id);
  const [practiceComplete, setPracticeComplete] = useState(false);
  const canvasOwner = useMemo(() => ({}), [id]);
  const registerArtifact = useCallback((value?: DiscoveryArtifact) => {
    artifact.current = value ? { ...value, attempt } : undefined;
    if (requiresPractice) setPracticeComplete(!!value);
  }, [requiresPractice, attempt]);
  useEffect(() => {
    const release = holdPresentation(canvasOwner);
    const wasPaused = clock.paused;
    const runId = useGame.getState().runId;
    clock.paused = true;
    clock.emit();
    const s = useGame.getState();
    if (!s.tutorial.lessons.includes(id)) useGame.setState({ tutorial: { ...s.tutorial, lessons: [...s.tutorial.lessons, id] } });
    recordTraining(`lesson:${id}`, 'started');
    return () => { release(); if (useGame.getState().runId === runId) { clock.paused = wasPaused; clock.emit(); } };
  }, [id, canvasOwner]);
  return <Modal className="lesson-modal" backdropClassName="lesson-back" closeLabel="Close lesson" onClose={onClose} label={L.title}>
        <div className="row between" style={{ marginBottom: 6 }}>
          <span className="chip">
            {L.icon} Interactive lesson
          </span>
        </div>
        {requiresPractice && <p className="callout tip">Try the activity below. “Got it” becomes available after you make the required observation or complete its trial. You can close the lesson and return later.</p>}
        <LessonCanvasContext.Provider value={canvasOwner}><LessonArtifactContext.Provider value={registerArtifact}><L.C /></LessonArtifactContext.Provider></LessonCanvasContext.Provider>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="btn primary" disabled={requiresPractice && !practiceComplete} onClick={() => { recordTraining(`lesson:${id}`, 'completed', false, artifact.current); onClose(); }}>
            Got it
          </button>
        </div>
    </Modal>;
}

export function Tutorial() {
  const s = useGame();
  const idx = Math.min(s.tutorial.step, STEPS.length - 1);
  const session = s.schoolSession;
  const originalStep = STEPS[idx];
  const observationGuide = !!session && (['year', 'opposition', 'synodic', 'distance', 'size', 'moon', 'shadows'].includes(session.id) || (session.id === 'basic' && ['Year', 'Opposition', 'Synodic', 'Distance', 'Size', 'Moon'].includes(originalStep.chapter)));
  const predictionKind = session?.id === 'estimate-pendulum' ? 'pendulum' : session?.id === 'estimate-star' ? 'star' : null;
  const step: TutStep = predictionKind ? {
    ...originalStep, title: predictionKind === 'pendulum' ? 'Predict a measured swing' : 'Predict from your star logs',
    target: `training-prediction-${predictionKind}`, screen: predictionKind === 'pendulum' ? 'pendulum' : 'observatory', dim: false, compact: true,
    body: [predictionKind === 'pendulum' ? 'Keep a baseline period using the rig. Measure a different string length, commit your prediction and range, then time and keep a new reading to compare.' : 'Open the Year tab and log the star at two different dusks. Commit a position and range about two weeks ahead, then advance to the target time and log again.'],
    done: (state) => state.readingPredictions[predictionKind]?.comparison !== undefined,
    doIt: undefined, action: undefined, warn: undefined, lesson: undefined,
  } : observationGuide ? { ...originalStep, dim: false, followTarget: false, compact: true } : originalStep;
  const first = session?.start ?? 0;
  const last = session?.end ?? STEPS.findIndex((item) => item.id === 'graduate');
  const [box, setBox] = useState<Box | null>(null);
  const [lesson, setLesson] = useState<LessonId | null>(null);
  const [mini, setMini] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{if(card.current){card.current.scrollTop=0;const body=card.current.querySelector<HTMLElement>('.tut-scroll-content');if(body)body.scrollTop=0;const h=card.current.querySelector<HTMLElement>('h3');if(h){h.tabIndex=-1;h.focus({preventScroll:true});}}},[idx]);
  const [extra, setExtra] = useState<'warn' | 'tip' | null>(null);
  const done = step.done ? step.done(s) : false;
  const goalSteps = STEPS.slice(first, last + 1).filter((item) => item.done);
  const goalIds = new Set(goalSteps.map((item) => item.id));
  const goalsComplete = predictionKind ? Number(done) : new Set([...(session?.completedSteps ?? []).filter((id) => goalIds.has(id)), ...(done && step.done ? [step.id] : [])]).size;
  const advancing = useRef<number | null>(null);

  const goStep = (i: number) => {
    const next = Math.max(first, Math.min(last, i));
    const current = useGame.getState();
    const completedSteps = current.schoolSession && (!step.done || step.done(current))
      ? [...new Set([...current.schoolSession.completedSteps, step.id])] : current.schoolSession?.completedSteps;
    useGame.setState({ tutorial: { ...current.tutorial, step: next, note: undefined }, ...(current.schoolSession ? { schoolSession: { ...current.schoolSession, completedSteps: completedSteps! } } : {}) });
  };

  // Track the target box every frame (things move: canvases, scrolling panels).
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const b = targetBox(step.target, step.followTarget !== false);
      setBox((prev) => (prev && b && Math.abs(prev.x - b.x) < 0.5 && Math.abs(prev.y - b.y) < 0.5 && prev.w === b.w && prev.h === b.h ? prev : b));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [step.target]);

  useEffect(() => () => {
    document.querySelectorAll('.hotspot[data-training-focus]').forEach((el) => el.removeAttribute('data-training-focus'));
  }, [step.target]);

  // Step entry: run its hook, calm the clock and open its lesson.
  useEffect(() => {
    step.onEnter?.();
    if (clock.warpIndex > 3 && clock.stopAt === Infinity) setWarp(3);
    setMini(false);
    setExtra(null);
    if (step.autoLesson && step.lesson) setLesson(step.lesson);
    // Scroll the target into view if it lives in a scrolling side panel.
    setTimeout(() => {
      const id = step.target?.split(' ')[0];
      if (step.followTarget !== false && id && !id.startsWith('anchor:')) document.querySelector(`[data-tut~="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 250);
  }, [idx]); // eslint-disable-line react-hooks/exhaustive-deps

  // Completed steps advance by themselves after a short celebration.
  useEffect(() => {
    if (!done || !step.done) return;
    sfx('good');
    if (step.noAuto) return;
    advancing.current = window.setTimeout(() => goStep(idx + 1), 1100);
    return () => {
      if (advancing.current) clearTimeout(advancing.current);
    };
  }, [done, idx]); // eslint-disable-line react-hooks/exhaustive-deps

  if (s.phase === 'intro' || s.phase === 'title' || s.phase === 'prologue') return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const phone = vw <= 860;
  const pad = 6;
  const ring = box && { left: box.x - pad, top: box.y - pad, width: box.w + 2 * pad, height: box.h + 2 * pad };
  const dim = step.dim ?? true;

  // Arrow on the side of the target with the most room.
  let arrow: { left: number; top: number; dir: 'down' | 'up' | 'left' | 'right'; ch: string } | null = null;
  if (box) {
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    if (box.y > 90) arrow = { left: cx - 15, top: box.y - pad - 40, dir: 'down', ch: '▼' };
    else if (box.y + box.h < vh - 120) arrow = { left: cx - 15, top: box.y + box.h + pad + 4, dir: 'up', ch: '▲' };
    else if (box.x > 60) arrow = { left: box.x - pad - 38, top: cy - 18, dir: 'right', ch: '▶' };
    else arrow = { left: box.x + box.w + pad + 6, top: cy - 18, dir: 'left', ch: '◀' };
  }

  // Card placement: away from the target.
  const cardStyle: React.CSSProperties = {};
  const targetLow = box ? box.y + box.h / 2 > vh * 0.5 : false;
  const targetRight = box ? box.x + box.w / 2 > vw * 0.5 : true;
  if (!box && s.phase === 'flight') {
    // Keep clear of ECHO's flight panel (top on phones, bottom on desktop).
    if (phone) cardStyle.bottom = 'calc(12px + var(--safe-bottom))';
    else {
      cardStyle.top = 'calc(12px + var(--safe-top))';
      cardStyle.left = 16;
    }
  } else if (!box && step.target) {
    // Target not on screen yet: stay out of the way.
    cardStyle.bottom = 'calc(84px + var(--safe-bottom))';
    if (!phone) cardStyle.left = 16;
  } else if (!box) {
    if (phone) cardStyle.bottom = 'calc(84px + var(--safe-bottom))';
    else {
      cardStyle.left = '50%';
      cardStyle.top = '50%';
      cardStyle.transform = 'translate(-50%, -50%)';
    }
  } else {
    if (targetLow) cardStyle.top = 'calc(var(--hud-h) + 8px + var(--safe-top))';
    else cardStyle.bottom = 'calc(84px + var(--safe-bottom))';
    if (!phone) cardStyle[targetRight ? 'left' : 'right'] = 16;
  }

  if (mini && observationGuide && phone) { cardStyle.top = 'calc(var(--hud-h) + 8px + var(--safe-top))'; cardStyle.bottom = 'auto'; }
  if (mini && originalStep.chapter === 'Size') { cardStyle.top = 'calc(var(--hud-h) + 8px + var(--safe-top))'; cardStyle.bottom = 'auto'; cardStyle.left = phone ? 8 : 16; cardStyle.right = 'auto'; cardStyle.transform = 'none'; if (!phone) cardStyle.width = 380; if (phone && vh < 500) cardStyle.width = 180; }
  if (mini && originalStep.chapter === 'Shadows' && phone && vh < 500) { cardStyle.width = 240; cardStyle.right = 8; cardStyle.left = 'auto'; cardStyle.transform = 'none'; }
  // Keep the complete swing-count dialog clear, including its Calculate button.
  if (step.id === 'pend-count' && box) {
    cardStyle.top = 'calc(var(--hud-h) + 8px + var(--safe-top))';
    cardStyle.bottom = 'auto';
    cardStyle.maxHeight = `max(72px, calc(${box.y - 16}px - var(--hud-h) - var(--safe-top)))`;
  }

  if (mini && !phone && !box) { cardStyle.left=16;cardStyle.top='calc(var(--hud-h) + 8px + var(--safe-top))';cardStyle.bottom='auto';cardStyle.transform='none'; }
  const missingTarget = step.target && !box && step.screen && s.screen !== step.screen && s.phase === 'play';
  const progress = (idx - first + 1) / (last - first + 1);
  const chapters = [...new Set(STEPS.map((x) => x.chapter))];
  const chapterNo = chapters.indexOf(step.chapter) + 1;

  const guide = (
    <>
      {ring && <div className={`tut-ring ${dim ? '' : 'soft'}`} style={ring} />}
      {arrow && (
        <div className={`tut-arrow ${arrow.dir}`} style={{ left: arrow.left, top: arrow.top }}>
          {arrow.ch}
        </div>
      )}
      <div ref={card} className={`tut-card panel ${mini ? 'mini' : ''} ${box ? '' : 'free'} ${observationGuide ? 'observation-guide' : ''}`} style={cardStyle} role="region" aria-label="Flight School guide">
        <div className="row between tut-card-header">
          <span className="meter-label" style={{ color: 'var(--amber)' }}>
            🎓 Flight School · {session ? `${idx - first + 1}/${last - first + 1}` : `${chapterNo}/${chapters.length}`} {step.chapter}
          </span>
          <span className="row" style={{ gap: 2 }}>
            <button className="btn small ghost" onClick={() => setMini(!mini)} aria-label={mini ? 'Expand' : 'Minimise'} title={mini ? 'Expand' : 'Minimise'}>
              {mini ? '▢' : '–'}
            </button>
            <button className="btn small ghost" onClick={() => setConfirmExit(true)} aria-label="Exit tutorial" title="Exit tutorial">
              ✕
            </button>
          </span>
        </div>
        <div className="tut-progress">
          <i style={{ width: `${progress * 100}%` }} />
        </div>
        <h3>
          {step.title} {done && step.done && <span className="tut-done">✓</span>}
        </h3>
        <div className="tut-scroll-content">
        <div className="body">
          {originalStep.chapter==='Radius'&&(localSolarHours(currentWorld().system,clock.t)<6||localSolarHours(currentWorld().system,clock.t)>18)&&<p className="callout tip">The hill is currently dark. Use the local solar clock to choose daylight before aiming at the horizon. Changing warp speed keeps time paused until you resume it.</p>}
          {['Opposition','Synodic period'].includes(originalStep.chapter)&&!hasRecordedRetrogradeLoop(s.track)&&<p className="callout tip">Your saved tracker sightings do not yet show forward → backward → forward motion. Leave the tracker on and collect a complete loop. If you passed one before starting the tracker, record a later loop; the observations cannot be recovered retroactively.</p>}
          {session?.id === 'basic' && (step.id === 'pend-send' || step.id === 'year-send') && <p className="school-context">Optional: try the prediction practice in this instrument’s panel before continuing. It is skippable and has no points.</p>}
          {(session && step.id === 'debrief-grade' ? ['This practice run is unscored. Inspect the fuel and measurement feedback, then finish the exercise to restore your expedition.'] : step.body).map((p, i) => (
            <p className="tut-instruction" key={i}>{rich(p)}</p>
          ))}
          {session && <SchoolProgress completed={goalsComplete} total={predictionKind ? 1 : goalSteps.length} />}
          {session && <p className="school-context">Unscored practice. Prerequisite observations may be supplied for this exercise; your expedition is preserved. Completing this guide records practice, not a skill certification.</p>}
        </div>
        {s.tutorial.note && s.tutorial.note.length > 0 && !mini && (
          <div className="callout key">
            <b>ECHO’s report</b>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              {s.tutorial.note.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}
        {phone && !mini && (step.warn || step.tip) && (
          <div className="row" style={{ gap: 6 }}>
            {step.warn && (
              <button className={`chip ${extra === 'warn' ? 'red' : ''}`} onClick={() => setExtra(extra === 'warn' ? null : 'warn')}>
                ⚠ Watch out
              </button>
            )}
            {step.tip && (
              <button className={`chip ${extra === 'tip' ? 'green' : ''}`} onClick={() => setExtra(extra === 'tip' ? null : 'tip')}>
                💡 Tip
              </button>
            )}
          </div>
        )}
        {step.warn && !mini && (!phone || extra === 'warn') && (
          <div className="callout warn">
            <b>⚠ Watch out</b>
            {rich(step.warn)}
          </div>
        )}
        {step.tip && !mini && (!phone || extra === 'tip') && (
          <div className="callout tip">
            <b>💡 Tip</b>
            {rich(step.tip)}
          </div>
        )}
        <div className="row tut-optional-actions" style={{ marginTop: 8, gap: 6 }}>
          {observationGuide && originalStep.chapter === 'Moon' && <button className="btn small" onClick={() => { const panel = document.querySelector<HTMLDetailsElement>('[aria-label="Flight School moon investigation"]'); if (panel) { panel.open = true; panel.scrollIntoView({ block: 'center' }); } setMini(true); }}>Optional moon investigation</button>}
          {observationGuide && originalStep.chapter === 'Size' && <button className="btn small" onClick={() => { document.querySelector('[aria-label="Flight School angular-size investigation"]')?.scrollIntoView({ block: 'center' }); setMini(true); }}>Size interpretation panel</button>}
          {observationGuide && originalStep.chapter === 'Distance' && <button className="btn small" onClick={() => { document.querySelector('[aria-label="Flight School parallax investigation"]')?.scrollIntoView({ block: 'center' }); setMini(true); }}>Parallax investigation panel</button>}
          {observationGuide && ['Opposition', 'Synodic'].includes(originalStep.chapter) && <button className="btn small" onClick={() => { document.querySelector('[aria-label="Flight School motion investigation"]')?.scrollIntoView({ block: 'center' }); setMini(true); }}>Motion investigation panel</button>}
          {(session?.id === 'year' || (session?.id === 'basic' && step.id.startsWith('year-'))) && <button className="btn small" onClick={() => { document.querySelector('[data-tut="year-investigation"]')?.scrollIntoView({ block: 'center' }); setMini(true); }}>Year investigation panel</button>}
          {(predictionKind || (session?.id === 'basic' && (step.id === 'pend-send' || step.id === 'year-send'))) && <button className="btn small" onClick={() => {
            const kind = predictionKind ?? (step.id === 'pend-send' ? 'pendulum' : 'star');
            document.querySelector(`[data-tut="training-prediction-${kind}"]`)?.scrollIntoView({ block: 'center' });
            setMini(true);
          }}>{predictionKind ? 'Prediction panel' : 'Optional prediction exercise'}</button>}
          {step.lesson && (
            <button className="btn small" onClick={() => setLesson(step.lesson!)}>
              {LESSONS[step.lesson].icon} Open lesson
            </button>
          )}
          {step.action && !done && (
            <button className="btn small amber" onClick={() => (step.action!.run(), sfx('click'))}>
              ⏩ {step.action.label}
            </button>
          )}
          {step.doIt && !done && (
            <button className="btn small" onClick={() => { const current = useGame.getState(); if (current.schoolSession) useGame.setState({ schoolSession: { ...current.schoolSession, assisted: true } }); step.doIt!.run(); sfx('click'); }} title="ECHO does this step for you — you learn more doing it yourself">
              🤖 {step.doIt.label ?? 'Do it for me'}
            </button>
          )}
        </div>
        </div>
        <div className="row tut-actions" style={{ marginTop: 8, gap: 6 }}>
          {missingTarget && (
            <button className="btn small amber" onClick={() => s.go(step.screen!)}>
              Take me there
            </button>
          )}
          <span className="spacer" />
          <button className="btn small ghost" disabled={idx === first} onClick={() => goStep(idx - 1)}>
            Back
          </button>
          {idx < last ? (
            <button className={`btn small ${!step.done || done ? 'primary' : ''}`} onClick={() => goStep(idx + 1)} title={step.done && !done ? 'Skip this step' : undefined}>
              {step.done && !done ? 'Skip' : 'Next'}
            </button>
          ) : (
            <button
              className="btn small primary"
              disabled={!!session && !schoolExerciseComplete(s)}
              title={session && !schoolExerciseComplete(s) ? 'Revisit skipped required steps, or use Exit tutorial to skip this exercise for now.' : undefined}
              onClick={() => {
                if (session) { finishSchoolExercise(); return; }
                exitTutorial();
                useGame.setState({ phase: 'title', outcome: null, debriefSeen: true });
              }}
            >
              {session ? 'Finish exercise' : 'Finish'}
            </button>
          )}
        </div>
      </div>
      {lesson && <LessonModal id={lesson} onClose={() => setLesson(null)} />}
      {confirmExit && (
        <Modal onClose={()=>setConfirmExit(false)}>
            <h2>Leave Flight School?</h2>
            <p className="muted">{session ? 'Your expedition will be restored. Return now to leave this exercise in progress, or explicitly skip it for now. You can repeat it from Flight School at any time.' : 'You can keep playing this system without the guide, or go back to the title screen. Lessons stay available in the Codex.'}</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn primary" onClick={() => setConfirmExit(false)}>
                Stay
              </button>
              {session ? <>
                <button className="btn" onClick={()=>{leaveFlightPractice();useGame.getState().set({schoolOpen:{}});}}>Return to library</button>
                <button className="btn" onClick={() => finishSchoolExercise(true)}>Skip exercise for now</button>
              </> : <><button className="btn" onClick={() => (exitTutorial(), setConfirmExit(false))}>
                Continue without guide
              </button>
              <button className="btn primary" onClick={() => (exitTutorial(), useGame.setState({ phase: 'title' }), setConfirmExit(false))}>
                Title screen
              </button>
              </>}
            </div>
        </Modal>
      )}
    </>
  );
  const host=s.phase==='play'?document.querySelector('[data-school-guide-slot]'):null;
  return host?createPortal(guide,host):guide;
}

export type { TutStep };
