import { AccessButton } from '../common/AccessButton';
import { useEffect, useMemo, useState } from 'react';
import { DAY } from '../../engine/constants';
import { commandedBurn, correctionCue, estimatedSeparation } from '../../engine/cruiseCorrection';
import { fitNavigation } from '../../engine/cruiseNavigation';
import { setRumble, sfx, stopRumble } from '../../game/audio';
import { fmt } from '../../game/format';
import { routeFits, routeOptions, useArrivalRoute } from '../../game/arrivalFlight';
import type { DestinationPad } from '../../game/arrivalSites';
import type { EntryRoute } from '../../engine/entry';
import { clock } from '../../game/clock';
import { dayNumber } from '../../game/time';
import { currentWorld } from '../../game/sim';
import { useGame, type Outcome } from '../../game/store';
import { cruiseModel, echoSightings, watchTimes } from '../../game/cruiseNavigation';
import { settleCruise } from '../../game/travelSupplies';
import { CruiseCorrection, correctionEpoch, type CorrectionReport } from './CruiseCorrection';
import { CruiseWatch } from './CruiseWatch';
import { LessonModal } from '../tutorial/Tutorial';
import { ArrivalRoutes } from './ArrivalRoutes';
import { GiantEncounter, TransferKey, TransferMap } from './TransferMap';

export function Flight() {
  const outcome = useGame(s => s.outcome);
  const tutorial = useGame(s => s.tutorial.active);
  const { system: sys } = currentWorld();
  const [choice, setChoice] = useState<'watch' | 'plan' | 'skip'>();
  const [lesson, setLesson] = useState(false);
  const nav = outcome?.navigation;
  const cruise = outcome?.cruise;
  const model = useMemo(() => outcome?.navigation && cruiseModel(outcome, sys), [outcome, sys]);
  const canCorrect = !!(!tutorial && nav && !nav.finished && model && cruise?.budget !== undefined
    && cruise.elapsed > correctionEpoch(model) - nav.coast.at);
  const canWatch = !!(nav && model && cruise && watchTimes(nav.coast.at, model.arrivalAt, cruise.elapsed).length);
  const canObserve = !!(!tutorial && nav && model && !nav.finished && canWatch);
  if (!outcome) return null;

  function withEchoSightings(current: Outcome): Outcome {
    if (!model || !current.navigation || !current.cruise || current.navigation.observations.length) return current;
    const observations = echoSightings(sys, current.navigation.coast, model.arrivalAt, current.cruise.elapsed);
    if (!observations.length) return current;
    return { ...current, navigation: { ...current.navigation, observations, echoObservations: true,
      fix: fitNavigation(model, observations, observations.at(-1)!.at) } };
  }

  function settle(report: CorrectionReport, current = useGame.getState().outcome) {
    if (current) useGame.setState({ outcome: settleCruise(current, sys, report) });
  }

  function runEcho(skip: boolean) {
    const initial = useGame.getState().outcome;
    if (!initial || !model) return;
    if (!canCorrect) {
      if (initial.navigation) useGame.setState({ outcome: { ...initial, navigation: { ...initial.navigation, finished: true } } });
      if (skip) setChoice('skip');
      return;
    }
    const current = withEchoSightings(initial);
    const at = correctionEpoch(model);
    const fix = fitNavigation(model, current.navigation!.observations, at);
    const cue = correctionCue(model, fix);
    const requested = commandedBurn(cue?.heading ?? 0, cue?.dv ?? 0);
    const reserve = Math.max(0, current.cruise!.budget! - current.result.departCost);
    const delivered = commandedBurn(cue?.heading ?? 0, Math.min(requested.spent, reserve));
    settle({ requested, delivered, predictedSeparation: estimatedSeparation(model, fix, delivered.vector), pilot: 'echo' }, current);
    if (skip) setChoice('skip');
  }

  if ((canObserve || canCorrect) && nav && model) {
    const training = lesson && <LessonModal id="cruise-navigation" onClose={() => setLesson(false)} />;
    if (canCorrect && (choice === 'plan' || nav.correction)) return <CruiseCorrection outcome={outcome} model={model} sys={sys} onSettle={settle}
      onWatch={() => setChoice('watch')} onSight={() => { const current = useGame.getState().outcome; if (current) useGame.setState({ outcome: withEchoSightings(current) }); }} />;
    if (canWatch && (choice === 'watch' || (!choice && nav.observations.length))) return <>
      <CruiseWatch outcome={outcome} sys={sys} model={model} onContinue={canCorrect ? () => setChoice('plan') : undefined} onEcho={() => runEcho(false)} onPractice={() => setLesson(true)} />
      {training}
    </>;
    return <main className="screen cruise-workspace">
      <div className="cruise-console stack">
        <section className="panel panel-pad stack">
          <h2>Escape confirmed. Ready for cruise.</h2><div><AccessButton /></div>
          <p>Take telescope sightings to refine your course, plan the midcourse burn, or hand the cruise to ECHO.</p>
          <div className="row cruise-wrap">
            {canWatch && <button className="btn primary" onClick={() => setChoice('watch')}>Open optical navigation</button>}
            {canCorrect && <button className="btn" onClick={() => setChoice('plan')}>Plan correction</button>}
            <button className="btn" onClick={() => setLesson(true)}>Practice in Flight School</button>
            <button className="btn" onClick={() => runEcho(false)}>Continue with ECHO</button>
            <button className="btn small" onClick={() => runEcho(true)}>Skip</button>
          </div>
        </section>
        <TransferMap outcome={outcome} sys={sys} at={nav.coast.at} />
        <TransferKey outcome={outcome} />
        <GiantEncounter outcome={outcome} sys={sys} at={nav.coast.at} />
      </div>
      {training}
    </main>;
  }
  return <FlightPlayback outcome={outcome} skipped={choice === 'skip'} />;
}

