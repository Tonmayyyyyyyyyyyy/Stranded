import { Icon } from '../common/Icon';
import '../storyVisual.css';
import { AccessButton } from '../common/AccessButton';
import { SaveButton } from '../common/SaveSettings';
import { okToReplace } from '../common/replaceExpedition';
import { HandlingSummary } from '../common/HandlingSummary';
import { identityOf, identityKey, SCORING_VERSION } from '../../game/expeditionRecord';
import { expeditionLink } from '../../game/shareExpedition';
import { expeditionRecord } from '../../game/expeditionRecords';
import { primaryScore, optionalBonus, boundedPredictionPoints, scoredInputsFor } from '../../engine/scoring';
import { CrewOutcome, Homecoming } from './CrewOutcome';
import { StoryInvestigations } from '../StoryInvestigations';
import { EvidenceBoard } from '../Crew';
import { ArrivalFirstLook } from './ArrivalFirstLook';
import { ARRIVAL_NAME } from './ArrivalRoutes';
import { norm, sub } from '../../engine/vec';
import { TransferKey, TransferMap } from './TransferMap';
import { PacingReportButton } from '../common/PacingReport';
import { ArchiveButton } from '../tools/ArchiveButton';
import { SolarSystemReference } from './SolarSystemReference';
import { BeaconEclipseWatch } from './BeaconEclipseWatch';
import { useEffect, useMemo, useRef, useState } from 'react';
import { QUANTITY_INFO, deriveAll, derivedFor, keysFor, labelFor, truthValues, type Primaries, type QuantityKey } from '../../engine/chain';
import { variantOf } from '../../engine/chapters';
import { DAY } from '../../engine/constants';
import { simulateLaunch } from '../../engine/launch';
import { bestSlingshot, modelFromPrimaries, planTransfer } from '../../engine/planner';
import { gradeRun, scoreQuantity } from '../../engine/scoring';
import { sfx } from '../../game/audio';
import { fmt, sig, toDisplay } from '../../game/format';
import { currentWorld } from '../../game/sim';
import { useGame } from '../../game/store';
import { lifeSupportEnd } from '../../game/survival';
import { dayNumber } from '../../game/time';
import { evaluateAchievements, ACHIEVEMENTS } from '../../game/achievements';
import { Modal, startRun, toast } from '../common/widgets';
import { canRewindToLaunch, rewindToLaunch } from '../../game/checkpoints';
import { countText, modeOf } from '../../game/modes';
import { predictionPoints } from '../../game/predictions';
import { nameOf, type AtlasCard } from '../../game/atlas';
import { unlockLog } from '../../game/story';
import { CHAPTERS, chapterOf, chapterUnlocked, countsForCampaign } from '../../game/campaign';
import { randomSeed } from '../../game/world';
import { CHAPTER_CODEX } from '../../game/codex';
import { ANOMALIES, affectedReadings, sharpEyePoints } from '../../game/anomalies';
import { SHARP_EYE_POLICY } from '../../game/sharpEye';
import { SharpEyeSummary } from '../common/SharpEye';
import { CHALLENGES, challengeBonus } from '../../game/challenges';
import { probeTruth } from '../../game/probeState';
import { assistedFlight } from '../../game/piloting';

const OUTCOME_TEXT: Record<string, { title: string; text: string; cls: string; echo: string }> = {
  success: {
    title: 'Safe in orbit',
    text: 'You reached the blue planet with your own numbers.',
    cls: 'green',
    echo: 'Orbit confirmed. The beacon is directly below us. Whoever set it up, they were waiting a long time for someone to measure their way here.',
  },
  flyby: {
    title: 'Flyby',
    text: 'You reached the blue planet but could not brake into orbit.',
    cls: 'amber',
    echo: 'We passed close enough to see the clouds. Then we kept going.',
  },
  lost: {
    title: 'Lost in space',
    text: 'The flown course did not reach a destination encounter within the available journey.',
    cls: 'red',
    echo: 'The encounter did not come together. I have saved the observations and the flown course. We can examine the navigation without blaming the crew for what the evidence could not resolve.',
  },
  'no-escape': {
    title: 'Could not escape',
    text: 'The burn was not enough to leave the planet.',
    cls: 'red',
    echo: 'We climbed, and the planet pulled harder than our numbers said it would. We’re coming back down.',
  },
  expired: {
    title: 'Life support exhausted',
    text: 'The expedition ran out of supplies.',
    cls: 'red',
    echo: 'Moving everyone to deep cryo on the last of the power. The beacon carries our names and observations. Rescue is uncertain; the record is preserved.',
  },
};

function outcomeMessage(kind: string, inCruise: boolean) {
  const info = OUTCOME_TEXT[kind];
  return kind === 'expired' && inCruise ? { ...info, text: 'Ship supplies ran out during the coast.' } : info;
}

/**
 * After a failed flight, modes with rewinds offer one before the debrief: the
 * debrief shows the true values, so seeing it ends the chance to rewind.
 */
