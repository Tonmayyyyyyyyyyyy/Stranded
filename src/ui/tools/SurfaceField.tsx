import { CREW, dutyOperator } from '../../game/narrativeState';
import { dutyNote } from '../../game/narrative';
import { rawRemaining, recoverRidgeCache, ridgeCacheKnown, RIDGE_CACHE_WATER, WATER_CAPACITY } from '../../game/economy';
import { MinerControls, MotionControl } from './ResourceWorkshop';
import { useMemo, useState } from 'react';
import { DEG } from '../../engine/constants';
import { siteLocation } from '../../engine/flightSites';
import { estimateIce, sampleIce, waterFraction, type IceCore } from '../../engine/iceProspecting';
import { starAltitude } from '../../engine/sky';
import { coordinateAt, type IceDeposit, type SurfaceLocation } from '../../engine/surfaceRegion';
import type { StarSystem } from '../../engine/types';
import { clock } from '../../game/clock';
import { fmt } from '../../game/format';
import { fieldNote } from '../../game/surfaceMissions';
import { remainingIce, terrainFor } from '../../game/surface';
import { useGame } from '../../game/store';
import { LessonModal } from '../tutorial/Tutorial';

export function IceCoreReadout({ cores }: { cores: IceCore[] }) {
  const estimate = useMemo(() => estimateIce(cores), [cores]);
  if (!estimate) return null;
  return <section className="stack ice-core-readout">
    <div className="ice-core-columns" role="img" aria-label="Extracted core samples with depth to ice and water mass fraction">
      {cores.map((core, index) => <div key={index} title={`${fmt(core.depth, 2)} m to ice`}>
        <span className="ice-core-tube" style={{ '--core-top': `${Math.min(82, 10 + core.depth * 31)}%`, '--core-water': Math.max(.18, waterFraction(core)) } as React.CSSProperties} />
        <span>Core {index + 1}</span>
      </div>)}
    </div>
    <p className="resource-core-status">Sample sleeves are schematic. The measured depths and weighed water fractions are listed below.</p>
    <table className="ice-core-table"><thead><tr><th>Core</th><th>Depth to ice</th><th>Wet mass</th><th>Dry mass</th><th>Water</th></tr></thead>
      <tbody>{cores.map((core,index) => <tr key={index}><th>{index + 1}</th><td>{fmt(core.depth, 2)} m</td><td>{core.wetMass} g</td><td>{core.dryMass} g</td><td>{fmt(waterFraction(core) * 100, 1)}%</td></tr>)}</tbody></table>
    <dl className="kv">
      <dt>Mean depth</dt><dd>{fmt(estimate.depth, 2)} ± {fmt(estimate.depthSigma, 2)} m</dd>
      <dt>Mean water fraction</dt><dd>{fmt(estimate.fraction * 100, 1)} ± {fmt(estimate.fractionSigma * 100, 1)}%</dd>
    </dl>
  </section>;
}

