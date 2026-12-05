import { Icon, type IconName } from './common/Icon';
import { ExperienceNotes } from './common/ExperienceNotes';
import { SaveButton } from './common/SaveSettings';
import { okToReplace } from './common/replaceExpedition';
import { startFirstDiscovery } from './common/FirstDiscovery';
import { measurementMethodLabel } from '../game/accessibility';
import { AccessButton } from './common/AccessButton';
import { ResumeButton } from './common/ResumeRecap';
import { presentation } from '../game/accessibility';
import { Adventures } from './Adventures';
import { readExpeditionLink } from '../game/shareExpedition';
import { canRecordPacing } from '../game/pacing';
import { PacingReportButton } from './common/PacingReport';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DAY, DEG } from '../engine/constants';
import { generateSystem } from '../engine/system';
import { starCatalog } from '../engine/sky';
import { MODES, MODE_ORDER } from '../game/modes';
import { paintSky } from '../render/paint';
import { makeLandscape } from '../render/terrain';
import { useGame, type Settings } from '../game/store';
import { dailySeed, randomSeed } from '../game/world';
import { CanvasView } from './common/CanvasView';
import { Modal, Toggle, startRun } from './common/widgets';
import { AtlasGrid, CalibrationPanel } from './Atlas';
import { CHALLENGES, CHALLENGE_IDS, challengesUnlocked, type ChallengeId, challengeRedundant } from '../game/challenges';
import { CHAPTERS, chapterOf, chapterUnlocked, expeditionChapters } from '../game/campaign';
import { LESSONS, type LessonId } from './tutorial/lessons';
import { LessonModal } from './tutorial/Tutorial';
import { AudioSettings } from './common/AudioSettings';

import { ArchiveButton } from './tools/ArchiveButton';

const challengeIcon: Record<ChallengeId, IconName> = { stopwatch:'clock', seeing:'telescope', rover:'rover', noFormula:'book', survival:'warning', handFit:'sheet', noSanity:'warning', shortAir:'clock' };