function FlightPlayback({ outcome, skipped }: { outcome: Outcome; skipped: boolean }) {
  const { system: sys } = currentWorld();
  const tutorial = useGame(s => s.tutorial.active);
  const arrivalDone = useGame(s => !!s.arrival);
  const { plan, result, cruise, navigation } = outcome;
  const burned = !!navigation?.burn && navigation.burn.delivered.spent > 0;
  const from = cruise?.departedAt ?? plan.departTime;
  const elapsed = cruise?.elapsed ?? (result.outcome === 'no-escape' || result.outcome === 'expired' ? 0 : plan.tof);
  const [routesOpen, setRoutesOpen] = useState(false);
  const options = useMemo(() => routeOptions(outcome, sys), [outcome, sys]);
  const available = options.filter(option => routeFits(outcome, option));
  const preferred = available.find(option => option.kind === 'capture') ?? available[0];
  const [progress, setProgress] = useState(skipped ? 1 : navigation?.burn ? .5 : 0);
  useEffect(() => {
    if (progress >= 1) return;
    const next = window.setTimeout(() => setProgress(p => Math.min(1, p + .02)), 140);
    return () => clearTimeout(next);
  }, [progress]);
  const audioStage = progress >= 1 || routesOpen ? 'quiet' : progress < .14 && !outcome.departure
    ? 'ignition' : progress >= .5 && progress < .62 && burned ? 'correction' : 'quiet';
  useEffect(() => {
    if (audioStage === 'ignition') setRumble(.6, .35);
    if (audioStage === 'correction') sfx('radio');
    return stopRumble;
  }, [audioStage]);
  const complete = progress >= 1;
  const event = complete && result.encounter && available.length && !tutorial ? 'Destination encounter confirmed. Choose an approach for landing.' : complete ? {
    success: result.encounter ? 'We reached the destination. Review the approach forecasts.' : 'Orbit achieved. Heat shield armed for landing.',
    flyby: 'We reached the planet, but couldn’t complete the capture.',
    lost: result.correctedMiss === undefined ? 'Lost in space.' : 'We missed the destination encounter.',
    expired: cruise ? 'Life support is exhausted. Switching to emergency cryo.' : 'Launch aborted. Camp supplies have run out.',
    'no-escape': 'The burn could not reach escape speed.',
  }[result.outcome] : plan.flyby ? (progress * elapsed < plan.flyby.tof1 ? 'Coasting toward the giant.' : 'Giant encounter complete. Coasting toward the destination.')
    : burned ? `Correction logged · ${fmt(result.correctionCost, 1)} m/s spent. Coasting toward arrival.` : navigation?.burn?.pilot==='none' ? 'Deliberate coast · no correction burn. Following the flown trajectory toward the encounter.' : 'Cruise in progress.';
  const land = !tutorial && !arrivalDone && (!!preferred || (result.outcome === 'success' && !result.encounter));
  function conclude(option?: EntryRoute, pad?: DestinationPad) {
    if (useGame.getState().phase !== 'flight') return;
    const selected = land && (option ?? preferred);
    const next = selected ? useArrivalRoute(outcome, selected, pad) : outcome;
    if (next.cruise) {
      clock.t = from + next.cruise.elapsed;
      clock.stopAt = Infinity;
      clock.pauseAtStop = false;
      clock.emit();
    }
    const settled = !land && result.encounter && !tutorial && !arrivalDone
      ? { ...next, result: { ...next.result, outcome: 'flyby' as const, captureCost: 0,
        totalCost: result.departCost + result.correctionCost, fuelLeft: result.fuelLeft + result.captureCost } } : next;
    useGame.setState({ outcome: settled, phase: land ? 'landing' : 'results', savedT: clock.t });
  }
  if (routesOpen) return <ArrivalRoutes outcome={outcome} options={options} sys={sys} onChoose={conclude} onClose={() => setRoutesOpen(false)} />;
  const at = from + elapsed * progress;
  return <div className="screen transfer-playback">
    <TransferMap outcome={outcome} sys={sys} at={at} fullscreen />
    <div className="flight-map-key panel panel-pad"><TransferKey outcome={outcome} /><span className="muted">Mission day {dayNumber(at)}</span><GiantEncounter outcome={outcome} sys={sys} at={at} /></div>
    <div className="echo panel panel-pad" style={{ bottom: 'calc(30px + var(--safe-bottom))' }}>
      <div className="avatar" />
      <div style={{ flex: 1 }}>
        <div className="name">ECHO</div>
        <div className="text" aria-live="polite">{event}</div>
        {complete && cruise?.airLeft !== undefined && <div className="muted">
          {fmt(elapsed / DAY, 1)} days traveled · {fmt(cruise.airLeft, 1)} days of air left
          {cruise.foodLeft !== undefined && ` · ${fmt(cruise.foodLeft, 1)} days of food left`}
        </div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn small" onClick={() => setProgress(1)}>Skip</button>
          {complete && options.length > 0 && !tutorial && !arrivalDone && <button className={`btn small ${land ? 'primary' : ''}`} onClick={() => setRoutesOpen(true)}>Choose arrival approach →</button>}
          {(!land || !result.encounter) && <button className="btn small primary" disabled={!complete} onClick={() => conclude()}>{land ? 'Land at the beacon →' : 'Debrief →'}</button>}
        </div>
      </div>
    </div>
  </div>;
}