export function IceFieldPanel({ sys, deposit, roverHere, campHere, busy, onMine, onHaul, haulInfo, repeats, changeRepeats }: {
  sys: StarSystem; deposit: IceDeposit; roverHere: boolean; campHere: boolean; busy: boolean;
  onMine: () => void; onHaul?: () => void; haulInfo?: string; repeats: number; changeRepeats: (value: number) => void;
}) {
  const state = useGame();
  const [lesson, setLesson] = useState(false);
  const [coreStroke, setCoreStroke] = useState<{ deposit: string; travel: number }>();
  const survey = state.surface.surveyed?.[deposit.id];
  const cores = survey?.cores ?? [];
  const seen = (state.surface.scanned ?? []).includes(deposit.id) || deposit.id === 'starter';
  const stock = remainingIce(state.surface, deposit);
  const raw = rawRemaining(state, deposit);
  const economy = state.surface.economy;
  const index = Number(deposit.id.split('-')[1]) || 0;
  function core() {
    if (busy || (!roverHere && !campHere)) return;
    const s = useGame.getState();
    const prev = s.surface.surveyed?.[deposit.id];
    const prior = prev?.cores ?? [];
    if (prior.length >= 5) return;
    const distance = deposit.x + (prior.length ? (prior.length % 2 ? -1 : 1) * Math.floor((prior.length + 1) / 2) * 35 : 0);
    const next = [...prior, sampleIce(deposit, sys.seed ^ (index * 563), prior.length)];
    const observer = siteLocation(sys, 'home', { ...coordinateAt(sys, s.camp?.x ?? 0, distance), height: terrainFor(sys).height(distance) }, deposit.id);
    const sf = { ...s.surface, surveyed: { ...s.surface.surveyed, [deposit.id]: {
      at: clock.t, observers: [...prev?.observers ?? [], observer], cores: next, estimate: estimateIce(next)!,
    } } };
    useGame.setState({ surface: prior.length ? sf : fieldNote(sf, clock.t, 'Ice core logged', 'Measured the depth to ice and weighed a sample before and after drying.') });
  }
  if (!seen) return null;
  return <section className="panel panel-pad stack surface-card" aria-label="Ice prospecting">
    <div className="row between surface-wrap"><h3>{deposit.id === 'starter' ? 'Landing basin ice' : deposit.exposed ? 'Exposed ice' : 'Buried ice signature'}</h3>
      <button className="btn small" onClick={() => setLesson(true)}>Practice in Flight School</button></div>
    {!stock ? <p>This deposit has been worked out. Look for another scanner return.</p> : <p>{deposit.exposed ? 'Frost and exposed ice mark this seam.' : 'The scanner suggests ice. Take a core to estimate depth and water fraction.'}</p>}
    {cores.length ? <IceCoreReadout cores={cores} /> : null}
    {economy && <dl className="kv"><dt>Raw material remaining</dt><dd>{fmt(raw,0)} kg</dd>
      <dt>Recoverable water</dt><dd>{survey ? `about ${fmt(raw * survey.estimate.fraction,0)} ± ${fmt(raw * survey.estimate.fractionSigma,0)} kg` : 'Take a core to estimate'}</dd></dl>}
    <div className="row surface-wrap">
      {(!economy || cores.length > 0) && <button className="btn small" disabled={busy || (!roverHere && !campHere) || !stock || cores.length >= 5} onClick={core}>{cores.length ? 'Take another core' : 'Take an ice core'}</button>}
      {!economy && (campHere || roverHere) && <button className="btn primary small" disabled={busy || !stock || (!deposit.exposed && !cores.length)} onClick={onMine}>Extract one load</button>}
      {!economy && onHaul && <button className="btn small" disabled={busy || !stock || (!deposit.exposed && !cores.length)} onClick={onHaul}>Haul a load</button>}
    </div>
    {economy && !cores.length && (roverHere || campHere) && stock > 0 && <MotionControl key={deposit.id} label="Seat the corer and draw a sample"
      disabled={busy} onMotion={travel => {
        const previous = coreStroke?.deposit === deposit.id ? coreStroke.travel : 0;
        const next = Math.min(1, previous + travel);
        setCoreStroke({ deposit: deposit.id, travel: next });
        if (next >= .95) core();
      }} />}
    {economy && <MinerControls sys={sys} deposit={deposit} enabled={!busy && roverHere && (deposit.exposed || !!cores.length)}
      docked={state.surface.roverX === null && !busy} />}
    {economy && onHaul && <div className="row surface-wrap">
      <label className="field">Repeat hauls<select className="input" value={repeats} onChange={event => changeRepeats(Number(event.target.value))}>
        {[1,2,3,5,10].map(count => <option key={count} value={count}>{count}</option>)}</select></label>
      <button className="btn small" onClick={onHaul}>Delegate ice haul · {CREW[dutyOperator(state,'geology')].name}</button>
    </div>}
    {onHaul && <p className="faint">{dutyNote(state,'geology')}</p>}
    {haulInfo && <p className="muted">{haulInfo}</p>}
    {lesson && <LessonModal id="ice-prospecting" onClose={() => setLesson(false)} />}
  </section>;
}