export function Results() {
  const s = useGame();
  const mode = modeOf(s.settings.difficulty);
  const kind = s.foldJump ? 'success' : s.outcome?.result.outcome ?? 'expired';
  const canRewind = canRewindToLaunch();
  if (kind === 'success' && s.chapter === 9 && !s.settings.freeRoam && !s.tutorial.active && !s.narrative.events.includes('home-debrief')) return <Homecoming onDebrief={() => { const g=useGame.getState(); useGame.setState({ narrative: { ...g.narrative, events:[...g.narrative.events,'home-debrief'] } }); }} />;
  if (!canRewind) return <Debrief />;
  const info = outcomeMessage(kind, !!s.outcome?.cruise);
  const left = mode.rewinds - s.rewindsUsed;
  return (
    <div className="screen scroll" style={{ background: 'radial-gradient(ellipse at 50% 0%, #10204a 0%, #05070f 65%)' }}>
      <div style={{ maxWidth: 560, margin: '0 auto', padding: 'calc(48px + var(--safe-top)) 14px 40px' }} className="stack">
        <div className="panel panel-pad stack" style={{ textAlign: 'center' }}>
          <div className="meter-label">Flight failed · system #{s.seed}</div><div><AccessButton /></div>
          <h1 className={info.cls} style={{ fontSize: 'clamp(28px, 6vw, 42px)', margin: '4px 0' }}>
            {info.title}
          </h1>
          <div className="muted">{named(info.text)}</div>
          <CrewOutcome kind={kind} />
          <p style={{ margin: '8px 0 0', fontSize: 14 }}>
            ECHO kept the ship’s state from just before launch. You can go back to the launch planner, re-check your numbers and take more
            measurements — the clock goes back too.
          </p>
          <button className="btn primary big" onClick={() => rewindToLaunch()}>
            ⟲ Rewind to the launch planner
          </button>
          <div className="faint" style={{ fontSize: 12 }}>
            {countText(left)} rewind{left === 1 ? '' : 's'} left in {mode.name}
            {mode.rewindPenalty ? ` · costs ${mode.rewindPenalty} points` : ' · no score cost'}
          </div>
          <hr className="sep" />
          <button className="btn" onClick={() => useGame.setState({ debriefSeen: true })}>
            See the full debrief
          </button>
          <div className="faint" style={{ fontSize: 12 }}>The debrief shows the true values, so it ends this run — no rewinds after it.</div>
        </div>
      </div>
    </div>
  );
}

