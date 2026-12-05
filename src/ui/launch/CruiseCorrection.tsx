import { burnQuality, recordHandling } from '../../game/handlingRecords';
import { TransferKey, TransferMap } from './TransferMap';
import { useMemo, useState } from 'react';
import { DEG, G } from '../../engine/constants';
import { correctionCue, correctionStart, commandedBurn, estimatedSeparation, estimatedApproach } from '../../engine/cruiseCorrection';
import { fitNavigation, type NavigationModel } from '../../engine/cruiseNavigation';
import { variantOf } from '../../engine/chapters';
import type { CruiseBurn } from '../../engine/launch';
import { captureCost, propagate } from '../../engine/orbits';
import { modelFromPrimaries } from '../../engine/planner';
import type { StarSystem } from '../../engine/types';
import { add, norm, sub } from '../../engine/vec';
import { flightSensitivity } from '../../game/flightInput';
import { fmt } from '../../game/format';
import { useGame, type Outcome } from '../../game/store';
import { dayNumber } from '../../game/time';
import { LessonModal } from '../tutorial/Tutorial';
import { CorrectionControls } from './CorrectionControls';

export const correctionEpoch = (model: NavigationModel) => (model.departure.at + model.arrivalAt) / 2;
export type CorrectionReport = NonNullable<NonNullable<Outcome['navigation']>['burn']>;

