import { DistanceContext } from '../common/DistanceContext';
import { ObservationDate } from '../common/ObservationDate';
import { DATED_QUANTITIES, observationDay } from '../../game/distanceScale';
import { DAY } from '../../engine/constants';
import { Equation } from '../common/Equation';
import { useEffect, useRef, useState } from 'react';
import { PRIMARY_KEYS, QUANTITY_INFO, derivedFor, derivedDefinition, deriveAll, edgesFor, keysFor, labelFor, truthValues, type PrimaryKey, type QuantityKey } from '../../engine/chain';
import { variantOf } from '../../engine/chapters';
import { probeTruth } from '../../game/probeState';
import { sfx } from '../../game/audio';
import { fmt, fromDisplay, sig, toDisplay } from '../../game/format';
import { checkMissions, currentVariant, currentWorld } from '../../game/sim';
import { readingStats, useGame, type Screen } from '../../game/store';
import { hintsFor, nodeInfoFor } from './nodeInfo';
import { flag } from '../../game/tutorial';
import { NamesDialog } from '../Atlas';
import { useMode } from '../../game/modes';
import { CadetGoal } from '../CadetGoal';
import { PaidChecks } from './PaidChecks';
import { unlockHint } from '../../game/hints';
import { HINT_POINT_COST, scoredInputsFor } from '../../engine/scoring';
import { stellarEvidence } from '../../game/stellarFix';
import { UncertaintyBreakdown } from './UncertaintyBreakdown';
import { Icon } from '../common/Icon';
import { sheetStepActive } from '../../game/journeyGuide';
import { ViewLabel } from '../common/ViewLabel';
import './navigationVisual.css';

// Constellation layout: columns follow the solve chain from measurements to the launch.
const POS: Record<QuantityKey | 'launch', [number, number]> = {
  g: [0, 0.5],
  R1: [0, 1.5],
  P1: [0, 2.7],
  S2: [0, 3.7],
  tOpp: [0, 4.7],
  dPar: [0, 5.8],
  alpha2: [0, 6.9],
  thetaM: [0, 7.9],
  Pm: [0, 8.9],
  // Chapter 2 measures the probe flyby instead of a moon.
  vInf: [0, 7.9],
  vPeak: [0, 8.9],
  rPeri: [1.2, 9.2],
  // Chapter 4 fits the blue planet's ellipse instead of timing a synodic period.
  Porb: [0, 3.7],
  ecc: [0.9, 4.1],
  wPeri: [1.5, 4.7],
  // Chapter 7: the giant, measured like a second blue planet.
  Sg: [0, 10.1],
  tOppG: [0, 11.1],
  thetaMg: [0, 12.1],
  Pmg: [0, 13.1],
  // Chapter 8: three nearby stars (they feed the navigation fix, not the flight).
  pStarA: [4.6, 7.6],
  pStarB: [4.6, 8.6],
  pStarC: [4.6, 9.6],
  aG: [2.4, 10.6],
  Mg: [3.4, 12.2],
  M1: [1.3, 1],
  P2: [1.1, 3.2],
  ratio: [2.1, 3.6],
  a1: [2.6, 5.2],
  a2: [3.4, 4.3],
  Mstar: [3.6, 2.6],
  R2: [2.4, 6.9],
  aM: [2.2, 8.2],
  M2: [3.4, 8.2],
  launch: [4.6, 5],
};
const ROCKET_INPUTS: QuantityKey[] = ['M1', 'Mstar', 'a1', 'a2', 'tOpp', 'M2', 'R2'];