function Debrief() {
  const s = useGame();
  const assisted = assistedFlight(s);
  const scored = !s.settings.freeRoam && !assisted;
  const scoredForecasts = s.predictions.filter((p) => !p.fieldTrial && p.result);
  const fieldComparisons = s.predictions.filter((p) => p.fieldTrial && p.result).length;
  const mode = modeOf(s.settings.difficulty);
  const { system: sys, catalog } = currentWorld();
  const outcome = s.outcome;
  const fold = s.foldJump;
  const kind = fold ? 'success' : outcome?.result.outcome ?? 'expired';
  const waitingForFold = s.chapter === 8 && !outcome;
  const info = fold ? { title: 'Fold complete', cls: 'blue', text: `The Kestrel jumped from ${fold.location} using your stellar fix.`,
    echo: 'I can place Mira’s final chart now. I remember where it leads.' } : waitingForFold ? {
    title: 'Supplies exhausted', cls: 'red', text: 'Camp supplies ran out before the Kestrel could jump.',
    echo: 'I’ve saved the survey. The ship is switching to emergency power.',
  } : kind === 'success' && s.arrival?.landing === 'skipped'
    ? { title: 'Descent skipped', cls: 'amber', text: 'The destination encounter was reached. Entry and landing were not completed in this record.', echo: 'I’ve kept the flight record. Skipping the descent does not confirm an orbit or a touchdown.' }
    : kind === 'success' && s.arrival && s.arrival.landing !== 'skipped'
    ? { title: 'Landed safely', cls: 'green', text: 'You reached the destination and touched down.', echo: 'We’re down. Take a look outside, Navigator. We made it.' }
    : outcomeMessage(kind, !!outcome?.cruise);
  const sheet: Primaries = outcome?.sheet ?? s.sheet;
  const variant = variantOf(sys.features);
  const truth = truthValues(sys, sheet, probeTruth(s));
  const derived = deriveAll(sheet, variant);
  // This chapter's measured and derived quantities, each once.
  const rows = [...new Set([...keysFor(variant), ...Object.keys(derivedFor(variant))] as QuantityKey[])].filter((k) => variant !== 'probe' || k !== 'aM').map((k) => {
    const e = (sheet as Record<string, { value: number; sigma: number } | undefined>)[k] ?? (derived as Record<string, { value: number; sigma: number } | undefined>)[k];
    return { k, e, sc: e && Number.isFinite(truth[k]) ? scoreQuantity(e.value, e.sigma, truth[k]) : null };
  });
  const modernScore = (s.settings.rulesetVersion ?? 1) >= 12;
  const scoredInputs = scoredInputsFor(variant);
  const measurementPoints = modernScore ? primaryScore(scoredInputs, rows) : rows.reduce((a, r) => a + (r.sc?.points ?? 0), 0);
  const extras = landingBonus(s.arrival) + (scored ? sharpEyePoints(s) : 0);
  const appliedExtras = modernScore ? optionalBonus(extras) : extras;
  const appliedPredictions = modernScore ? boundedPredictionPoints(predictionPoints(s)) : predictionPoints(s);
  const rawFuelFraction = (outcome ? outcome.result.fuelLeft : fold && modernScore ? sys.fuelDv - s.penaltyDv : 0) / sys.fuelDv;
  const fuelLeftFraction = modernScore?Math.max(0,Math.min(1,rawFuelFraction)):rawFuelFraction;
  const end = lifeSupportEnd(s, sys);
  const rawDaysFraction = fold ? Math.max(0, (end - fold.at) / end) : outcome ? (outcome.cruise?.departureMargin ?? (end - outcome.plan.departTime) / end) : 0;
  const daysLeftFraction=modernScore?Math.max(0,Math.min(1,rawDaysFraction)):rawDaysFraction;
  const grade = gradeRun({ measurementPoints, fuelLeftFraction, daysLeftFraction, hintsUsed: s.hintsUsed, success: kind === 'success', penalty: s.rewindsUsed * mode.rewindPenalty - appliedExtras, predictionPoints: appliedPredictions, multiplier: challengeBonus(s) });
  const [copied, setCopied] = useState(false);
  const [shareText, setShareText] = useState<string | null>(null);
  const shareInput = useRef<HTMLTextAreaElement>(null);
  const [eclipseOpen, setEclipseOpen] = useState(false);
  const [firstLook, setFirstLook] = useState(false);
  const eclipseButton = useRef<HTMLButtonElement>(null);
  const affected = affectedReadings(s);

  // Error budget: how much correction fuel each measurement cost, found by
  // replacing it with the truth and flying the same departure again.
  const budget = useMemo(() => {
    if (!outcome) return [];
    const original=modelFromPrimaries(sheet,variant);
    if(!original)return [];
    const replanned=outcome.plan.flyby&&original.giant?bestSlingshot(original,outcome.plan.departTime):planTransfer(original,outcome.plan.departTime,outcome.plan.tof);
    if(!replanned)return [];
    const base=simulateLaunch(sys,replanned.plan).correctionCost;
    const out: { k: QuantityKey; saved: number }[] = [];
    for (const k of keysFor(variant)) {
      if (!sheet[k]) continue;
      const alt = { ...sheet, [k]: { ...sheet[k]!, value: truth[k] } };
      const m = modelFromPrimaries(alt, variant);
      if (!m) continue;
      // Preserve the route family the player actually flew.
      const p = outcome.plan.flyby && m.giant ? bestSlingshot(m, outcome.plan.departTime) : planTransfer(m, outcome.plan.departTime, outcome.plan.tof);
      if (!p) continue;
      const r = simulateLaunch(sys, p.plan);
      out.push({ k, saved: base - r.correctionCost });
    }
    return out.sort((a, b) => b.saved - a.saved);
  }, [outcome]); // eslint-disable-line react-hooks/exhaustive-deps

  const earned = useMemo(() => evaluateAchievements(s, sys, kind, rows), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!s.debriefSeen && !s.settings.freeRoam) useGame.setState({ debriefSeen: true });
    const g0 = useGame.getState();
    // Reaching the beacon: the Halcyon cache and the chapter's journal pages.
    if (kind === 'success') {
      chapterOf(g0.chapter).successLogs.forEach((id) => unlockLog(id));
      unlockLog(`mira-note-${g0.chapter}`, false);
    }
    if (kind === 'success' && CHAPTER_CODEX[g0.chapter]) g0.unlock('codex', CHAPTER_CODEX[g0.chapter]);
    // Anomalies met in this run get their Codex cards.
    for (const r of affectedReadings(g0)) g0.unlock('codex', r.key === 'g' ? 'windAnom' : 'humidAnom');
    // Campaign progress: chapter done, best grade per mode.
    if (countsForCampaign(g0)) {
      const c = g0.campaign[g0.chapter] ?? { done: false, best: {} };
      const prev = c.best[g0.settings.difficulty];
      const context=identityKey(identityOf(g0));
      const best = !prev || prev.context!==context || grade.total > prev.score ? { grade: grade.letter, score: grade.total, context } : prev;
      useGame.setState({ campaign: { ...g0.campaign, [g0.chapter]: { done: c.done || kind === 'success', best: assistedFlight(g0) ? c.best : { ...c.best, [g0.settings.difficulty]: best } } } });
    }
    // Every run, success or not, becomes a finished card in the Atlas.
    const g = useGame.getState();
    if (!g.tutorial.active && !g.settings.freeRoam && !g.atlas.some((c) => c.id === g.runId && (c.record?.revealed || !c.record && c.status !== 'unfinished'))) {
      const card: AtlasCard = {
        id: g.runId,
        status: 'finished',
        record: expeditionRecord(g, true),
        seed: g.seed,
        mode: g.settings.difficulty,
        survival: g.settings.survival,
        date: Date.now(),
        names: g.names,
        outcome: kind,
        grade: assistedFlight(g) ? '—' : grade.letter,
        score: assistedFlight(g) ? 0 : grade.total,
        assisted: assistedFlight(g) || undefined,
        sharpEyePolicy: SHARP_EYE_POLICY,
        camp: g.camp,
        landingPrecision: g.arrival?.precision,
        predictions: { made: g.predictions.filter((p) => !p.fieldTrial && p.result).length, inside: g.predictions.filter((p) => !p.fieldTrial && p.result && p.result.z <= 1).length },
        rows: rows.filter((r) => r.e && r.sc).map((r) => ({ k: r.k, value: r.e!.value, sigma: r.e!.sigma, truth: truth[r.k], z: r.sc!.z, method:r.k==='R1'?(g.chapter===3?'Gnomon (two stations)':g.sheet.R1?.value?'Radius (player estimate)':'Hill (horizon dip)'):undefined })),
      };
      useGame.setState({ atlas: [...g.atlas.filter(c=>c.id!==g.runId), card] });
    }
    if (!useGame.getState().settings.freeRoam && !assistedFlight(useGame.getState())) earned.forEach((a) => useGame.getState().unlock('achievements', a));
    sfx(kind === 'success' ? 'unlock' : 'bad');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const share = async () => {
    const emoji = rows
      .filter((r) => r.sc)
      .map((r) => (r.sc!.inside ? (r.sc!.relSigma < 0.01 ? '🟦' : '🟩') : r.sc!.z < 2 ? '🟨' : '🟥'))
      .join('');
    const departureNote = fold ? `stellar fix · ${fold.location} · jumped day ${dayNumber(fold.at)}`
      : `fuel left ${fmt(Math.max(0, fuelLeftFraction) * 100, 1)}% · launched day ${outcome ? dayNumber(outcome.plan.departTime) : '—'}`;
    const link = expeditionLink(identityOf(s), 'https://stranded-astro.games/');
    const text = `STRANDED · system #${s.seed} · ${chapterOf(s.chapter).title} · ruleset ${s.settings.rulesetVersion ?? 1} · Sharp Eye ${SHARP_EYE_POLICY} (${mode.name}${s.settings.survival ? ', survival' : ''}${s.rewindsUsed ? `, ${s.rewindsUsed} rewind` : ''})\n${info.title} · ${assisted ? 'assisted journey · unscored' : `grade ${grade.letter} · ${grade.total} pts`}\n${emoji}\n${departureNote}\n\nTry this expedition:\n${link}`;
    // Say "copied" only after success; blocked/missing clipboard APIs use the
    // same selectable in-game fallback, including embedded mobile browsers.
    setCopied(false);
    try {
      if (!navigator.clipboard?.writeText) { setShareText(text); return; }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast('Result copied — share it!');
    } catch { setShareText(text); }
  };

  return (
    <div className="screen scroll" style={{ background: 'radial-gradient(ellipse at 50% 0%, #10204a 0%, #05070f 65%)' }}>
      {shareText !== null && <Modal label="Share your result" onClose={() => setShareText(null)}>
        <h2>Share your result</h2>
        <p>Copying was blocked in this browser. Select the text below, then use your device’s Copy command.</p>
        <label className="field">Result share text<textarea ref={shareInput} className="input" readOnly value={shareText} rows={10} spellCheck={false} style={{ width: '100%', maxHeight: '50dvh', resize: 'vertical' }} /></label>
        <p className="muted">The link shares the expedition setup. Your measurements, progress and story discoveries are not included in the link.</p>
        <div className="row"><button className="btn primary" onClick={() => { shareInput.current?.focus(); shareInput.current?.select(); }}>Select text</button><button className="btn" onClick={() => setShareText(null)}>Done</button></div>
      </Modal>}
      <div style={{ maxWidth: 960, margin: '0 auto', padding: 'calc(24px + var(--safe-top)) 14px 40px' }} className="stack">
        {kind === 'success' && !s.settings.freeRoam && !s.tutorial.active && <details className="panel panel-pad"><summary>Investigate the recovered Halcyon records</summary><StoryInvestigations key={`${s.runId}-${s.chapter}`} /><EvidenceBoard /></details>}
        <div className="panel panel-pad" style={{ textAlign: 'center' }} data-tut="results-grade"><div><AccessButton /></div>
          <div className="meter-label">
            {s.schoolSession||s.tutorial.active ? 'Flight School · unscored practice · ' : s.settings.freeRoam ? 'Free Roam · not scored · ' : assisted ? 'Assisted journey · unscored · ' : 'Mission debrief · '}
            {sys.features.real ? 'the Solar System' : s.names.star ? `${nameOf(s.names, 'star')} system` : `system #${s.seed}`}
          </div>
          <h1 className={info.cls} style={{ fontSize: 'clamp(30px, 6vw, 48px)', margin: '6px 0' }}>
            {info.title}
          </h1>
          <div className="muted">{named(info.text)}</div>
          {outcome?.cruise?.airLeft !== undefined && <div className="muted">
            {fmt(outcome.cruise.elapsed / DAY, 1)} days traveled · {fmt(outcome.cruise.airLeft, 1)} days of air left
            {outcome.cruise.foodLeft !== undefined && ` · ${fmt(outcome.cruise.foodLeft, 1)} days of food left`}
          </div>}
          {s.arrival?.coordinate && s.arrival.at !== undefined && <div className="row" style={{ justifyContent: 'center', margin: '12px 0' }}>
            <button className="btn primary" onClick={() => setFirstLook(true)}>First look from the landing site</button>
          </div>}
          {firstLook && s.arrival?.coordinate && s.arrival.at !== undefined && <ArrivalFirstLook sys={sys} catalog={catalog}
            site={s.arrival.coordinate} at={s.arrival.at} logs={s.logs} names={s.names} onClose={() => setFirstLook(false)} />}
          {outcome?.result.path?.length ? <details className="transfer-debrief">
            <summary>Review the flown trajectory</summary>
            <TransferMap outcome={outcome} sys={sys} at={(outcome.cruise?.departedAt ?? outcome.plan.departTime) + (outcome.cruise?.elapsed ?? outcome.plan.tof)} flown />
            <TransferKey outcome={outcome} flown />
            {outcome.result.correctedMiss !== undefined && <p className="muted">Uncorrected closest approach {fmt(outcome.result.missUncorrected / 1000, 0)} km · corrected {fmt(outcome.result.correctedMiss / 1000, 0)} km.</p>}
          </details> : null}
          {assisted && <div className="callout tip" style={{ textAlign: 'left' }}>This journey used ECHO flight assistance or did not complete the required manual phases. Your measurements and story progress are preserved. No hard-mode score, grade, achievement or challenge unlock is awarded.</div>}
          {!s.tutorial.active && (!s.settings.freeRoam || s.settings.freeRoamGuidance) && <CrewOutcome kind={kind} />}
          <div className="row" style={{ justifyContent: 'center', gap: 28, marginTop: 14 }}>
            {scored && <div>
              <div style={{ fontFamily: 'var(--display)', fontSize: 64, fontWeight: 700, lineHeight: 1 }} className={grade.letter === 'F' ? 'red' : 'blue'}>
                {grade.letter}
              </div>
              <div className="faint">grade</div>
            </div>}
            <dl className="kv" style={{ minWidth: 220 }}>
              {scored && <>
              <dt>Score</dt>
              <dd>{grade.total}</dd>
              <dt>Measurement points</dt>
              <dd>{fmt(measurementPoints,1)}</dd>
              </>}
              {fold ? <><dt>Jump day</dt><dd>{dayNumber(fold.at)}</dd></> : !waitingForFold && <>
                <dt>Fuel left</dt>
                <dd>{outcome ? `${fmt(outcome.result.fuelLeft / 1000, 3)} km/s` : '—'}</dd>
                {outcome?.cruise?.budget !== undefined && <><dt>Flight allowance at departure</dt><dd>{fmt(outcome.cruise.budget/1000,3)} km/s</dd><dt>Departure fuel spent</dt><dd>{fmt(outcome.result.departCost/1000,3)} km/s</dd><dt>Arrival approach fuel charged</dt><dd>{fmt(outcome.result.captureCost/1000,3)} km/s</dd></>}
                <dt>Course corrections</dt>
                <dd>{outcome ? `${fmt(outcome.result.correctionCost, 0)} m/s` : '—'}</dd>
                {outcome?.navigation?.burn && <>
                  <dt>Correction pilot</dt><dd>{{ manual: 'Navigator', echo: 'ECHO', none: 'Coasted' }[outcome.navigation.burn.pilot]}</dd>
                  {outcome.navigation.burn.pilot !== 'none' ? <><dt>Correction execution error</dt><dd>{fmt(norm(sub(outcome.navigation.burn.delivered.vector, outcome.navigation.burn.requested.vector)), 1)} m/s</dd></> : <><dt>Correction maneuver</dt><dd>Not attempted · deliberate coast</dd></>}
                  <dt>Correction commanded / spent</dt><dd>{fmt(outcome.navigation.burn.pilot==='none'?0:outcome.navigation.burn.requested.spent, 1)} / {fmt(outcome.result.correctionCost, 1)} m/s</dd>
                </>}
                {outcome?.result.correctedMiss !== undefined && <><dt>Actual closest approach on the flown coast</dt><dd>{fmt(outcome.result.correctedMiss / 1000, 0)} km</dd></>}
                {!!outcome?.navigation?.observations.length && outcome.navigation.fix && <>
                  <dt>Optical sightings</dt><dd>{outcome.navigation.observations.length} logged</dd>
                  <dt>Estimated uncorrected separation at planned arrival</dt>
                  <dd>{fmt(outcome.navigation.fix.arrivalSeparation / 1000, 0)} km</dd>
                </>}
              </>}
              {scored && <><dt>Hints used</dt><dd>{s.hintsUsed}</dd></>}
              {scoredForecasts.length > 0 && (
                <>
                  <dt>Predictions</dt>
                  <dd>
                    {scoredForecasts.filter((p) => p.result!.z <= 1).length}/{scoredForecasts.length} inside{scored && ` · ${appliedPredictions} applied pts`}
                  </dd>
                </>
              )}
              {fieldComparisons > 0 && <><dt>Field comparisons</dt><dd>{fieldComparisons} recorded</dd></>}
              {s.ascentPenalty !== null && (
                <>
                  <dt>Your ascent vs ECHO’s</dt>
                  <dd className={s.ascentPenalty <= 50 ? 'green' : s.ascentPenalty <= 400 ? 'amber' : 'red'}>
                    {s.ascentPenalty <= 0 ? `${fmt(-s.ascentPenalty, 0)} m/s saved` : `${fmt(s.ascentPenalty, 0)} m/s extra`}
                  </dd>
                </>
              )}
              {outcome?.approach && <>
                <dt>Arrival approach</dt><dd>{ARRIVAL_NAME[outcome.approach.route.kind]}</dd>
                {outcome.approach.peakPressure !== undefined && <><dt>Peak entry pressure</dt><dd>{fmt(outcome.approach.peakPressure / 1000, 1)} kPa</dd></>}
              </>}
              {s.arrival?.precision !== undefined && <><dt>Precision landing medal</dt><dd>{fmt(s.arrival.precision, 0)} m from pad{scored && ' · +8 base pts'}</dd></>}
              {s.arrival && s.arrival.landing !== 'skipped' && (
                <>
                  <dt>Landing</dt>
                  <dd>
                    {s.arrival.landing === 'clean' ? `clean${scored ? ' (+60)' : ''}` : s.arrival.landing === 'rough' ? `hard${scored ? ' (+20)' : ''}` : 'ECHO took over'}
                  </dd>
                </>
              )}
              {scored && (s.settings.challenges?.length ?? 0) > 0 && (
                <>
                  <dt>Challenges (+{((challengeBonus(s)-1)*100).toFixed(0)}%)</dt>
                  <dd title={s.settings.challenges!.map((c) => CHALLENGES[c].name).join(', ')}>{s.settings.challenges!.map((c) => CHALLENGES[c].name).join(', ')}</dd>
                </>
              )}
              {s.rewindsUsed > 0 && (
                <>
                  <dt>Rewinds used</dt>
                  <dd>{s.rewindsUsed}</dd>
                </>
              )}
            </dl>
          </div>
          <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
            {!s.settings.freeRoam && <button className="btn primary" onClick={share}>
              {copied ? 'Copied!' : assisted ? 'Share assisted journey' : 'Share result'}
            </button>}
            {s.settings.freeRoam && <button className="btn primary" onClick={() => useGame.setState({ phase: 'play', screen: 'hub', outcome: null, foldJump: null })}>
              Return to exploring
            </button>}
            <SaveButton />
            <button className="btn" onClick={async () => {if(await okToReplace())startRun(s.seed, s.settings, s.chapter);}}>
              Retry this system
            </button>
            {kind === 'success' && countsForCampaign(s) && CHAPTERS.some((c) => c.n === s.chapter + 1) && chapterUnlocked(s, s.chapter + 1) && (
              <button className="btn primary" onClick={() => startRun(randomSeed(), s.settings, s.chapter + 1)}>
                Chapter {s.chapter + 1}: {chapterOf(s.chapter + 1).title} →
              </button>
            )}
            <button className="btn" onClick={() => useGame.setState({ phase: 'title', outcome: null, foldJump: null })}>
              Title screen
            </button>
          </div>
        </div>

        {outcome?.departure && <section className="panel panel-pad stack" aria-label="Departure burn review">
          <b>Departure burn</b>
          <dl className="kv">
            <dt>Reference climb allowance</dt><dd>{fmt(outcome.departure.climbAllowance, 0)} m/s</dd>
            <dt>Flown ascent</dt><dd>{fmt(outcome.departure.ascentDv, 0)} m/s</dd>
            <dt>Planned orbital burn</dt><dd>{outcome.departure.plannedDv === null ? '—' : `${fmt(outcome.departure.plannedDv, 0)} m/s`}</dd>
            <dt>Flown orbital burns</dt><dd>{fmt(outcome.departure.flownDv, 0)} m/s{outcome.departure.echoed ? ' · ECHO participated' : ''}</dd>
            {outcome.departure.ignitionOffset !== null && <>
              <dt>First ignition</dt><dd>{Math.abs(outcome.departure.ignitionOffset) < .5 ? 'On cue' : `${fmt(Math.abs(outcome.departure.ignitionOffset), 0)} s ${outcome.departure.ignitionOffset > 0 ? 'late' : 'early'}`}</dd>
            </>}
            {outcome.departure.escapeError !== null && <><dt>Escape velocity difference</dt><dd>{fmt(outcome.departure.escapeError, 0)} m/s</dd></>}
            {outcome.departure.plannedCorrection !== null && <>
              <dt>Correction with planned escape</dt><dd>{fmt(outcome.departure.plannedCorrection, 0)} m/s</dd>
              <dt>Correction after flown escape</dt><dd>{fmt(outcome.result.correctionCost, 0)} m/s</dd>
            </>}
          </dl>
          {outcome.departure.plannedCorrection !== null && <div className="muted">The planned escape comparison uses the same worksheet and its intended departure. The flown result includes the executed burn and departure time.</div>}
        </section>}
        {budget.length > 0 && (
          <div className="panel panel-pad stack" data-tut="results-budget">
            <h2 style={{ fontSize: 18 }}>Where your fuel went</h2>
            <div className="muted" style={{ fontSize: 13 }}>Independent counterfactual comparisons: change one measurement to the revealed value and replan the same departure and flight time in the ideal automatic-correction model. These are not an additive allocation of fuel flown; equal savings can arise when different changes remove the same correction.</div>
            {budget.every((b) => b.saved < 0.5) && <div className="faint" style={{ fontSize: 13 }}>No single measurement cost a whole m/s: the corrections were small all round.</div>}
            {budget.filter((b) => b.saved >= 0.5).slice(0, 6).map((b) => (
              <div key={b.k} className="row" style={{ gap: 10 }}>
                <span style={{ width: 170, fontSize: 13 }}>{named(labelFor(b.k, variant))}</span>
                <div style={{ flex: 1, height: 10, background: 'rgba(255,255,255,0.06)', borderRadius: 5 }}>
                  <div style={{ width: `${Math.max(0, Math.min(100, (100 * b.saved) / Math.max(1, budget[0].saved)))}%`, height: '100%', background: 'var(--amber)', borderRadius: 5 }} />
                </div>
                <span className="mono" style={{ width: 80, textAlign: 'right', fontSize: 13 }}>{fmt(Math.max(0, b.saved), 0)} m/s</span>
              </div>
            ))}
          </div>
        )}

        <HandlingSummary/>
        <SharpEyeSummary scored={scored} />
        {affected.length > 0 && ANOMALIES[s.settings.difficulty].announce !== 'corrected' && (
          <div className="panel panel-pad stack">
            <h2 style={{ fontSize: 18 }}>Anomalies in your data</h2>
            <div className="muted" style={{ fontSize: 13 }}>
              These readings were taken in exposed or uncorrected conditions. Compare the wind gauge, haze and your other observations. Shelter the rig, remeasure in better conditions, or use a justified correction with an uncertainty; excluding a reading is another option.
            </div>
            <details className="measurement-help"><summary>Review {affected.length} recorded reading{affected.length === 1 ? '' : 's'}</summary>
            {affected.map((r) => (
              <div key={r.id} className="row between" style={{ fontSize: 13 }}>
                <span>
                  {r.key === 'g' ? '🌬 Exposed pendulum in wind' : '🌫 Uncorrected horizon in damp air'} · day {fmt(r.at / DAY, 1)}
                </span>
                <span className={r.kept ? 'muted' : 'faint'}>{r.kept ? 'kept' : 'left out'}</span>
              </div>
            ))}
            </details>
            <div className="faint" style={{ fontSize: 12 }}>
              Wind pushes the bob sideways, so it swings faster and g reads high. Humid air bends light from the horizon, so the dip reads small and the
              radius large. Both are in the Codex.
            </div>
          </div>
        )}

        {sys.features.real && kind === 'success' && !s.tutorial.active && (
          <section className="panel panel-pad row between" aria-label="Beyond the campaign">
            <div><b>Kepler observing archive</b><div className="muted">Search a real light curve for an exoplanet.</div></div>
            <ArchiveButton />
          </section>
        )}
        {sys.features.real && <SolarSystemReference rows={rows} />}
        <div className="panel panel-pad" data-tut="results-table">
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>{sys.features.real ? 'Your numbers vs the simulated system' : 'Your numbers vs the truth'}</h2>
          <div className="scroll">
            <table className="log">
              <thead>
                <tr>
                  <th>Quantity</th>
                  <th style={{ textAlign: 'right' }}>{s.schoolSession?'Practice model · may include ECHO corrections':'You'}</th>
                  <th style={{ textAlign: 'right' }}>{sys.features.real ? 'Model value' : 'Truth'}</th>
                  <th style={{ textAlign: 'right' }}>Off by</th>
                  {scored && <th style={{ textAlign: 'right' }}>Points</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ k, e, sc }) => (
                  <tr key={k}>
                    <td>
                      {QUANTITY_INFO[k].symbol} <span className="muted">{named(labelFor(k, variant))}</span>
                    </td>
                    <td className="num">{e ? `${sig(toDisplay(k, e.value), 5)} ± ${sig(toDisplay(k, e.sigma), 2)}` : '—'}</td>
                    <td className="num">{sig(toDisplay(k, truth[k]), 5)}</td>
                    <td className={`num ${sc ? (sc.inside ? 'green' : sc.z < 2 ? 'amber' : 'red') : ''}`}>{sc ? `${fmt(sc.z, 1)}σ` : ''}</td>
                    {scored && <td className="num">{modernScore&&!scoredInputs.includes(k as never)?(keysFor(variant).includes(k as never)?'Optional · unscored':'Derived · unscored'):sc?.points ?? ''}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {scored && <div className="faint" style={{ fontSize: 12, marginTop: 8 }}>
            Points reward precise and honest error bars. A tight error bar that misses the truth scores below zero.
          </div>}
        </div>

        {modernScore && scored && <details className="panel panel-pad"><summary>How this score was calculated · version {SCORING_VERSION}</summary>
          <p>Each required primary input contributes once. Derived values remain diagnostic. Missing inputs contribute zero; the chapter total is normalized to 1,000.</p>
          {fold && <p>Stellar navigation scores the four local orbit-scale inputs and three stellar parallaxes. Other worksheet inputs are optional and unscored. Reserve credit uses the ship’s remaining fuel, including fuel spent on regional hops.</p>}
          <dl className="kv"><dt>Measurement contribution (60%)</dt><dd>{fmt(measurementPoints*.6,0)}</dd><dt>Forecast contribution (50%, capped ±100)</dt><dd>{fmt(appliedPredictions*.5,0)}</dd><dt>Safe arrival and reserves</dt><dd>{kind==='success'?fmt(200+400*Math.max(0,fuelLeftFraction)+100*Math.max(0,daysLeftFraction),0):'0'}</dd><dt>Optional bonuses (cap 100)</dt><dd>{fmt(appliedExtras,0)}</dd><dt>Hint cost</dt><dd>−{s.hintsUsed*25}</dd><dt>Rewind cost</dt><dd>−{s.rewindsUsed*mode.rewindPenalty}</dd><dt>Effective challenge multiplier</dt><dd>×{challengeBonus(s).toFixed(2)}</dd></dl>
          <p className="faint">Calculate from full-precision values and round once after the multiplier; displayed components are rounded. Individual log scores have game limits; these are game points, not a formal calibration certificate. Historical results retain their scoring version.</p>
        </details>}
        {s.pacingRecord && <div className="row"><PacingReportButton top /></div>}

        {kind === 'success' && s.arrival && outcome && sys.features.moon && !s.tutorial.active && (
          <section className="panel panel-pad stack" aria-label="Beacon sky">
            <b>Beacon sky</b>
            <div className="muted">Look through the destination beacon’s camera for the moon’s next daytime passage.</div>
            <button ref={eclipseButton} className="btn small" onClick={() => setEclipseOpen(true)}>Open beacon eclipse watch</button>
            {eclipseOpen && <BeaconEclipseWatch system={sys}
              arrivalAt={s.arrival?.at ?? (outcome.cruise?.departedAt ?? outcome.plan.departTime) + (outcome.cruise?.elapsed ?? outcome.plan.tof)} close={() => { setEclipseOpen(false); requestAnimationFrame(() => eclipseButton.current?.focus()); }} />}
          </section>
        )}

        {scored && earned.length > 0 && (
          <div className="panel panel-pad">
            <h2 style={{ fontSize: 18, marginBottom: 8 }}>Achievements</h2>
            <div className="row">
              {earned.map((a) => (
                <span key={a} className="chip" title={ACHIEVEMENTS[a].text}>
                  <Icon name="check" size={16}/> {ACHIEVEMENTS[a].name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** A good landing at the beacon is worth a little: the peak of the run. */
function landingBonus(a: { landing: string; precision?: number } | null) {
  if (!a) return 0;
  return a.landing === 'clean' ? 60 + (a.precision === undefined ? 0 : 8) : a.landing === 'rough' ? 20 : 0;
}

/** Use the player's (or chapter 9's real) name for the blue planet in debrief text. */
function named(txt: string) {
  const n = useGame.getState().names.target?.trim();
  if (!n) return txt;
  const cap = n.charAt(0).toUpperCase() + n.slice(1);
  return txt.replace(/\bthe blue planet/g, n).replace(/\bThe blue planet/g, cap).replace(/\bBlue planet/g, cap).replace(/\bblue planet/g, n);
}
