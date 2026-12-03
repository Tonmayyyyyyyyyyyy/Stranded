import { fitOrbitInWorker } from '../../game/orbitFitWorker';
import { automaticFitsAllowed } from '../../game/challenges';
// Chapter 7: the giant, measured like a second blue planet — its retrograde
// loops give its synodic period and opposition date (Kepler's method sharpens
// both), and its big moon weighs it. Its mass decides how hard it bends our path.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ARCSEC, DAY, DEG } from '../../engine/constants';
import { type OrbitFit } from '../../engine/orbitfit';
import { moonFit, trackedPhase } from '../../game/fits';
import { fmt } from '../../game/format';
import { checkMissions, currentWorld } from '../../game/sim';
import { opticalStatus } from '../../game/observing';
import { ObservingStatus } from '../common/ObservingStatus';
import { useGame } from '../../game/store';
import { sfx } from '../../game/audio';
import { Chart, unwrapDeg } from '../common/Chart';
import { Formula, SendToSheet } from '../common/sheetBits';
import { toast, useGameTime } from '../common/widgets';

export function GiantPanel() {
  const s = useGame();
  const manual = !automaticFitsAllowed(s);
  const t = useGameTime(4);
  const [cursor, setCursor] = useState<number | null>(null);
  const [fit, setFit] = useState<OrbitFit | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const cancel = () => { pending.current?.abort(); pending.current = null; setBusy(false); };
  const [band, setBand] = useState<[number, number] | null>(null);
  const days = s.trackG.map((o) => o.at / DAY);
  const lon = unwrapDeg(s.trackG.map((o) => o.v / DEG));
  const pts = days.map((x, i) => ({ x, y: lon[i] }));
  const picks = [...s.oppPicksG].sort((a, b) => a - b);
  const Sloop = picks.length >= 2 ? (picks[picks.length - 1] - picks[0]) / (picks.length - 1) : null;
  const P1 = s.sheet.P1?.value;

  const runFit = async () => {
    if (manual || !P1 || !picks.length || busy) return;
    const guess = Sloop ? 1 / (1 / P1 - 1 / Sloop) : undefined;
    const controller = new AbortController(); pending.current = controller; setBusy(true);
    try {
      const result = await fitOrbitInWorker(s.trackG.map(o => ({ t: o.at, lon: o.v })), P1, picks[picks.length - 1], guess, true, controller.signal);
      if (!controller.signal.aborted) setFit(result.circle);
    } catch (error) {
      if (!controller.signal.aborted) toast(error instanceof Error ? error.message : 'Orbit fitting could not complete.');
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(false); }
    }
  };
  const SgFit = fit && P1 ? 1 / (1 / P1 - 1 / fit.P2) : null;

  // The giant's moon.
  const mpts = s.moonTrackG.map((o) => ({ x: o.at / DAY, y: o.v / ARCSEC }));
  const used = mpts.filter((p) => !band || (p.x >= band[0] && p.x <= band[1]));
  const span = used.length ? used[used.length - 1].x - used[0].x : 0;
  // The line of sight turns as the giant moves in our sky: the fit uses the giant's own
  // tracked longitude to correct the changing viewing direction; it remains a candidate fit.
  const mfit = useMemo(() => {
    if (manual || used.length < 12 || span >= 120) return null;
    return moonFit(used.map((p) => p.x), used.map((p) => p.y), 2, 200, trackedPhase(s.trackG), true);
    // Refit only when the data or the chosen stretch changes.
  }, [manual, band, s.moonTrackG.length, s.trackG.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const mid = used.length ? 0.5 * (used[0].x + used[used.length - 1].x) : 0;

  return (
    <div className="stack">
      {manual && <p className="callout tip">Fit by hand · the tracker and moon charts remain available. Enter the parameters from your chart work on the sheet.</p>}
      {busy && <button className="btn small" onClick={cancel}>Cancel fitting</button>}
      <div className="panel panel-pad stack">
        <b>The giant</b>
        <div className="muted" style={{ fontSize: 13 }}>
          The brightest steady light in the night sky. Its gravity can fling us outwards — if we know where it will be and how heavy it is.
        </div>
        <button className={`btn ${s.trackGOn ? '' : 'primary'}`} onClick={() => (s.set({ trackGOn: !s.trackGOn }), checkMissions())}>
          {s.trackGOn ? 'Giant tracker: ON (nightly, moon 8×/day)' : 'Turn on the giant tracker'}
        </button>
        <ObservingStatus status={opticalStatus(currentWorld().system, s, t, 'giant-track')} />
        {pts.length > 1 && (
          <Chart
            series={[{ pts, color: '#ffe6b8', kind: 'dots' }]}
            markers={picks.map((p, i) => ({ x: p / DAY, color: '#5be3a4', label: `opp ${i + 1}` }))}
            cursor={cursor}
            onCursor={setCursor}
            xLabel="day"
            yLabel="giant longitude (°)"
            xFmt={(x) => x.toFixed(0)}
            yFmt={(y) => y.toFixed(1)}
          />
        )}
        {cursor !== null && (
          <div className="row between">
            <span className="mono">day {fmt(cursor, 2)}</span>
            <button
              className="btn primary small"
              onClick={() => {
                s.set({ oppPicksG: [...s.oppPicksG, cursor * DAY] });
                setCursor(null);
                sfx('good');
                setTimeout(checkMissions, 0);
              }}
            >
              Mark the giant’s opposition here
            </button>
          </div>
        )}
        {picks.map((p, i) => (
          <div key={p} className="row between">
            <span>
              Opposition {i + 1}: <span className="mono">day {fmt(p / DAY, 2)}</span>
            </span>
            <button className="btn small ghost" onClick={() => s.set({ oppPicksG: s.oppPicksG.filter((x) => x !== p) })}>
              ✕
            </button>
          </div>
        ))}
        {picks.length > 0 && (
          <>
            <b>By eye, from the loops</b>
            <SendToSheet k="tOppG" value={picks[picks.length - 1]} />
            {Sloop && <SendToSheet k="Sg" value={Sloop} label={`Send S_G = ${fmt(Sloop / DAY, 2)} days`} />}
          </>
        )}
      </div>

      {!manual && picks.length > 0 && P1 && s.trackG.length >= 12 && (
        <div className="panel panel-pad stack">
          <b>Sharper: Kepler’s method</b>
          <div className="muted" style={{ fontSize: 13 }}>
            Eyeballing the middle of a loop is good to a day or two. A slingshot needs better: the giant has to be exactly where we expect it, years from
            now. Fitting its whole track pins its year and its opposition far more tightly.
          </div>
          <button className="btn" disabled={busy} onClick={runFit}>
            {fit ? 'Refit' : 'Fit the giant’s orbit'}
          </button>
          {fit && SgFit && (
            <>
              <dl className="kv">
                <dt>Its year P_G</dt>
                <dd className="blue">{fmt(fit.P2 / DAY, 2)} days</dd>
                <dt>Opposition (fitted)</dt>
                <dd className="blue">
                  day {fmt(fit.tOppFit / DAY, 2)} ± {fmt(fit.sigmaTOpp / DAY, 2)}
                </dd>
                <dt>Synodic period S_G</dt>
                <dd className="blue">{fmt(SgFit / DAY, 2)} days</dd>
              </dl>
              <Formula>1/S_G = 1/P₁ − 1/P_G</Formula>
              <SendToSheet k="tOppG" value={fit.tOppFit} spread={fit.sigmaTOpp} />
              <SendToSheet k="Sg" value={SgFit} spread={(SgFit * SgFit * fit.sigmaP2) / (fit.P2 * fit.P2)} />
            </>
          )}
        </div>
      )}

      <div className="panel panel-pad stack">
        <b>The giant’s moon</b>
        <div className="muted" style={{ fontSize: 13 }}>
          A big moon swings east and west of the giant. Its swing and period weigh the giant with Kepler’s third law, exactly as for the blue planet. The camera skips frames obscured by the giant or in total shadow.
        </div>
        {mpts.length > 1 && (
          <Chart
            series={[
              { pts: mpts, color: '#d9d2c3', kind: 'dots', faded: (p) => !!band && (p.x < band[0] || p.x > band[1]) },
              ...(mfit && used.length
                ? [{ pts: Array.from({ length: 200 }, (_, i) => ({ x: used[0].x + (span * i) / 199, y: mfit.model(used[0].x + (span * i) / 199) })), color: '#ffe6b8', kind: 'line' as const }]
                : []),
            ]}
            xLabel="day"
            yLabel="moon offset (″)"
            band={band}
            onBand={setBand}
            brushMode="band"
            yFmt={(y) => y.toFixed(0)}
          />
        )}
        {mpts.length > 1 && span >= 120 && <div className="amber" style={{ fontSize: 13 }}>Drag across a stretch of at most ~120 days to fit.</div>}
        {mpts.length > 1 && span < 120 && <div className="faint" style={{ fontSize: 12 }}>Best: about two of the moon’s swings (60–100 days) with the giant tracked too — the fit allows for the giant moving across our sky and coming nearer or going away.</div>}
        {mfit && (
          <>
            <dl className="kv">
              <dt>Greatest elongation θ_G</dt>
              <dd className="blue">{fmt(mfit.amplitude, 1)}″</dd>
              <dt>Period P_G(moon)</dt>
              <dd className="blue">{fmt(mfit.period, 3)} days</dd>
            </dl>
            <p className="faint">This local fit is a candidate. Gaps, changing distance and opposite orbital directions can leave other periods plausible. Fit errors include heuristic model allowances, not calibrated confidence limits; compare different observing dates.</p>
            <Formula>M_G = 4π² (d_G tan θ_G)³ / (G P²)</Formula>
            <SendToSheet k="thetaMg" value={mfit.amplitude * ARCSEC} at={mid * DAY} spread={mfit.sigmaAmplitude * ARCSEC} spreadLabel="Estimated fit error with heuristic model allowances (not calibrated confidence)" />
            <SendToSheet k="Pmg" value={mfit.period * DAY} spread={mfit.sigmaPeriod * DAY} spreadLabel="Estimated fit error with heuristic model allowances (not calibrated confidence)" />
          </>
        )}
      </div>
    </div>
  );
}