export function Sheet() {
  const s = useGame();
  const { system: sys } = currentWorld();
  const [sel, setSel] = useState<QuantityKey | 'launch'>(sys.features.stars ? 'P1' : 'g');
  const [naming, setNaming] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [view, setView] = useState<'constellation' | 'list'>('constellation');
  const [query, setQuery] = useState('');
  const [focusChain, setFocusChain] = useState(false);
  const variant = variantOf(sys.features);
  const LAUNCH_INPUTS: QuantityKey[] = variant === 'stars' ? scoredInputsFor(variant) : ROCKET_INPUTS;
  const EDGES = edgesFor(variant, s.sheet);
  const primaries = keysFor(variant);
  // Nodes this chapter's chain uses (chapter 2 has the probe instead of a moon).
  const shown = (k: QuantityKey | 'launch') =>
    k === 'launch' || (PRIMARY_KEYS as readonly string[]).includes(k) ? k === 'launch' || primaries.includes(k as PrimaryKey) : k in EDGES;
  const derived = deriveAll(s.sheet, variant);
  const est = (k: QuantityKey) => (PRIMARY_KEYS as readonly string[]).includes(k) ? s.sheet[k as PrimaryKey] : derived[k as keyof typeof derived];
  const relErr = (k: QuantityKey) => {
    const e = est(k);
    if (!e || !Number.isFinite(e.value) || !Number.isFinite(e.sigma) || e.sigma < 0) return null;
    if (k === 'tOpp') return e.sigma / sys.synodic;
    if (e.value === 0) return null;
    return Math.abs(e.sigma / e.value);
  };
  // Fit the whole constellation to the space it actually has, on every device.
  const region = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState(() => [window.innerWidth, window.innerHeight]);
  useEffect(() => {
    const el = region.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setBox(b => b[0] === el.clientWidth && b[1] === el.clientHeight ? b : [el.clientWidth, el.clientHeight]));
    observer.observe(el);
    return () => observer.disconnect();
  }, [view]);
  const wide = box[0] > box[1] * 1.1;
  const pos = (k: QuantityKey | 'launch'): [number, number] => (wide ? [POS[k][1], POS[k][0] * 1.25] : POS[k]);
  // First journey: explain the constellation once, then send the player back to camp.
  const intro = useGame(sheetStepActive);
  const nodes = (Object.keys(POS) as (QuantityKey | 'launch')[]).filter(shown);
  const positions = nodes.map(pos), xs = positions.map(p => p[0]), ys = positions.map(p => p[1]);
  const minX = Math.min(...xs) - .7, minY = Math.min(...ys) - .7;
  const graphWidth = Math.max(...xs) - minX + .7, graphHeight = Math.max(...ys) - minY + .7;
  const vb = `${minX} ${minY} ${graphWidth} ${graphHeight}`;
  // Labels stay at least ~11 px tall however small the fitted constellation is.
  const unitPx = Math.max(1, Math.min(box[0] / graphWidth, box[1] / graphHeight));
  const labelSize = Math.min(0.42, Math.max(0.24, 11 / unitPx));
  const stellar = variant === 'stars' && s.navFix ? stellarEvidence(s, sys) : null;
  const fixSupported = !!stellar && stellar.matches.length === 1 && stellar.matches[0].label === s.navFix;
  const allLaunch = LAUNCH_INPUTS.every((k) => est(k)) && (variant !== 'stars' || fixSupported);
  const dependencies = new Set<QuantityKey | 'launch'>([sel]);
  const followInputs = (key: QuantityKey | 'launch') => {
    const inputs = key === 'launch' ? LAUNCH_INPUTS : EDGES[key as keyof typeof EDGES] ?? [];
    for (const input of inputs) if (!dependencies.has(input)) { dependencies.add(input); followInputs(input); }
  };
  followInputs(sel);
  const resultText = (key: QuantityKey) => {
    const e = est(key);
    if (!e || !Number.isFinite(e.value)) return 'Not entered';
    return `${sig(toDisplay(key, e.value), 5)} ${Number.isFinite(e.sigma) ? `± ${sig(toDisplay(key, e.sigma), 2)}` : '· uncertainty unavailable'} ${QUANTITY_INFO[key].unit}`;
  };

  return (
    <div className={`tool navigation-worksheet${expanded ? ' sheet-inspection-focus' : ''}${intro ? ' sheet-intro-mode' : ''}`}>
      <div className="tool-stage" style={{ background: 'radial-gradient(ellipse at 40% 40%, #0c1630 0%, #05070f 70%)' }}>
        <div className="worksheet-viewbar panel" aria-label="Worksheet display">
          <ViewLabel kind="model" />
          <div className="row" role="group" aria-label="Worksheet view">
            <button className="btn small" aria-pressed={view === 'constellation'} onClick={() => setView('constellation')}><Icon name="sheet" size={16}/>Constellation</button>
            <button className="btn small" aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="layers" size={16}/>Quantities</button>
            {view === 'constellation' && !intro && <button className="btn small" aria-pressed={focusChain} onClick={() => setFocusChain(!focusChain)}>Focus inputs</button>}
          </div>
        </div>
        {view === 'list' ? <section className="worksheet-quantity-list" aria-label="Navigation quantities">
          <label className="field">Find a quantity<input className="input" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name or symbol"/></label>
          <p className="muted">Select a quantity to inspect or edit its evidence. Entered values and model results remain separate.</p>
          {nodes.filter(k => `${k} ${k === 'launch' ? 'launch plan navigation' : `${QUANTITY_INFO[k].symbol} ${labelFor(k, variant)}`}`.toLowerCase().includes(query.toLowerCase())).map(k => <button key={k} className={`worksheet-quantity ${sel === k ? 'selected' : ''}`} aria-pressed={sel === k} onClick={() => { setSel(k); sfx('click'); if(k !== 'launch') flag(`sheet-node-${k}`); }}>
            <span><strong>{k === 'launch' ? (variant === 'stars' ? 'Fold navigation' : 'Launch plan') : labelFor(k, variant)}</strong><span className="muted">{k === 'launch' ? 'Uses your navigation model' : `${QUANTITY_INFO[k].symbol} · ${(PRIMARY_KEYS as readonly string[]).includes(k) ? 'Your entry' : 'Derived model'}`}</span></span>
            <span className="mono">{k === 'launch' ? allLaunch ? 'Inputs available' : 'Needs more evidence' : resultText(k)}</span>
          </button>)}
          {query && !nodes.some(k => `${k} ${k === 'launch' ? 'launch plan navigation' : `${QUANTITY_INFO[k].symbol} ${labelFor(k, variant)}`}`.toLowerCase().includes(query.toLowerCase())) && <p role="status">No quantity matches. Try its name or symbol.</p>}
        </section> : <div role="region" aria-label="Navigation quantity diagram" className="worksheet-diagram-region" ref={region}>
        {!intro && <div className="worksheet-diagram-hint muted">Select a star to see what it is.</div>}
        <svg data-tut="sheet-map" viewBox={vb} preserveAspectRatio="xMidYMid meet" style={{ display:'block', width:'100%', height:'100%', minWidth:graphWidth*16, minHeight:graphHeight*16 }}>
          <defs>
            <filter id="glow" x="-1" y="-1" width="3" height="3">
              <feGaussianBlur stdDeviation="0.08" />
            </filter>
            <radialGradient id="star" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#9fd6ff" />
              <stop offset="100%" stopColor="#2a7fd4" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Constellation lines */}
          {(Object.keys(EDGES) as (keyof typeof EDGES)[]).flatMap((k) =>
            (EDGES[k] ?? []).map((src) => {
              const lit = !!est(k) && !!est(src);
              return <line opacity={focusChain && !(dependencies.has(k) && dependencies.has(src)) ? .16 : 1} className={lit ? "model-link ready" : "model-link"} key={`${src}-${k}-${est(k)?.value}-${est(src)?.value}`} x1={pos(src)[0]} y1={pos(src)[1]} x2={pos(k)[0]} y2={pos(k)[1]} stroke={lit ? 'rgba(140,200,255,0.55)' : 'rgba(140,160,200,0.13)'} strokeWidth={lit ? 0.025 : 0.015} strokeDasharray={lit ? undefined : '0.06 0.06'} />;
            }),
          )}
          {LAUNCH_INPUTS.map((k) => (
            <line key={`L-${k}`} x1={pos(k)[0]} y1={pos(k)[1]} x2={pos('launch')[0]} y2={pos('launch')[1]} stroke={est(k) ? 'rgba(255,196,107,0.45)' : 'rgba(255,196,107,0.1)'} strokeWidth={0.018} strokeDasharray={est(k) ? undefined : '0.06 0.06'} />
          ))}
          {/* Stars */}
          {nodes.map((k) => {
            const [x, y] = pos(k);
            const isLaunch = k === 'launch';
            const e = isLaunch ? null : relErr(k);
            const lit = isLaunch ? allLaunch : e !== null;
            // A sharper star means a smaller error bar.
            const fuzz = e === null ? 0.12 : Math.max(0.1, Math.min(0.42, 0.1 + 0.08 * (Math.log10(Math.max(e, 1e-5)) + 4)));
            const selected = sel === k;
            return (
              <g className="sheet-node" key={k} tabIndex={0} onFocus={e => e.currentTarget.scrollIntoView({ block:'nearest', inline:'nearest' })} role="button" aria-label={`${isLaunch ? (variant === 'stars' ? 'Fold navigation' : 'Launch plan') : QUANTITY_INFO[k].symbol}: ${lit ? 'estimate available' : 'not yet entered'}`} aria-pressed={selected} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSel(k); sfx('click'); flag(`sheet-node-${k}`); } }} data-tut={`sheet-node-${k}`} onClick={() => (setSel(k), sfx('click'), flag(`sheet-node-${k}`))} style={{ cursor: 'pointer' }}>
                <circle cx={x} cy={y} r={0.42} fill="transparent" />
                <circle className="sheet-node-focus" cx={x} cy={y} r={0.3} fill="none" strokeWidth={3} vectorEffect="non-scaling-stroke" />
                {lit && <circle cx={x} cy={y} r={fuzz * 1.6} fill={isLaunch ? 'rgba(255,196,107,0.5)' : 'url(#star)'} filter="url(#glow)" opacity={0.9} />}
                <circle cx={x} cy={y} r={lit ? 0.07 : 0.05} fill={lit ? (isLaunch ? '#ffc46b' : '#fff') : 'rgba(150,165,200,0.35)'} />
                {selected && <circle cx={x} cy={y} r={0.2} fill="none" stroke="#ffc46b" strokeWidth={0.02} />}
                <text x={x} y={y + 0.16 + labelSize} textAnchor="middle" fontSize={labelSize} fill={lit ? '#e8eefc' : 'rgba(150,165,200,0.6)'} fontFamily="Space Grotesk" fontWeight={600}>
                  {isLaunch ? (variant === 'stars' ? 'FOLD' : 'LAUNCH') : QUANTITY_INFO[k].symbol}
                </text>
              </g>
            );
          })}
        </svg>
        </div>}
      </div>
      <div className="tool-side">
        {intro ? <section className="panel panel-pad stack sheet-intro" aria-label="What the constellation is">
          <h2>The constellation</h2>
          <p>Your way home. Each star is one number the flight needs.</p>
          <ul>
            <li><b>Measured</b> ({wide ? 'top row' : 'left column'}): you get these with the camp instruments, like gravity (g) at the pendulum.</li>
            <li><b>Worked out:</b> the Sheet calculates these from your measurements. Lines show what feeds what.</li>
            <li><b>LAUNCH:</b> when every star joined to it is lit, you can plan the flight.</li>
          </ul>
          <p className="muted">A star lights up once it has a value. A smaller glow means a smaller error.</p>
          <button className="btn primary" onClick={() => { s.set({ journeySheetSeen: true }); s.go('hub'); }}>Back to camp</button>
        </section> : <>
        <CadetGoal inTool />
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn small ghost" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show constellation' : 'Expand worksheet view'}</button></div>
        <div className="panel panel-pad hide-phone">
          <div className="row between">
            <h2 style={{ fontSize: 16 }}>Progress sheet</h2>
            <button className="btn small ghost" onClick={() => setNaming(true)}>
              ✎ Name this system
            </button>
          </div>
          <div className="muted" style={{ fontSize: 12 }}>
            Every star is a quantity. Entered ones light up; sharper stars have smaller entered error bars. Lines show dependencies. Precision does not certify accuracy.
          </div>
        </div>
        {sel === 'launch' ? (
          <div className="panel panel-pad stack">
            <h2>{variant === 'stars' ? 'Fold navigation' : 'Launch plan'}</h2>
            <div className="muted" style={{ fontSize: 13 }}>Needs: {LAUNCH_INPUTS.map((k) => QUANTITY_INFO[k].symbol).join(', ')}</div>
            {LAUNCH_INPUTS.map((k) => (
              <div key={k} className="row between" style={{ fontSize: 13 }}>
                <span>{labelFor(k, variant)}</span>
                <span className={est(k) ? 'green' : 'faint'}>{est(k) ? '✓' : 'missing'}</span>
              </div>
            ))}
            {variant === 'stars' && <>
              <div className="row between" style={{ fontSize:13 }}><span>Independent location fix</span><span className={fixSupported?'green':'faint'}>{fixSupported?'✓ confirmed':'needs confirmation'}</span></div>
              <p className="muted">Confirm one supported location in the Stars catalogue. The fold uses these seven measurements; the other planetary measurements are optional.</p>
            </>}
            <button className="btn primary" disabled={!allLaunch} onClick={() => s.go('launch')}>
              {variant === 'stars' ? 'Open fold navigation' : 'Open launch planner'}
            </button>
          </div>
        ) : (
          <NodePanel key={sel} k={sel} derivedEst={derived} onSelectInput={setSel} />
        )}
        <Checks />
        <button className="btn small ghost show-phone-block" onClick={() => setNaming(true)}>
          ✎ Name this system
        </button>
        </>}
      </div>
      {naming && <NamesDialog onClose={() => setNaming(false)} />}
    </div>
  );
}