export function Title() {
  const s = useGame();
  const [adventures,setAdventures]=useState(false);
  const [shared,setShared]=useState(()=>readExpeditionLink(location.search));
  const [setup, setSetup] = useState(false);
  const [how, setHow] = useState(false);
  const [atlas, setAtlas] = useState(false);
  const [campaign, setCampaign] = useState(false);
  const [startingJourney, setStartingJourney] = useState(false);
  const [roam, setRoam] = useState(false);
  const [settings, setSettings] = useState<Settings>({ ...s.settings, ...(!s.runId ? { difficulty: 'cadet', formulas: true, survival: false } as const : {}), pacingStudy: false });
  useEffect(() => setSettings(p => ({ ...p, sound: s.settings.sound, musicVolume: s.settings.musicVolume, effectsVolume: s.settings.effectsVolume })), [s.settings.sound, s.settings.musicVolume, s.settings.effectsVolume]);
  const [seedText, setSeedText] = useState('');
  const [expeditionChapter, setExpeditionChapter] = useState(1);
  const demo = useMemo(() => {
    const sys = generateSystem(20251, 'navigator');
    return { sys, cat: starCatalog(sys.seed), land: makeLandscape(sys.seed, sys.hillHeight) };
  }, []);
  const tRef = useRef(0);
  // A run is over once its debrief has been seen (it shows the true values).
  const canContinue = s.savedT > 0 && !s.debriefSeen;
  const inTutorial = s.tutorial.active;

  const start = async (seed: number) => {
    if (await okToReplace()) startRun(seed, { ...settings, freeRoam: false, showTruth: false, campaignRun: false }, expeditionChapter);
  };

  return (
    <div className="screen title-screen">
      <div className="title-access row"><SaveButton/><AccessButton /></div>
      <CanvasView
        draw={({ ctx, w, h, dpr, now, dt }) => {
          // A slow dusk time-lapse over the demo system.
          if (!presentation.reducedMotion) tRef.current += dt * 900;
          const sd = demo.sys.home.siderealDay;
          const t = 40 * DAY + 0.53 * sd + (tRef.current % (sd * 0.25));
          paintSky(ctx, { az: 250 * DEG, alt: 18 * DEG, fov: (w > h ? 95 : 70) * DEG, w, h }, demo.sys, demo.cat, demo.land, t, now, dpr);
        }}
      />
      <div className="title-wrap">
        <div className="title-eyebrow">An expedition in observation & discovery</div>
        <div className="logo">STRANDED</div>
        <p className="tagline">
          Your ship fell into an unknown star system. No catalogue. No radio. Fixed fuel. Measure the system with your own hands — then plot
          a course to the blue planet before the air runs out.
        </p>
        <div className="menu">

          {canContinue && (
            <ResumeButton className="btn primary big" label={inTutorial ? 'Continue Flight School' : 'Continue'} onResume={() => useGame.setState({ phase: s.resumePhase ?? 'play' })} />
          )}
          <button className={`btn big menu-primary-route ${canContinue ? '' : 'primary'}`} onClick={() => { setStartingJourney(true); setCampaign(true); }}>Start journey</button>
          <p className="muted" style={{fontSize:12,margin:0}}>Landing → camp → your first discovery. Meet the crew and begin the journey home.</p>
          <button className="btn big school-primary-route" onClick={() => s.set({ schoolOpen: {} })}>
            Flight School <span style={{ fontWeight: 500, fontSize: 13, opacity: 0.8 }}>· guided practice</span>
          </button>
          <button className="btn big" onClick={() => { setStartingJourney(false); setCampaign(true); }}>
            Campaign
          </button>
          <button className="btn big" onClick={() => setSetup(true)}>
            Single expedition
          </button>
          <button className="btn big" onClick={() => setRoam(true)}>
            Free Roam
          </button>
          <button className="btn big" onClick={()=>setAdventures(true)}>Crew adventures · nine short journeys</button>
          <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
            <button className="btn" onClick={() => setHow(true)}>
              How to play
            </button>
            <ArchiveButton className="btn" />
            <PacingReportButton top /><ExperienceNotes />
            {s.atlas.length > 0 && (
              <button className="btn" onClick={() => setAtlas(true)}>
                <Icon name="map"/>Atlas
              </button>
            )}
          </div>
          <button className="btn" onClick={startFirstDiscovery}>Try an instrument · unscored practice</button>
        </div>
        <footer className="title-credits">
          Made by <span>Ibteeker Mahir Ishum</span> and <span>Tasdik Ahmed Tonmay</span>
        </footer>
      </div>

      {adventures&&<Adventures onClose={()=>setAdventures(false)}/>}
      {shared&&<Modal onClose={()=>setShared(null)}><h2>A shared expedition</h2><p>System {shared.identity.seed} · chapter {shared.identity.chapter} · {shared.identity.mode}. Rules {shared.identity.rules}, scoring {shared.identity.scoring}.</p><p>Modifiers: {shared.identity.challenges.join(', ')||'none'} · survival {shared.identity.survival?'on':'off'}. Sender’s assistance: {shared.identity.assisted?'assisted':'standard'}. Your assistance is recorded from your own flight.</p><p>Sender’s recorded measurement methods: {shared.identity.methods?.map(measurementMethodLabel).join(', ') || 'Standard manual methods'}. Your methods are recorded when you keep your own readings.</p><p>No numerical answers or story discoveries are included.</p>{!shared.compatible&&<p className="callout warn">This setup uses a different engine/scoring version. It cannot be reproduced by this build.</p>}{!chapterUnlocked(s,shared.identity.chapter)&&<p>Complete the preceding campaign chapters to unlock this system.</p>}{shared.identity.challenges.length>0&&!challengesUnlocked(s)&&<p>Unlock Astronomer modifiers before launching this setup.</p>}<button className="btn primary" disabled={!shared.compatible||!chapterUnlocked(s,shared.identity.chapter)||shared.identity.challenges.length>0&&!challengesUnlocked(s)} onClick={async()=>{if(await okToReplace()){startRun(shared.identity.seed,{...s.settings,difficulty:shared.identity.mode,survival:shared.identity.survival,challenges:shared.identity.challenges,freeRoam:false,showTruth:false,campaignRun:false,flightPractice:undefined},shared.identity.chapter);setShared(null);}}}>Launch this setup</button></Modal>}
      {setup && (
        <Modal onClose={() => setSetup(false)}>
          <h2>Single expedition</h2>
          <p className="muted" style={{ margin: '2px 0 8px', fontSize: 13 }}>
            One scored star system with fuel and life-support limits set by your mode. Choose random, daily or a seed.
          </p>
          <label className="field">
            System variation
            <select className="input" value={expeditionChapter} onChange={(e) => setExpeditionChapter(Number(e.target.value))}>
              {expeditionChapters(s).map((c) => (
                <option key={c.n} value={c.n}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <p className="muted" style={{ fontSize: 13 }}>
            {chapterOf(expeditionChapter).idea}
          </p>
          <p className="faint" style={{ fontSize: 12 }}>
            Complete Campaign chapters to unlock their variations here. Free Roam offers all system types for practice.
          </p>
          <ModeSettings settings={settings} setSettings={setSettings} chapter={expeditionChapter} />
          <div className="field" style={{ marginTop: 12 }}>
            <label>System seed (optional — share it so friends play the same system)</label>
            <input
              className="input"
              inputMode="numeric"
              placeholder="random"
              value={seedText}
              onChange={(e) => setSeedText(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => start(dailySeed())}>
              Daily system
            </button>
            <button className="btn primary" onClick={() => start(seedText ? Number(seedText) : randomSeed())}>
              Launch expedition
            </button>
          </div>
        </Modal>
      )}

      {roam && <FreeRoamModal onClose={() => setRoam(false)} />}
      {campaign && <CampaignModal journey={startingJourney} initialChapter={startingJourney ? 1 : undefined} settings={settings} setSettings={setSettings} onClose={() => setCampaign(false)} />}

      {atlas && (
        <Modal onClose={() => setAtlas(false)} className="atlas-modal">
          <div className="stack">
            <CalibrationPanel />
            <AtlasGrid />
          </div>
        </Modal>
      )}

      {how && (
        <Modal onClose={() => setHow(false)}>
          <h2>How to play</h2>
          <div className="stack muted" style={{ fontSize: 14 }}>
            <p style={{ margin: 0 }}>
              <b className="blue">Measure.</b> Use the pendulum, the hill, the observatory and the rover. Every tool is operated by you, so
              the errors are yours too — repeat readings and use long baselines to shrink them.
            </p>
            <p style={{ margin: 0 }}>
              <b className="blue">Record honestly.</b> Each value goes on the progress sheet with a ± error. The score rewards honest error
              bars: a tight range that misses the truth scores worse than a wide one that contains it.
            </p>
            <p style={{ margin: 0 }}>
              <b className="blue">Use time.</b> Warp time to watch the sky move — but life support runs down while you wait.
            </p>
            <p style={{ margin: 0 }}>
              <b className="blue">Launch.</b> Plan a transfer from your own numbers. ECHO flies it through the real system: bad numbers cost
              fuel on course corrections.
            </p>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            <button className="btn primary" onClick={() => setHow(false)}>
              Got it
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Mode picker plus the survival, formula and sound toggles (shared by New expedition and Campaign). */
function ModeSettings({ settings, setSettings, chapter }: { settings: Settings; setSettings: (s: Settings) => void; chapter: number }) {
  const atlas = useGame((g) => g.atlas);
  const hard = settings.difficulty === 'astronomer' || settings.difficulty === 'legend';
  const chosen = settings.challenges ?? [];
  const toggleChallenge = (id: ChallengeId) => {
    const on = !chosen.includes(id);
    const next = on ? [...chosen, id] : chosen.filter((c) => c !== id);
    setSettings({
      ...settings,
      challenges: next,
      formulas: next.includes('noFormula') ? false : settings.formulas,
      survival: next.includes('survival') ? true : settings.survival,
    });
  };
  return (
    <>
      <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
        Pick a mode. The physics is the same in all of them — only the spare fuel, spare air and help change.
      </p>
      <div className="mode-pick" role="radiogroup" aria-label="Mode">
        {MODE_ORDER.map((id, i) => (
          <button
            key={id}
            role="radio"
            tabIndex={settings.difficulty===id?0:-1}
            onKeyDown={e=>{
              if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
              e.preventDefault();const buttons=Array.from(e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[role=radio]'));
              const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)+buttons.length)%buttons.length;
              buttons[next].click();buttons[next].focus();
            }}
            aria-checked={settings.difficulty === id}
            className={`mode-chip ${settings.difficulty === id ? 'on' : ''}`}
            onClick={() =>
              setSettings({
                ...settings,
                difficulty: id,
                challenges: id === 'astronomer' || id === 'legend' ? settings.challenges : [],
                formulas: MODES[id].formulas,
                survival:
                  MODES[id].survivalForced || ((id === 'astronomer' || id === 'legend') && settings.challenges?.includes('survival'))
                    ? true
                    : MODES[settings.difficulty].survivalForced
                      ? false
                      : settings.survival,
              })
            }
          >
            <span className="mode-pips" aria-hidden>
              {MODE_ORDER.map((_, k) => (
                <i key={k} className={k <= i ? 'on' : ''} />
              ))}
            </span>
            {MODES[id].name}
          </button>
        ))}
      </div>
      {(() => {
        const m = MODES[settings.difficulty];
        return (
          <div className="mode-detail">
            <b>
              {m.name} <em>{m.tag}</em>
            </b>
            <span className="diff-for">{m.forWho}</span>
            <ul>
              {m.expect.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        );
      })()}
      {hard && challengesUnlocked({ atlas }) && (
        <div className="callout key" style={{ margin: '0 0 8px' }}>
          <b>Astronomer Challenges · +5% score each</b>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {CHALLENGE_IDS.map((id) => (
              <button
                key={id}
                className={`btn small ${chosen.includes(id) ? 'primary' : ''}`}
                disabled={challengeRedundant(settings.difficulty, id)}
                title={
                  challengeRedundant(settings.difficulty, id) ? `Already part of ${MODES[settings.difficulty].name}` : CHALLENGES[id].text
                }
                onClick={() => toggleChallenge(id)}
              >
                <Icon name={challengeIcon[id]} size={17}/>{CHALLENGES[id].name}{challengeRedundant(settings.difficulty,id) && <span className="muted"> · included</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      {hard && !challengesUnlocked({ atlas }) && (
        <div className="faint" style={{ fontSize: 12, margin: '0 0 8px' }}>
          Reach orbit once in Astronomer to unlock eight optional Astronomer Challenges.
        </div>
      )}
      <Toggle
        on={settings.survival}
        onChange={(v) =>
          !MODES[settings.difficulty].survivalForced && !chosen.includes('survival') && setSettings({ ...settings, survival: v })
        }
        disabled={!!MODES[settings.difficulty].survivalForced || chosen.includes('survival')}
        label="Survival mode"
        sub={
          MODES[settings.difficulty].survivalForced
            ? 'Always on in Legend.'
            : chosen.includes('survival') ? 'Enabled by the Survival challenge.' : 'Manage oxygen, food and power. Weather can cloud the sky. Salvage the wreck to upgrade your tools.'
        }
      />
      <Toggle
        on={settings.formulas}
        onChange={(v) =>
          !MODES[settings.difficulty].formulasLocked && !chosen.includes('noFormula') && setSettings({ ...settings, formulas: v })
        }
        disabled={!!MODES[settings.difficulty].formulasLocked || chosen.includes('noFormula')}
        label="Formula sheet"
        sub={
          MODES[settings.difficulty].formulasLocked
            ? 'Not available in Legend.'
            : chosen.includes('noFormula') ? 'Disabled by the No formula sheet challenge.' : 'Show the formula behind every step. Each mode picks a default; you can change it here or during play.'
        }
      />
      {canRecordPacing({ ...settings, freeRoam: false }, chapter) && <details className="measurement-help">
        <summary>Optional pacing playtest</summary>
        <Toggle on={!!settings.pacingStudy} onChange={(pacingStudy) => setSettings({ ...settings, pacingStudy })}
          label="Record local pacing" sub="Keep a local record of time and milestones. You can download it from the expedition menu or debrief. The game sends nothing automatically." />
      </details>}
      <AudioSettings
        settings={settings}
        onChange={(value) => {
          setSettings(value);
          // Preview audio preferences immediately without changing run rules.
          const current = useGame.getState().settings;
          useGame.setState({
            settings: { ...current, sound: value.sound, musicVolume: value.musicVolume, effectsVolume: value.effectsVolume },
          });
        }}
      />
    </>
  );
}

/** Chapters in order; each opens when the previous one is completed. Lessons are optional. */
function CampaignModal({
  journey = false,
  initialChapter,
  settings,
  setSettings,
  onClose,
}: {
  initialChapter?: number;
  journey?: boolean;
  settings: Settings;
  setSettings: (s: Settings) => void;
  onClose: () => void;
}) {
  const s = useGame();
  const [pick, setPick] = useState<number | null>(initialChapter ?? null);
  const [lesson, setLesson] = useState<LessonId | null>(null);
  const ch = pick !== null ? chapterOf(pick) : null;
  return (
    <Modal onClose={onClose}>
      {!ch ? (
        <>
          <h2>Campaign</h2>
          <p className="muted" style={{ margin: '2px 0 10px', fontSize: 13 }}>
            Follow the Halcyon’s trail home in a scored, nine-chapter journey. Each system teaches a new idea. Choose difficulty for each
            chapter; fuel and life-support pressure follow that mode.
          </p>
          <div className="stack" style={{ gap: 8 }}>
            {CHAPTERS.map((c) => {
              const open = c.ready && chapterUnlocked(s, c.n);
              const prog = s.campaign[c.n];
              const best = prog
                ? Object.entries(prog.best)
                    .map(([m, b]) => `${MODES[m as keyof typeof MODES]?.name ?? m} ${b!.grade}${b!.context?` (rules ${b!.context.split(':')[3]})`:' (legacy)'}`)
                    .join(' · ')
                : '';
              return (
                <button
                  key={c.n}
                  className={`panel panel-pad chapter-row ${open ? '' : 'locked'}`}
                  disabled={!open}
                  onClick={() => setPick(c.n)}
                >
                  <span className="chapter-n">{c.n}</span>
                  <span style={{ flex: 1, textAlign: 'left' }}>
                    <b>{c.title}</b>
                    <span className="muted" style={{ display: 'block', fontSize: 12 }}>
                      {c.ready ? c.idea : 'In development'}
                      {!open && c.ready && c.n > 1 && <span style={{display:'block',marginTop:4}}>Complete chapter {c.n - 1} to continue.</span>}
                    </span>
                    {best && (
                      <span className="faint" style={{ display: 'block', fontSize: 11 }}>
                        Setup bests: {best}
                      </span>
                    )}
                  </span>
                  <Icon name={prog?.done ? 'check' : open ? 'play' : 'lock'} size={19}/>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <button className="btn small ghost" onClick={() => setPick(null)}>
            ← Chapters
          </button>
          <div className="meter-label" style={{ marginTop: 8 }}>
            Chapter {ch.n}
          </div>
          <h2>{ch.title}</h2>
          {journey&&ch.n===1?<section className="journey-brief"><h3>Your first goal: land safely</h3><p>Steady the ship, choose a landing site and bring the crew down. Then meet them at camp and make your first gravity measurement. Each next step opens when you need it.</p><details><summary>Where this chapter leads</summary>          <div className="stack" style={{ gap: 6, margin: '6px 0 10px' }}>
            <div style={{ fontSize: 14 }}>
              <b>New idea:</b> {ch.idea}
            </div>
            <div className="muted" style={{ fontSize: 13 }}>
              <b>The catch:</b> {ch.twist}
            </div>
          </div>
</details></section>:<div className="stack" style={{ gap: 6, margin: '6px 0 10px' }}>
            <div style={{ fontSize: 14 }}>
              <b>New idea:</b> {ch.idea}
            </div>
            <div className="muted" style={{ fontSize: 13 }}>
              <b>The catch:</b> {ch.twist}
            </div>
          </div>}
          {(
            <div className="callout tip" style={{ margin: '0 0 10px' }}>
              <b>Optional training</b>
              <button className="btn small" onClick={() => s.set({ schoolOpen: { chapter: ch.n } })}>Train first · recommended modules</button>
              {journey&&ch.n===1?<details><summary>See the optional lessons</summary>              <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {ch.lessons.map((l) => (
                  <button key={l} className="btn small" onClick={() => setLesson(l)}>
                    {LESSONS[l].icon} {LESSONS[l].title}
                    {s.tutorial.lessons.includes(l) ? ' ✓' : ''}
                  </button>
                ))}
              </div>
</details>:<div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {ch.lessons.map((l) => (
                  <button key={l} className="btn small" onClick={() => setLesson(l)}>
                    {LESSONS[l].icon} {LESSONS[l].title}
                    {s.tutorial.lessons.includes(l) ? ' ✓' : ''}
                  </button>
                ))}
              </div>}
              <div className="faint" style={{ fontSize: 12, marginTop: 6 }}>
                Training is optional. Start the chapter when you’re ready; every module remains open in Flight School.
              </div>
            </div>
          )}
          {journey&&ch.n===1?<><p className="muted">Current mode: <b>{MODES[settings.difficulty].name}</b> · {settings.survival?'resource management on':'simplified supplies'}. Life support is finite; pause whenever you need time to read and practise.</p><details className="journey-settings"><summary>Difficulty, supplies and sound</summary>          <ModeSettings settings={settings} setSettings={setSettings} chapter={ch.n} />
</details></>:<ModeSettings settings={settings} setSettings={setSettings} chapter={ch.n} />}
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
            <button
              className="btn primary big"
              onClick={async () =>
                await okToReplace() && startRun(randomSeed(), { ...settings, freeRoam: false, showTruth: false, campaignRun: true }, ch.n, () => useGame.setState({ journeyDiscovery: ch.n === 1 && MODES[settings.difficulty].coaching }))
              }
            >
              Start chapter {ch.n}
            </button>
          </div>
          {lesson && <LessonModal id={lesson} onClose={() => setLesson(null)} />}
        </>
      )}
    </Modal>
  );
}

/** No deadline, no score, and every system type is open. */
function FreeRoamModal({ onClose }: { onClose: () => void }) {
  const s = useGame();
  const options = CHAPTERS.filter((c) => c.ready);
  const [ch, setCh] = useState(1);
  const [guidance, setGuidance] = useState(false);
  const [truth, setTruth] = useState(false);
  return (
    <Modal onClose={onClose}>
      <h2>Free Roam</h2>
      <p className="muted" style={{ margin: '2px 0 10px', fontSize: 13 }}>
        No deadline and no score. All the tools, the rover, the ship and the sky — measure, explore, hop around, draw your own conclusions.
        In the menu you can switch on a sandbox overlay that shows the true values.
      </p>
      <div className="field">
        <label>Kind of system</label>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {options.map((c) => (
            <button key={c.n} className={`btn small ${ch === c.n ? 'primary' : ''}`} onClick={() => setCh(c.n)}>
              {c.n}. {c.title}
            </button>
          ))}
        </div>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>
        {chapterOf(ch).idea}
      </p>
      <p className="faint" style={{ fontSize: 12 }}>
        Enter directly at camp with the tools relevant to this system available. No campaign unlocks required. Landing practice is optional
        in the expedition menu.
      </p>
      <Toggle on={guidance} onChange={setGuidance} label="ECHO guidance" sub="Optional suggestions and measurement goals." />
      <Toggle
        on={truth}
        onChange={setTruth}
        label="Sandbox: show the true values"
        sub="Reveal true values on the sheet. This sandbox is never scored."
      />
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
        <button
          className="btn primary big"
          onClick={async () =>
            await okToReplace() &&
            startRun(
              randomSeed(),
              {
                ...s.settings,
                challenges: [],
                difficulty: 'stargazer',
                survival: false,
                formulas: true,
                freeRoam: true,
                campaignRun: false,
                freeRoamGuidance: guidance,
                showTruth: truth,
              },
              ch,
            )
          }
        >
          Start exploring
        </button>
      </div>
    </Modal>
  );
}