export function SurfaceSitePanel({ sys, site, at, nearby }: { sys: StarSystem; site: SurfaceLocation; at: number; nearby: boolean }) {
  const s = useGame();
  const [latch, setLatch] = useState(0);
  const cache = site.id === 'blue-dusk' && s.surface.economy && ridgeCacheKnown(s) ? s.surface.economy : undefined;
  const ground = terrainFor(sys).height(site.x);
  const coords = coordinateAt(sys, s.camp?.x ?? 0, site.x);
  const sun = starAltitude(sys, at, coords) / DEG;
  const view = site.kind === 'ridge' || site.kind === 'survey';
  return <section className="panel panel-pad stack surface-card" aria-label="Regional site details">
    <h3>{site.label}</h3>
    <p>{site.description}</p>
    {site.kind !== 'edge' && <dl className="kv">
      <dt>Latitude</dt><dd>{fmt(Math.abs(coords.lat / DEG), 2)}° {coords.lat < 0 ? 'S' : 'N'}</dd>
      <dt>Elevation</dt><dd>{fmt(ground, 0)} m</dd>
      <dt>Sun altitude now</dt><dd>{fmt(sun, 1)}°</dd>
    </dl>}
    {cache && <div className="stack resource-miner" aria-label="Halcyon ridge cache">
      <b>Halcyon service cache</b>
      {cache.ridgeCache ? <p className="muted">The recovery supplies have been collected.</p> :
        <><p>{nearby ? 'Move the service latch to open the sealed compartment.' : 'The toolbox record points to a sealed compartment here.'}</p>
          {cache.water + RIDGE_CACHE_WATER > WATER_CAPACITY ? <p className="muted">Leave room for {RIDGE_CACHE_WATER} kg of sealed water in camp storage.</p> :
            nearby && <MotionControl label="Work the cache latch" onMotion={travel => {
              const next = Math.min(1, latch + travel);
              setLatch(next);
              if (next >= .9) useGame.setState(recoverRidgeCache(useGame.getState(), clock.t));
            }} />}
        </>}
    </div>}
    {view && <button className="btn small" disabled={!nearby} onClick={() => {
      const current = useGame.getState();
      useGame.setState({ screen: 'observatory', surface: { ...current.surface, outpost: { id: site.id, x: site.x, at: clock.t, sights: current.surface.outpost?.sights ?? 0, active: true } } });
    }}>Observe from this site</button>}
    {(site.kind === 'relay' || site.id === 'high-plateau') && <p className="muted">Park here in sunlight to recharge the rover. Automated trips also budget time for portable solar charging.</p>}
  </section>;
}

export function FieldLog() {
  const sf = useGame(s => s.surface);
  const [expanded, setExpanded] = useState(false);
  const tasks = [
    { title: 'Survey three ice deposits', done: Object.keys(sf.surveyed ?? {}).length >= 3, state: `${Object.keys(sf.surveyed ?? {}).length}/3 core surveys` },
    { title: 'Observe from a ridge', done: (sf.outpost?.sights ?? 0) > 0, state: 'Park beside an overlook and keep a telescope sighting.' },
    { title: 'Process recovered water', done: (sf.economy?.processed ?? 0) > 0 || (sf.fieldLog ?? []).some(f => f.title === 'Ice processed' || f.title === 'Hop tank refilled'), state: 'Extract one load and run the fuel plant.' },
    { title: 'Explore the region', done: (sf.visited?.length ?? 0) >= 4, state: `${sf.visited?.length ?? 0}/4 named sites` },
    { title: 'Tow the habitat', done: (sf.tows ?? 0) > 0, state: 'Pack the camp and redeploy it at a new site.' },
    { title: 'Land within 10 m of your pad', done: (sf.hopHistory ?? []).some(h => (h.precision ?? Infinity) <= 10), state: 'Fly a clean manual surface hop.' },
    { title: 'Recover the Halcyon survey cache', done: sf.collected.includes('halcyon-survey-cache'), state: 'Explore the debris field with the rover scanner.' },
    { title: 'Survey a local find', done: sf.collected.some(id => id.startsWith('meteorite')), state: 'Locate a meteorite and collect it.' },
  ];
  const shown = expanded ? tasks : [...tasks.filter(task => !task.done), ...tasks.filter(task => task.done)].slice(0,3);
  return <section className="panel panel-pad stack surface-card" aria-label="Optional surface goals">
    <h3>Field log</h3>
    <ol className="surface-goals">{shown.map(task => <li key={task.title}><strong>{task.done ? '✓ ' : ''}{task.title}</strong><span>{task.state}</span></li>)}</ol>
    <button className="btn small" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show next three goals' : 'See all optional goals'}</button>
    {!!sf.fieldLog?.length && <details><summary>Recent field notes</summary><ul>{sf.fieldLog.slice(0,8).map((note,i) =>
      <li key={`${note.at}-${i}`}><b>{note.title}</b> · {note.detail}</li>)}</ul></details>}
  </section>;
}