function NodePanel({ k, derivedEst, onSelectInput }: { k: QuantityKey; derivedEst: ReturnType<typeof deriveAll>; onSelectInput: (key: PrimaryKey) => void }) {
  const s = useGame();
  const { system: sys } = currentWorld();
  const info = QUANTITY_INFO[k];
  const variant = variantOf(sys.features);
  const node = nodeInfoFor(k, variant);
  const HINTS_K = hintsFor(k, variant);
  const isPrimary = (PRIMARY_KEYS as readonly string[]).includes(k);
  const e = isPrimary ? s.sheet[k as PrimaryKey] : derivedEst[k as keyof typeof derivedEst];
  const hintLevel = s.hintsSeen?.[k] ?? 0;
  const mode = useMode();
  const scoredHints = mode.hintsCost && !s.settings.freeRoam && !s.tutorial.active;
  const maxHints = Math.min(HINTS_K.length, mode.hints);
  const stats = isPrimary ? readingStats(s.readings, k as PrimaryKey) : null;

  const edit = (field: 'value' | 'sigma', text: string) => {
    const v = Number(text);
    if (!Number.isFinite(v)) return;
    const cur = s.sheet[k as PrimaryKey] ?? { value: NaN, sigma: NaN };
    const next = { ...cur, [field]: fromDisplay(k, v) };
    if (Number.isFinite(next.value) && next.sigma > 0) s.setSheet(k as PrimaryKey, next);
    else s.setSheet(k as PrimaryKey, { ...next, sigma: next.sigma > 0 ? next.sigma : Math.abs(next.value) * 0.01 });
    checkMissions();
  };

  return (
    <div className="panel panel-pad stack" data-tut="sheet-panel">
      <div className="row between">
        <h2>
          {info.symbol} <span className="muted" style={{ fontSize: 14, fontWeight: 500 }}>{labelFor(k, variant)}</span>
        </h2>
      </div>
      <div className="row"><ViewLabel kind="model" /><span className="muted">{isPrimary ? 'Your entered estimate' : 'Derived from your estimates'}</span></div>
      <div className="muted" style={{ fontSize: 13 }}>{node.what}</div>
      {s.settings.formulas && node.formula && <div className="formula"><Equation text={node.formula} /></div>}

      {isPrimary ? (
        <>
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <div className="field" style={{ flex: 1.3 }}>
              <label>Value ({info.unit})</label>
              <input aria-label={`${info.symbol} value in ${info.unit}`} key={`v-${k}-${e?.value}`} className="input" inputMode="decimal" defaultValue={e ? sig(toDisplay(k, e.value), 7) : ''} onBlur={(ev) => edit('value', ev.target.value)} />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>± error</label>
              <input aria-label={`${info.symbol} uncertainty in ${info.unit}`} key={`s-${k}-${e?.sigma}`} className="input" inputMode="decimal" defaultValue={e ? sig(toDisplay(k, e.sigma), 3) : ''} onBlur={(ev) => edit('sigma', ev.target.value)} />
            </div>
          </div>
          {s.settings.freeRoam && s.settings.showTruth && (
            <div className="callout tip" style={{ margin: 0, fontSize: 13 }}>
              <b>Sandbox · true value</b>
              {sig(toDisplay(k, truthValues(sys, s.sheet, probeTruth(s))[k]), 6)} {info.unit}
            </div>
          )}
          {DATED_QUANTITIES.includes(k as PrimaryKey) && <>
            <ObservationDate at={e?.at} />
            <label className="field">Elapsed observing day (optional; 0 = expedition Day 1)<input className="input" aria-label="Elapsed observing day" type="number" step="any" key={`at-${k}-${e?.at}`} defaultValue={e?.at !== undefined && Number.isFinite(e.at) ? Number((e.at / DAY).toFixed(4)) : ''} disabled={!e} onBlur={(ev) => {
              if (!e) return;
              const text = ev.target.value, day = Number(text);
              if (text !== '' && (!Number.isFinite(day) || !Number.isFinite(day * DAY))) return;
              s.setSheet(k as PrimaryKey, { ...e, at: text === '' ? undefined : day * DAY }); checkMissions();
            }} /></label>
          </>}
          {stats && DATED_QUANTITIES.includes(k as PrimaryKey) && <div className="faint">{stats.n} kept dated observation{stats.n === 1 ? '' : 's'} in the instrument log. Use the selected observation with its own date; changing quantities from different dates are not averaged.</div>}
          {stats && !DATED_QUANTITIES.includes(k as PrimaryKey) && (
            <div className="muted" style={{ fontSize: 12 }}>
              Log: {stats.n} kept reading{stats.n > 1 ? 's' : ''}, mean {sig(toDisplay(k, stats.mean), 5)}
              {stats.n > 1 ? `, scatter-based error ±${sig(toDisplay(k, stats.se), 2)}` : ''} {info.unit}
              {stats.revisions > 0 ? ` · ${stats.revisions} earlier mark/timing revision(s) excluded from this average.` : ''}
              {stats.n > 1 ? ' This scatter estimate assumes independent repeats of a stable quantity; different timestamps alone do not establish independence.' : ''}
            </div>
          )}
          {node.tool && (
            <button className="btn small" onClick={() => s.go(node.tool as Screen)}>
              Go to {node.toolName}
            </button>
          )}
        </>
      ) : (
        <>
          <div className="readout small">{e ? `${sig(toDisplay(k, e.value), 5)} ${Number.isFinite(e.sigma) ? `± ${sig(toDisplay(k, e.sigma), 2)}` : '· uncertainty unavailable'} ${info.unit}` : 'not yet computable'}</div>
          <div className="muted" style={{ fontSize: 12 }}>
            Computed by ECHO from: {[...new Set(derivedDefinition(s.sheet, k as keyof ReturnType<typeof derivedFor>, variant)?.inputs ?? [])].map((i) => QUANTITY_INFO[i].symbol).join(', ')}. Entered errors propagate using an independent-input, first-order approximation.
          </div>
          {e && Number.isFinite(e.sigma) && e.value !== 0 && <div className="muted" style={{ fontSize: 12 }}>Relative uncertainty: {fmt((100 * e.sigma) / Math.abs(e.value), 2)}%</div>}
          <UncertaintyBreakdown sheet={s.sheet} quantity={k as keyof ReturnType<typeof derivedFor>} variant={variant} onSelectInput={onSelectInput} />
        </>
      )}

      {['dPar', 'a1', 'a2', 'aG', 'Mstar', 'R2', 'aM', 'M2', 'Mg'].includes(k) && <DistanceContext sheet={s.sheet} variant={variant} />}
      {['R2', 'aM', 'Mg'].includes(k) && <div className="observation-date">Angular observation · {observationDay(s.sheet[k === 'R2' ? 'alpha2' : k === 'Mg' ? 'thetaMg' : 'thetaM']?.at)}</div>}
      <hr className="sep" />
      <div data-tut="sheet-hints" className="stack">
      {maxHints > 0 ? (
        <>
          <div className="row between">
            <b style={{ fontSize: 13 }}>Hints</b>
            <span className="faint" style={{ fontSize: 12 }}>{mode.hintsCost ? scoredHints ? `${HINT_POINT_COST} points per level` : 'unscored practice' : 'free in this mode'}</span>
          </div>
          <div className="faint" style={{ fontSize: 12 }}>Unlocked hints{scoredHints ? ' and their score costs' : ''} persist through checkpoint loads and rewinds in this expedition. Reading an unlocked hint again is free.</div>
          {HINTS_K.slice(0, hintLevel).map((h, i) => (
            <div key={i} className="hint">{h}</div>
          ))}
          {hintLevel < maxHints && (
            <button
              className="btn small"
              onClick={() => { if (unlockHint(k, hintLevel + 1)) sfx('click'); }}
            >
              {['Nudge me', 'How is it measured?', 'Show me the first step'][hintLevel]}
            </button>
          )}
        </>
      ) : (
        <div className="faint" style={{ fontSize: 12 }}>No hints in {mode.name} mode. The lessons in the Codex are always open.</div>
      )}
      {e && <PaidChecks quantity={k} estimate={e} />}
      </div>
    </div>
  );
}