export function CruiseCorrection({ outcome, model, sys, onSettle, onWatch, onSight }: {
  outcome: Outcome; model: NavigationModel; sys: StarSystem; onSettle: (report: CorrectionReport) => void; onWatch: () => void; onSight: () => void;
}) {
  const nav = outcome.navigation!;
  const budget = Math.max(0, outcome.cruise!.budget! - outcome.result.departCost);
  const correction = nav.correction;
  const at = correctionEpoch(model);
  const fix = useMemo(() => fitNavigation(model, nav.observations, at), [model, nav.observations, at]);
  const cue = useMemo(() => correctionCue(model, fix), [model, fix]);
  const [lesson, setLesson] = useState(false);
  const [dvChange, setDvChange] = useState<number>();
  const [bearingChange, setBearingChange] = useState<number>();
  const dv = correction?.dv ?? dvChange ?? cue?.dv ?? 0;
  const heading = correction?.heading ?? bearingChange ?? cue?.heading ?? 0;
  const burn = commandedBurn(heading, dv);
  const separation = estimatedSeparation(model, fix, burn.vector);
  const approach = useMemo(() => estimatedApproach(model, fix, [0, 0, 0]), [model, fix]);
  const player = modelFromPrimaries(outcome.sheet, variantOf(sys.features));
  const [, shipV] = propagate(fix.position, add(fix.velocity, burn.vector), model.arrivalAt - at, model.mu);
  // Differentiate in the same star frame as the observed fix.
  const targetV = model.positionAt('target', model.arrivalAt + .5).map((x, i) => x - model.positionAt('target', model.arrivalAt - .5)[i]) as typeof shipV;
  const cap = player ? captureCost(norm(sub(shipV, targetV)), G * player.M2, 1.3 * player.R2) : 0;
  const settings = useGame(s => s.settings);
  function save(next: typeof correction) {
    const current = useGame.getState().outcome;
    if (current?.navigation && !current.navigation.finished) useGame.setState({ outcome: { ...current, navigation: { ...current.navigation, correction: next } } });
  }
  function commit(delivered: CruiseBurn, pilot: CorrectionReport['pilot']) {
    const requested = pilot === 'none' ? commandedBurn(0, 0) : burn;
    const measured=burnQuality(burn.vector,delivered.vector),g=useGame.getState();
    if(pilot!=='none') recordHandling('burn',`${g.runId}:correction:${at}`,measured.quality,pilot!=='manual',`${measured.residual.toFixed(2)} m/s vector residual relative to your commanded burn. This measures execution, not whether the navigation model was correct.`, 'Align before firing, then taper the final pulse.',{at,requested:requested.vector,budget});
    onSettle({ requested, delivered, predictedSeparation: estimatedSeparation(model, fix, delivered.vector), pilot });
  }
  return <main className="screen cruise-workspace">
    <div className="cruise-console stack">
      <div className="row between cruise-wrap"><h2>Midcourse correction</h2><div className="row cruise-wrap"><span className="chip">Mission day {dayNumber(at)}</span>{!correction && <button className="btn small" onClick={() => setLesson(true)}>Practice in Flight School</button>}</div></div>
      <div className={correction ? "cruise-grid correction-active" : "cruise-grid"}>
        <section className="panel panel-pad stack" aria-label="Correction plan">
          <strong>Correction plan</strong>
          <p className="muted">{nav.observations.length ? `${nav.observations.length} ${nav.echoObservations ? 'ECHO' : 'player'} sightings constrain this estimate.` : 'The departure model is your current estimate. A telescope fix can reveal a course error.'}</p>
          {!correction && <div className="row cruise-wrap">
            <button className="btn small" onClick={onWatch}>Open optical navigation</button>
            {!nav.observations.length && <button className="btn small" onClick={onSight}>Get ECHO sightings</button>}
          </div>}
          {!correction && <div className="row cruise-wrap">
            <label className="field">Proposed heading (°)<input className="input" type="number" min="-360" max="360" step=".1"
              value={bearingChange === undefined ? Number((heading / DEG).toFixed(1)) : bearingChange / DEG} onChange={e => setBearingChange((Number.isFinite(e.currentTarget.valueAsNumber) ? e.currentTarget.valueAsNumber : 0) * DEG)} /></label>
            <label className="field">Proposed Δv (m/s)<input className="input" type="number" min="0" max={Math.ceil(Math.max(budget, cue?.dv ?? 0))} step=".1"
              value={dvChange ?? Number(dv.toFixed(1))} onChange={e => setDvChange(Number.isFinite(e.currentTarget.valueAsNumber) ? Math.max(0, e.currentTarget.valueAsNumber) : 0)} /></label>
          </div>}
          <dl className="kv">
            <dt>Estimated closest approach if coasting</dt><dd>{fmt(approach.distance / 1000, 0)} km · mission day {dayNumber(approach.at)}</dd>
            <dt>Separation at the planned arrival time · coast → proposed burn</dt><dd>{fmt(fix.arrivalSeparation / 1000, 0)} → {fmt(separation / 1000, 0)} km</dd>
            <dt>Ship position spread at arrival</dt><dd>{fmt(fix.arrivalPositionSigma / 1000, 0)} km RMS</dd>
            <dt>Available before arrival braking</dt><dd>{fmt(budget, 1)} m/s</dd>
            <dt>{dv > budget ? 'Proposed burn shortfall' : 'Remaining after proposed burn'}</dt><dd>{fmt(Math.abs(budget - dv), 1)} m/s</dd>
            <dt>Estimated orbit braking</dt><dd>{fmt(cap, 1)} m/s</dd>
          </dl>
          {dv > budget && <p className="callout warn" role="status">The proposed burn exceeds available fuel by {fmt(dv-budget,1)} m/s. ECHO cannot execute it. A manual burn can deliver only the available fuel; it may leave too little for arrival braking. Review the sightings, change the plan or choose to coast.</p>}
          <p className="muted">The planned-time separation is not the closest approach: an encounter may occur earlier or later. These are worksheet-based forecasts, not a confirmed miss. Coasting spends no correction fuel; it does not guarantee arrival.</p>
          <p className="muted">These forecasts assume your worksheet’s orbital paths and stellar gravity. Shared errors can still shift the encounter. The correction is applied as a single velocity change at this watch, using the thrust and direction flown in the cockpit.</p>
          {!correction && <div className="row cruise-wrap">
            <button className="btn small" disabled={!cue} onClick={() => { setDvChange(undefined); setBearingChange(undefined); }}>Use calculated burn</button>
            <button className="btn small" onClick={() => commit(commandedBurn(heading, 0), 'none')}>Coast without burning</button>
          </div>}
        </section>
        {correction ? <CorrectionControls initial={correction.craft} heading={heading} dv={dv} budget={budget}
          sensitivity={flightSensitivity(settings.flightSensitivity)} onSave={craft => save({ ...correction, craft })} onCommit={craft => commit(craft, 'manual')} /> :
          <section className="panel panel-pad stack">
            <strong>Fly the maneuver</strong>
            <p>Compare the estimated miss with the fuel you’ll need to brake at the destination.</p>
            <button className="btn primary" disabled={!(dv >= 0 && Number.isFinite(heading) && budget > 0)}
              onClick={() => save({ heading, dv, craft: correctionStart(0) })}>Pilot the burn</button>
            <button className="btn" disabled={!(dv >= 0 && dv <= budget && Number.isFinite(heading))} onClick={() => commit(burn, 'echo')}>Let ECHO execute this burn</button>
            <TransferMap outcome={outcome} sys={sys} at={at} preview={burn} /><TransferKey outcome={outcome} preview />
          </section>}
      </div>
      {correction && <details className="panel panel-pad"><summary>Estimated transfer map</summary><TransferMap outcome={outcome} sys={sys} at={at} preview={burn} /><TransferKey outcome={outcome} preview /></details>}
    </div>
    {lesson && <LessonModal id="course-correction" onClose={() => setLesson(false)} />}
  </main>;
}