/** Free consistency checks: they never reveal the truth, only whether your numbers hang together. */
function Checks() {
  const s = useGame();
  const d = deriveAll(s.sheet, currentVariant());
  const rows: { name: string; text: string; ok: boolean | null }[] = [];
  if (d.M1 && s.sheet.R1) {
    const rho = d.M1.value / ((4 / 3) * Math.PI * s.sheet.R1.value ** 3) / 1000;
    rows.push({ name: 'Home planet density', text: `${fmt(rho, 2)} g/cm³ (rocky worlds: 3–8)`, ok: rho > 3 && rho < 8 });
  }
  if (d.M2 && d.R2) {
    const rho = d.M2.value / ((4 / 3) * Math.PI * d.R2.value ** 3) / 1000;
    rows.push({ name: 'Blue planet density', text: `${fmt(rho, 2)} g/cm³ (rocky worlds: 3–8)`, ok: rho > 3 && rho < 8 });
  }
  if (d.Mstar) {
    const m = d.Mstar.value / 1.989e30;
    rows.push({ name: 'Star mass', text: `${fmt(m, 2)} solar masses (stars like this: 0.5–1.5)`, ok: m > 0.5 && m < 1.5 });
  }
  const g = s.sheet.g?.value;
  if (g) rows.push({ name: 'Escape speed estimate', text: s.sheet.R1 ? `${fmt(Math.sqrt(2 * g * s.sheet.R1.value) / 1000, 2)} km/s` : 'needs R₁', ok: null });
  if (!rows.length) return null;
  return (
    <div className="panel panel-pad stack" data-tut="sheet-checks">
      <b>Consistency checks</b>
      <div className="faint" style={{ fontSize: 12 }}>Free. They never reveal the truth — only whether your numbers hang together.</div>
      {rows.map((r) => (
        <div key={r.name} className="row between" style={{ fontSize: 13 }}>
          <span>{r.name}</span>
          <span className={r.ok === null ? 'mono' : r.ok ? 'mono green' : 'mono red'}>{r.text}</span>
        </div>
      ))}
    </div>
  );
}
