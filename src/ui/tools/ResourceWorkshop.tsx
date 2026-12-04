import { CREW, dutyOperator } from '../../game/narrativeState';
import { dutyNote } from '../../game/narrative';
import { useMemo, useRef, useState } from 'react';
import { DEG, HOUR } from '../../engine/constants';
import { MAIN_DRY_KG, propellantDv, ROVER_BIN_KG, H2_SHARE, O2_CREW_DAY, O2_PERSON_DAY, O2_SHARE, ROVER_KWH_PER_EQUIVALENT_M,
  matchedPropellant } from '../../engine/resourceFlows';
import { STARTER_ICE_PURITY, type IceDeposit } from '../../engine/surfaceRegion';
import type { StarSystem } from '../../engine/types';
import { clock } from '../../game/clock';
import {
  addedAirDays, advanceEconomy, beginPlant, bufferForecast, BUFFER_CAPACITY, campGeneration, CELL_CAPACITY,
  cellEnergy, ECONOMY_CONFIG, fuelStores, operateMiner, previewPlant, rawRemaining, recoveryCell, unloadMiner, WATER_CAPACITY,
  type Economy, type GridLoad, type PlantTarget,
} from '../../game/economy';
import { fmt } from '../../game/format';
import { currentWorld, fastForward, spendTime } from '../../game/sim';
import { useGame, type GameState } from '../../game/store';
import { roverRange, roverReserved } from '../../game/surfaceTravel';
import { lifeSupportEnd } from '../../game/survival';
import { solarDiagramGeometry, solarNormalAtPointer } from '../../render/solarDiagram';
import './worldVisual.css';
import { CanvasView, canvasPoint } from '../common/CanvasView';
import { ToolHeader } from '../common/sheetBits';
import { toast, useGameTime } from '../common/widgets';
import { LessonModal } from '../tutorial/Tutorial';

const loadLabel: Record<GridLoad, string> = {
  lifeSupport: 'Life support', heater: 'Cabin heaters', tracking: 'Trackers', greenhouse: 'Greenhouse',
  rover: 'Rover charger', cleaning: 'Panel cleaner', plant: 'Plant',
};

const targetLabel: Record<PlantTarget, string> = { hop: 'Hop propellant', main: 'Main propellant', air: 'Breathing oxygen', buffer: 'Plant buffer', 'mars-air': 'Oxygen from Mars air' };

function commit(sys: StarSystem, change: (state: GameState, e: Economy) => Partial<GameState>) {
  const state = useGame.getState();
  if (state.phase !== 'play' || !state.surface.economy) return;
  const elapsed = advanceEconomy(state, sys, clock.t, true);
  const now = { ...state, ...elapsed };
  useGame.setState({ ...elapsed, ...change(now, now.surface.economy!) });
}

function mutate(sys: StarSystem, edit: (e: Economy) => Partial<Economy>) {
  commit(sys, (s, e) => ({ surface: { ...s.surface, economy: { ...e, ...edit(e) } } }));
}

function Quantity({ title, value, max, unit = 'kg', tone = 'var(--blue)' }: {
  title: string; value: number; max: number; unit?: string; tone?: string;
}) {
  return <div className="resource-quantity">
    <div className="row between"><b>{title}</b><span className="mono">{fmt(value, 1)} / {fmt(max, 1)} {unit}</span></div>
    <div className="meter" role="meter" aria-label={title} aria-valuemin={0} aria-valuemax={Math.max(max, 1)}
      aria-valuenow={Math.max(0, Math.min(max, value))}><i style={{ width: `${Math.max(0, Math.min(100, value / Math.max(max, 1) * 100))}%`, background: tone }} /></div>
  </div>;
}

export function MotionControl({ label, onMotion, disabled = false, step = 1 }: {
  label: string; onMotion: (travel: number) => void; disabled?: boolean; step?: number;
}) {
  const [position, setPosition] = useState(0);
  const previousPosition = useRef(0);
  return <label className="field">{label}<input className="resource-slider" type="range" min="0" max="100" step={step}
    value={position} disabled={disabled} onChange={event => {
      const next = event.target.valueAsNumber;
      const travel = Math.abs(next - previousPosition.current) / 100;
      previousPosition.current = next;
      onMotion(travel);
      setPosition(next);
    }} /></label>;
}

function TrialValve({ value, onChange, disabled }: { value:number; onChange:(value:number)=>void; disabled:boolean }) {
  const adjust = (event:React.PointerEvent<SVGSVGElement>) => {
    if(disabled)return;
    const rect=event.currentTarget.getBoundingClientRect();
    const x=(event.clientX-rect.left)/rect.width*240-120, y=88-(event.clientY-rect.top)/rect.height*130;
    onChange(Math.max(0,Math.min(100,(Math.atan2(x,y)/DEG+65)/1.3)));
  };
  const angle=(-65+value*1.3)*DEG;
  return <div className="resource-valve-control">
    <div className="field">Open the valve for a trial batch</div>
    <svg viewBox="0 0 240 130" role="slider" aria-label="Trial batch valve lever" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round(value)} aria-valuetext={`${Math.round(value)} percent open; trial starts at 35 percent`}
      aria-disabled={disabled} tabIndex={disabled?-1:0}
      onPointerDown={event=>{if(!disabled){event.currentTarget.setPointerCapture(event.pointerId);adjust(event);}}}
      onPointerMove={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId))adjust(event);}}
      onKeyDown={event=>{
        const next=event.key==='Home'?0:event.key==='End'?100:['ArrowRight','ArrowUp'].includes(event.key)?value+5:['ArrowLeft','ArrowDown'].includes(event.key)?value-5:undefined;
        if(next!==undefined&&!disabled){event.preventDefault();onChange(Math.max(0,Math.min(100,next)));}
      }}>
      <defs><linearGradient id="trial-valve-metal" x2="0" y2="1"><stop stopColor="#b1bcbb"/><stop offset=".45" stopColor="#576f79"/><stop offset="1" stopColor="#243d4a"/></linearGradient></defs>
      <path d="M20 103H220" stroke="#243d4a" strokeWidth="19"/>
      <path d="M20 100H220" stroke="url(#trial-valve-metal)" strokeWidth="14"/>
      <rect x="104" y="86" width="32" height="27" rx="5" fill="#5c7379" stroke="#b5c2bd"/>
      <circle cx="120" cy="88" r="8" fill="#303f46" stroke="#bdc6bc"/>
      <path d={`M120 88L${120+Math.sin(angle)*52} ${88-Math.cos(angle)*52}`} stroke="#b5c4bd" strokeWidth="6" strokeLinecap="round"/>
      <circle cx={120+Math.sin(angle)*52} cy={88-Math.cos(angle)*52} r="9" fill="#b7a47d" stroke="#e0d5b9"/>
      <text x="22" y="42" fill="#b8c8d1" fontSize="11">Closed</text><text x="183" y="42" fill="#b8c8d1" fontSize="11">Open</text>
    </svg>
    <input aria-label="Trial batch valve opening" className="resource-slider" type="range" min="0" max="100" step="1" value={value} disabled={disabled}
      onChange={event=>onChange(event.target.valueAsNumber)}/>
    <p className="resource-core-status">Move the lever or use arrow keys. Opening beyond 35% authorizes a batch of up to 2 kg; production still needs power and feedstock.</p>
  </div>;
}

export function MinerControls({ sys, deposit, docked, enabled }: { sys: StarSystem; deposit: IceDeposit; docked: boolean; enabled: boolean }) {
  const s = useGame();
  const e = s.surface.economy!;
  const drilled = e.drilled[deposit.id] ?? 0;
  const depleted = rawRemaining(s, deposit) < .05;
  const depth = 2.5;
  const survey = s.surface.surveyed?.[deposit.id]?.estimate;
  const seamKnown = deposit.exposed || drilled >= deposit.depth;
  const drawnSeam = deposit.exposed || drilled >= deposit.depth ? deposit.depth : s.surface.surveyed?.[deposit.id]?.estimate.depth;
  const canUnload = docked && e.bin > .01 && e.water < WATER_CAPACITY;
  function work(depthRequest: number, mass: number) {
    const initial = useGame.getState();
    if (!initial.surface.economy || Number.isFinite(clock.stopAt) || lifeSupportEnd(initial, sys) <= clock.t + HOUR) return;
    const initialBin = initial.surface.economy.bin;
    const initialDepth = initial.surface.economy.drilled[deposit.id] ?? 0;
    commit(sys, state => operateMiner(state, deposit, clock.t, depthRequest, mass));
    const result = useGame.getState().surface.economy;
    if (!result) return;
    const minutes = Math.max(0, result.bin - initialBin) * (deposit.exposed ? .48 : .72 + .42 * deposit.depth) +
      18 * Math.max(0, (result.drilled[deposit.id] ?? 0) - initialDepth);
    if (minutes > 0) fastForward(clock.t + minutes * 60);
  }
  return <div className="stack resource-miner" aria-label="Ice extraction controls">
    <div className="resource-cutaway" role={enabled && !deposit.exposed ? 'slider' : 'img'}
      aria-label={enabled && !deposit.exposed ? 'Lower drill head in the cutaway' : 'Extraction cutaway; measured seam estimates are shown as a band'}
      aria-valuemin={enabled && !deposit.exposed ? 0 : undefined} aria-valuemax={enabled && !deposit.exposed ? depth : undefined}
      aria-valuenow={enabled && !deposit.exposed ? drilled : undefined} aria-valuetext={enabled && !deposit.exposed ? `${fmt(drilled,2)} metres` : undefined}
      tabIndex={enabled && !deposit.exposed ? 0 : undefined}
      onPointerDown={event => {
        if (!enabled || deposit.exposed) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const rect = event.currentTarget.getBoundingClientRect();
        work(Math.max(0, Math.min(depth, ((event.clientY-rect.top)/rect.height-.18)/.69*depth)),0);
      }}
      onPointerMove={event => {
        if (!enabled || deposit.exposed || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const rect = event.currentTarget.getBoundingClientRect();
        work(Math.max(0,Math.min(depth,((event.clientY-rect.top)/rect.height-.18)/.69*depth)),0);
      }}
      onKeyDown={event => {
        if (!enabled || deposit.exposed) return;
        const next = event.key === 'ArrowDown' ? drilled+.05 : event.key === 'ArrowUp' ? drilled-.05 : undefined;
        if (next !== undefined) {event.preventDefault();work(Math.max(0,Math.min(depth,next)),0);}
      }}>
      <div className="resource-drill" style={{ height: `${18 + 69 * Math.min(1, drilled / depth)}%` }}><i className="resource-drill-head" /></div>
      <div className="resource-depth-ruler" aria-hidden="true">{[0,.5,1,1.5,2,2.5].map(value=><span key={value} style={{top:`${18+69*value/depth}%`}}>{value.toFixed(1)} m</span>)}</div>
      {drawnSeam !== undefined && (seamKnown ? <div className="resource-ice-seam" style={{ top: `${18 + 69 * Math.min(1, drawnSeam / depth)}%`, opacity: depleted ? .22 : .85 }} /> :
        <div className="resource-core-estimate" style={{ top: `${18+69*Math.max(0,drawnSeam-(survey?.depthSigma??0))/depth}%`, height:`${Math.max(5,138*(survey?.depthSigma??0)/depth)}%` }} />)}
    </div>
    <div className="resource-core-scale"><span>Extraction schematic</span><span>{depth} m depth scale</span></div>
    <p className="resource-core-status">{drawnSeam === undefined ? 'No buried seam is drawn before sampling.' : seamKnown ? `Ice exposed at ${fmt(drawnSeam,2)} m${depleted?' · deposit exhausted':''}.` : `Core estimate ${fmt(drawnSeam,2)} ± ${fmt(survey?.depthSigma??0,2)} m; the dashed band is an estimate, not a revealed seam.`} {enabled && !deposit.exposed && 'Drag down the cutaway or use its arrow keys to lower the head.'}</p>
    <Quantity title="Rover bin" value={e.bin} max={ROVER_BIN_KG} />
    {depleted ? <p className="muted">This seam is exhausted.</p> : enabled ? <>
      {!deposit.exposed && <label className="field">Lower drill head · {fmt(drilled, 2)} m
        <input aria-label="Lower drill head" className="resource-slider" type="range" min="0" max={depth} step=".01" value={drilled}
          onChange={event => {
            const desired = event.target.valueAsNumber;
            work(desired, 0);
          }} /></label>}
      {deposit.exposed || drilled >= deposit.depth ? <MotionControl label={deposit.exposed ? 'Sweep scoop across the seam' : 'Feed the drill'}
        disabled={e.bin >= ROVER_BIN_KG - .01 || s.surface.roverBattery <= 0}
        onMotion={travel => work(drilled, travel * 250)} /> :
        <p className="muted">Use the core estimate to lower the head to the seam. The drive uses rover charge.</p>}
    </> : <p className="muted">Park the rover on the seam and take a core before drilling buried ice.</p>}
    {e.bin > 0 && <p>{fmt(e.binWater, 1)} kg recoverable water in the bin. {docked ? '' : 'Return the rover to camp to unload.'}</p>}
    {canUnload && <MotionControl label="Tip bin into the separator" onMotion={fraction => {
      if (fraction > 0) commit(sys, state => unloadMiner(state, fraction * ROVER_BIN_KG));
    }} />}
  </div>;
}

function CampPowerView({ e, label, disabled, onAngle }: { e: Economy; label: string; disabled: boolean; onAngle: (angle: number) => void }) {
  const { system } = currentWorld();
  const sun = campGeneration(useGame.getState(), system, e, clock.t);
  const angle = e.panelAngle ?? Math.max(0, sun.sunlight);
  const drag = useRef(false);
  const pick = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const p = canvasPoint(event), c = event.currentTarget;
    onAngle(solarNormalAtPointer(p.x, p.y, c.width * .40, c.height * .58));
  };
  return <figure className="solar-apparatus">
    <CanvasView className="resource-solar-diagram" role="slider" tabIndex={disabled ? -1 : 0}
      aria-label={label} aria-valuemin={0} aria-valuemax={90} aria-valuenow={Math.round(angle / DEG)}
      aria-valuetext={`${fmt(angle / DEG, 0)} degrees panel normal; sun ${fmt(sun.sunlight / DEG, 1)} degrees; ${e.panelAngle === null ? 'automatic tracking' : 'manual'}`}
      aria-disabled={disabled} aria-orientation="horizontal"
      onPointerDown={event => { if (!disabled) { drag.current = true; event.currentTarget.setPointerCapture(event.pointerId); pick(event); } }}
      onPointerMove={event => { if (drag.current) pick(event); }}
      onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}
      onKeyDown={event => {
        if (disabled) return;
        const step = (event.shiftKey ? 5 : 1) * DEG;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? 90 * DEG :
          ['ArrowRight', 'ArrowUp'].includes(event.key) ? angle + step : ['ArrowLeft', 'ArrowDown'].includes(event.key) ? angle - step : undefined;
        if (next !== undefined) { event.preventDefault(); onAngle(Math.max(0, Math.min(90 * DEG, next))); }
      }}
      draw={({ ctx, w, h, dpr }) => {
        const generation = campGeneration(useGame.getState(), system, e, clock.t);
        const normalAngle = e.panelAngle ?? Math.max(0, generation.sunlight);
        const g = solarDiagramGeometry(normalAngle, generation.sunlight);
        const x = w * .40, y = h * .58, length = Math.min(w * .39, 240 * dpr), normalLength = h * .26;
        ctx.fillStyle = '#101b26'; ctx.fillRect(0, 0, w, h);
        ctx.font = `${12 * dpr}px Inter`; ctx.fillStyle = '#b8cad5'; ctx.textAlign = 'left';
        ctx.fillText('SIDE VIEW · normal aimed toward the star', 14 * dpr, 24 * dpr);
        ctx.strokeStyle = '#526572'; ctx.lineWidth = dpr; ctx.beginPath(); ctx.moveTo(12 * dpr, y); ctx.lineTo(w - 12 * dpr, y); ctx.stroke();
        ctx.fillStyle = '#82939b'; ctx.fillText('horizon', w - 66 * dpr, y + 19 * dpr);
        ctx.strokeStyle = '#6f7e87'; ctx.lineWidth = 5 * dpr; ctx.beginPath(); ctx.moveTo(x, y + h * .26); ctx.lineTo(x, y); ctx.stroke();
        ctx.save(); ctx.translate(x, y); ctx.rotate(g.planeRotation);
        const cells = ctx.createLinearGradient(0, -11 * dpr, 0, 11 * dpr);
        cells.addColorStop(0, '#476884'); cells.addColorStop(.5, '#233e57'); cells.addColorStop(1, '#152a3c');
        ctx.fillStyle = cells; ctx.fillRect(-length / 2, -10 * dpr, length, 20 * dpr);
        ctx.strokeStyle = '#9cafb8'; ctx.lineWidth = 2 * dpr; ctx.strokeRect(-length / 2, -10 * dpr, length, 20 * dpr);
        ctx.strokeStyle = '#6d8ea6'; ctx.lineWidth = dpr;
        for (let i = 1; i < 10; i++) { const px = length * (i / 10 - .5); ctx.beginPath(); ctx.moveTo(px, -9 * dpr); ctx.lineTo(px, 9 * dpr); ctx.stroke(); }
        ctx.fillStyle = `rgba(179,145,103,${e.dust * .7})`; ctx.fillRect(-length / 2, -10 * dpr, length, 20 * dpr); ctx.restore();
        ctx.strokeStyle = '#a7d5d6'; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + g.normal.x * normalLength, y + g.normal.y * normalLength); ctx.stroke();
        const nx = x + g.normal.x * normalLength, ny = y + g.normal.y * normalLength;
        ctx.fillStyle = '#d0e2df'; ctx.beginPath(); ctx.arc(nx, ny, 5 * dpr, 0, Math.PI * 2); ctx.fill();
        ctx.textAlign = 'center'; ctx.fillText(`normal ${fmt(normalAngle / DEG, 0)}°`, nx, Math.max(44 * dpr, ny - 12 * dpr));
        if (generation.sunlight > 0) {
          const travel = Math.min(w * .37, h * .57);
          ctx.strokeStyle = '#dfc99c'; ctx.lineWidth = 1.5 * dpr;
          for (const f of [-.36, 0, .36]) { const px = x + g.tangent.x * length * f, py = y + g.tangent.y * length * f;
            ctx.beginPath(); ctx.moveTo(px + g.star.x * travel, py + g.star.y * travel); ctx.lineTo(px, py); ctx.stroke(); }
          const sx = x + g.star.x * travel, sy = y + g.star.y * travel;
          ctx.fillStyle = '#ddc69d'; ctx.textAlign = 'right'; ctx.fillText(`sun ${fmt(generation.sunlight / DEG, 1)}°`, Math.min(w - 12 * dpr, sx + 20 * dpr), Math.max(44 * dpr, sy - 12 * dpr));
        }
        ctx.fillStyle = '#bdced6'; ctx.textAlign = 'left';
        ctx.fillText(generation.sunlight <= 0 ? 'Star below horizon · no direct solar input' : `Incidence ${fmt(g.incidence / DEG, 1)}° · ${fmt(generation.solar, 1)} kW actual output`, 14 * dpr, h - 16 * dpr);
      }} />
    <figcaption>Drag the normal marker to aim the array; arrow keys adjust 1°, Shift adjusts 5°. The panel face is perpendicular to its normal. {e.panelAngle === null ? 'Automatic tracking is on; a manual adjustment takes control.' : 'Manual aiming.'}</figcaption>
  </figure>;
}

function ProcessView({ e, target = 'buffer', cell = false }: { e: Economy; target?: PlantTarget; cell?: boolean }) {
  const mars = target === 'mars-air';
  const plantPower = e.lastGrid.loads?.plant?.supplied ?? 0;
  return <div className="resource-process-view" aria-label={cell ? 'Fuel cell physical flow' : 'Processing plant physical flow'}>
    <div className="resource-process-vessel"><strong>{cell ? 'Reactants' : mars ? 'Mars air intake' : 'Water supply'}</strong>
      <span>{cell ? `${fmt(e.cellHydrogen,2)} kg H₂ + ${fmt(e.cellOxygen,2)} kg O₂` : mars ? 'CO₂ from atmosphere' : `${fmt(e.water,1)} kg H₂O stored`}</span>
      <span>{cell ? 'Chemical energy enters cell' : `${fmt(plantPower,2)} kW supplied to plant`}</span></div>
    <div className="resource-process-flow" aria-hidden="true">→</div>
    <div className="resource-process-vessel"><strong>{cell ? 'Battery + water' : mars ? 'Oxygen + exhaust' : 'Separated gases'}</strong>
      <span>{cell ? `${fmt(e.returnWater,2)} kg water recovered` : mars ? 'O₂ retained · CO vented outside' : `${fmt(e.hydrogen,2)} kg H₂ · ${fmt(e.oxygen,2)} kg O₂ buffered`}</span>
      <span>{cell ? `${fmt(e.cellDelivered??0,2)} kWh delivered · ${fmt(e.cellHeat??0,2)} kWh heat so far` : `Route: ${targetLabel[target]}`}</span></div>
    <p className="resource-process-note">{cell ? 'H₂ + ½ O₂ → H₂O + electrical output + heat. Reactants are consumed; splitting the recovered water requires new electrical input.' : mars ? 'CO₂ → CO + ½ O₂. Electrical energy separates the gases; no hydrogen or water is produced by this route.' : `Electrical input splits water into hydrogen and oxygen. Per kg of water: ${fmt(H2_SHARE,3)} kg H₂ + ${fmt(O2_SHARE,3)} kg O₂. Tank routing and storage limits still apply.`}
      {!cell && (e.order ? ` ${fmt(e.order.produced,2)} / ${fmt(e.order.amount,2)} kg delivered in this order.` : ' No plant order is running.')}</p>
  </div>;
}

export function ResourceWorkshop() {
  const { system: sys } = currentWorld();
  const s = useGame();
  const e = s.surface.economy;
  const t = useGameTime(3);
  const [tab, setTab] = useState<'power' | 'plant' | 'rover'>('power');
  const [target, setTarget] = useState<PlantTarget>('hop');
  const [amount, setAmount] = useState(50);
  const [valve, setValve] = useState(0);
  const [lesson, showLesson] = useState<'energy-loops' | 'mars-chemistry'>();
  const req = amount > 0 ? amount : undefined;
  const isPlanning = tab === 'plant' && !!e;
  const check = useMemo(() => isPlanning ? previewPlant(s, sys, e!.order?.target ?? target, t, e!.order ? e!.order.amount - e!.order.produced : req) : null,
    [isPlanning, sys, target, req, Math.floor(t / HOUR), e?.order?.target, e?.reserve, Math.floor(e?.water ?? 0), Math.floor(e?.bank ?? 0), e?.panelAngle, e?.reactor]);
  if (!e) return <div className="resource-workshop panel panel-pad"><h2>Camp resources</h2><p>Finish the current surface job to bring its supplies into the workshop.</p><button className="btn" onClick={() => s.go('map')}>Open surface map</button></div>;

  const cfg = ECONOMY_CONFIG[s.settings.difficulty];
  const sky = campGeneration(s, sys, e, t);
  const stores = fuelStores(s, sys);
  const starterBinWater = ROVER_BIN_KG * STARTER_ICE_PURITY;
  const fullBinTopUp = Math.min(stores.topUpDv, propellantDv(stores.main + starterBinWater, MAIN_DRY_KG) - stores.mainDv);
  const availableAir = s.survival.o2 * O2_CREW_DAY;
  const packed = !!s.surface.tow || s.surface.task?.kind === 'tow';
  const localRover = !s.surface.task && !roverReserved(s, t);
  const targetAir = target === 'air' || target === 'mars-air';
  const changeTarget = (next: PlantTarget) => { setTarget(next); setValve(0); };
  function authorize(quantity: number) {
    if (packed || e?.order || !check || check.amount <= 0 || quantity <= 0) return;
    commit(sys, (state, current) => {
      const order = { ...beginPlant(target, quantity), operator: dutyOperator(state, 'plant') };
      const forecast = previewPlant(state, sys, target, clock.t, quantity);
      order.checkAt = forecast.checkAt > clock.t ? forecast.checkAt : undefined;
      return { surface: { ...state.surface, economy: { ...current, order, notice: undefined } } };
    });
  }
  function cancel() {
    mutate(sys, () => ({ order: null }));
    setValve(0);
  }
  function forward() {
    if (!check || !e?.order || check.checkAt <= t || Number.isFinite(clock.stopAt)) return;
    const duration = Math.min(check.checkAt, lifeSupportEnd(useGame.getState(), sys) - 60) - clock.t;
    if (duration > 0) spendTime(duration, () => {
      if (useGame.getState().phase === 'play') toast('Plant check reached. Expedition paused.');
    }, { pauseOnArrival: true });
  }
  const powerSwitches: { key: 'reactor' | 'heater' | 'trackerFeed' | 'roverFeed' | 'greenhouseFeed' | 'autoClean'; text: string }[] = [
    { key: 'reactor', text: 'Reactor online' }, { key: 'heater', text: 'Cabin heaters' }, { key: 'trackerFeed', text: 'Observatory trackers' },
    { key: 'roverFeed', text: 'Rover charger' }, { key: 'greenhouseFeed', text: 'Greenhouse feed' }, { key: 'autoClean', text: 'Delegate panel cleaning' },
  ];
  return <div className="resource-workshop">
    <div className="resource-layout">
      <div className="stack">
        <ToolHeader title="Camp resources" sub="Power, water, and supplies for the next leg." />
        <div className="panel panel-pad row surface-wrap" role="group" aria-label="Resource workshop station">
          {(['power', 'plant', 'rover'] as const).map((station, index) => <button key={station} className={`btn small ${tab === station ? 'primary' : ''}`}
            aria-pressed={tab === station} onClick={() => setTab(station)}>{['Power deck', 'Processing plant', 'Rover and fuel cell'][index]}</button>)}
        </div>
        {tab === 'power' && <>
          <CampPowerView e={e} label="Aim the solar array normal" disabled={packed} onAngle={angle => mutate(sys, () => ({ panelAngle: angle }))} />
          <section className="panel panel-pad stack" aria-label="Camp grid status">
            <div className="resource-grid-readout">
              <div><span>Solar</span><b>{fmt(sky.solar, 1)} kW</b></div>
              <div><span>Long-life reactor</span><b>{fmt(sky.reactor, 1)} kW</b></div>
              <div><span>Load served</span><b>{fmt(e.lastGrid.served, 1)} / {fmt(e.lastGrid.demand, 1)} kW</b></div>
            </div>
            <Quantity title="Camp battery" value={e.bank} max={cfg.bank} unit="kWh" tone="var(--amber)" />
            <p className="muted">Habitat {fmt(e.cabinC ?? 18, 1)} °C.{(e.cabinC ?? 18) < 8 ? ' Cold slows the plant and greenhouse.' : ''}</p>
            {packed && <p>Pack is in transit. Deploy the habitat to run the grid and plant.</p>}
            <details><summary>Power by equipment</summary>
              <dl className="kv">{Object.entries(loadLabel).map(([id, name]) => {
                const load = e.lastGrid.loads?.[id as GridLoad];
                return <div className="resource-load" key={id}><dt>{name}</dt>
                  <dd>{load ? `${fmt(load.supplied, 2)} / ${fmt(load.requested, 2)} kW` : 'Idle'}</dd></div>;
              })}</dl>
            </details>
            <p className="muted">Sun {sky.sunlight < 0 ? 'below the horizon' : `${fmt(sky.sunlight / DEG, 1)}° above the horizon`}{sky.storm ? ' · dust storm' : ''}. {fmt(e.dust * .82 * 100, 1)}% panel loss from deposited dust.</p>
          </section>
        </>}
        {tab === 'plant' && <section className="panel panel-pad stack" aria-label="Propellant and life support stores">
          <ProcessView e={e} target={e.order?.target ?? target} />
          <Quantity title="Main propellant equivalent" value={stores.main} max={stores.mainCapacity} tone="var(--amber)" />
          <Quantity title="Hop propellant" value={stores.hop} max={stores.hopCapacity} />
          <Quantity title="Plant buffer" value={e.hydrogen + e.oxygen} max={BUFFER_CAPACITY} tone="var(--green)" />
          <Quantity title="Breathing oxygen" value={availableAir} max={e.airCapacity} />
          <p className="muted">{fmt(stores.mainDv, 0)} m/s main reserve · {fmt(stores.hopDv, 0)} m/s hop reserve. Main tank top-up allowance remaining {fmt(stores.topUpDv, 0)} m/s. The main store is calibrated to the mission’s Δv rating. The surface hop planner controls cross-feed.</p>
          <p className="muted">One full starter-ice bin yields {fmt(starterBinWater, 0)} kg of water. At the current main reserve, that can add up to {fmt(fullBinTopUp, 1)} m/s within the mission cap.</p>
          <p className="muted">{fmt(e.hydrogen, 2)} kg H₂ and {fmt(e.oxygen, 2)} kg O₂ in the buffer. Expected exposed hydrogen loss {fmt(bufferForecast(e, s.settings.difficulty), 2)} kg per {sys.features.locked ? 'expedition day' : 'local sol'}. Flight tanks are insulated.</p>
          <p className="muted">Air reserve equals {fmt(availableAir / O2_PERSON_DAY, 0)} awake person-days or about {fmt(addedAirDays(s, availableAir), 0)} days for the current crew and cryopods.{s.settings.survival ? '' : ' This mode uses the fixed expedition deadline.'}</p>
        </section>}
        {tab === 'rover' && <section className="panel panel-pad stack" aria-label="Rover charge and reactants">
          <ProcessView e={e} cell />
          <Quantity title="Rover battery" value={s.surface.roverBattery * ROVER_KWH_PER_EQUIVALENT_M} max={roverRange(s) * ROVER_KWH_PER_EQUIVALENT_M} unit="kWh" />
          <Quantity title="Field fuel-cell reactants" value={matchedPropellant(e.cellHydrogen, e.cellOxygen)} max={CELL_CAPACITY} />
          <p>{fmt(cellEnergy(e), 2)} kWh available from the cell. {fmt(e.returnWater, 2)} kg water returns to storage when docked.</p>
          {(e.cellDelivered ?? 0) > 0 && <p className="muted">Cell output so far · {fmt(e.cellDelivered!,2)} kWh to the battery · {fmt(e.cellHeat ?? 0,2)} kWh released as heat.</p>}
          <Quantity title="Raw material in the rover bin" value={e.bin} max={ROVER_BIN_KG} tone="var(--amber)" />
          <p className="muted">The field solar wing charges a parked rover in useful sunlight. Mapped relays supply more power.</p>
        </section>}
      </div>
      <div className="stack">
        {tab === 'power' && <section className="panel panel-pad stack" aria-label="Power deck controls">
          <h3>Solar array</h3>
          <label className="field">Panel normal elevation · {e.panelAngle === null ? 'tracking' : `${fmt(e.panelAngle / DEG, 0)}°`}
            <input className="resource-slider" aria-label="Panel normal elevation" type="range" min="0" max="90" step="1"
              value={e.panelAngle === null ? Math.max(0, sky.sunlight / DEG) : e.panelAngle / DEG}
              disabled={packed} onChange={event => { const angle = event.target.valueAsNumber * DEG; mutate(sys, () => ({ panelAngle: angle })); }} /></label>
          <div className="row between surface-wrap muted">
            <span>{sky.sunlight > 0 ? `Sun elevation ${fmt(sky.sunlight / DEG, 1)}°` : 'No direct sunlight'}</span>
            <output aria-label="Current solar output" className="mono">{fmt(sky.solar, 1)} kW</output>
          </div>
          <label className="row"><input type="checkbox" checked={e.panelAngle === null} onChange={event => {
            const angle = event.target.checked ? null : Math.max(0, sky.sunlight);
            mutate(sys, () => ({ panelAngle: angle }));
          }} /> Let the array tracker follow the star</label>
          <MotionControl label="Sweep dust from the array" disabled={packed || sky.storm || e.dust < .003}
            onMotion={travel => mutate(sys, current => ({ dust: Math.max(0, current.dust - travel * .22) }))} />
          <label className="field">Reserve for camp and trackers · {fmt(e.reserve, 0)} kWh
            <input className="resource-slider" aria-label="Camp power reserve" type="range" min="0" max={cfg.bank} step="1" value={e.reserve}
              onChange={event => { const reserve = event.target.valueAsNumber; mutate(sys, () => ({ reserve })); }} /></label>
          <details><summary>Grid switches</summary><div className="stack resource-switches">
            {powerSwitches.map(setting => <label key={setting.key} className="row"><input type="checkbox" checked={e[setting.key]}
              onChange={event => { const on = event.target.checked; mutate(sys, () => ({ [setting.key]: on })); }} />{setting.text}</label>)}
          </div></details>
        </section>}
        {tab === 'plant' && <section className="panel panel-pad stack" aria-label="Plant routing controls">
          <h3>Gas routing</h3><p className="faint">{dutyNote(s,'plant')}</p>
          <Quantity title="Recovered water" value={e.water} max={WATER_CAPACITY} />
          {(e.sealedWater ?? 0) > 0 && <p className="muted">{fmt(e.sealedWater!, 1)} kg in sealed containers feeds the plant as storage frees up.</p>}
          <label className="field">Route to <select className="input" value={target} disabled={!!e.order}
            onChange={event => changeTarget(event.target.value as PlantTarget)}>{Object.entries(targetLabel).filter(([key]) => key !== 'mars-air' || sys.features.real)
              .map(([key,name]) => <option key={key} value={key}>{name}</option>)}</select></label>
          {target === 'mars-air' ? <p className="muted">The Mars unit splits carbon dioxide. It collects oxygen and exhausts carbon monoxide outside.
            {(e.marsIntake ?? 0) > 0 && ` Total so far · ${fmt(e.marsIntake!,2)} kg CO₂ in · ${fmt(e.marsExhaust ?? 0,2)} kg CO exhausted.`}</p> :
            <p className="muted">Each kilogram of water yields {fmt(H2_SHARE, 3)} kg hydrogen and {fmt(O2_SHARE, 3)} kg oxygen. {targetAir && 'Choose whether to keep the hydrogen co-product.'}</p>}
          {target === 'air' && <label className="row"><input type="checkbox" checked={!e.ventInsteadOfStore}
            onChange={event => { const ventInsteadOfStore = !event.target.checked; mutate(sys, () => ({ ventInsteadOfStore })); }} />
            Store hydrogen when the buffer has room</label>}
          {!e.order && <>
            <label className="field">Delivery target (kg) <input className="input" type="number" min="0" max="2000" step="1" value={amount}
              onChange={event => setAmount(Math.min(2000, Math.max(0, event.target.valueAsNumber || 0)))} /></label>
            <TrialValve value={valve} disabled={packed || !check?.amount} onChange={open=>{
              setValve(open);if(open>=35)authorize(Math.min(check?.amount??0,2));
            }}/>
            <button className="btn primary" disabled={packed || !check?.amount} onClick={() => authorize(check!.amount)}>Delegate to {CREW[dutyOperator(s,'plant')].name} until target or reserve</button>
          </>}
          {e.order && <><p role="status">{targetLabel[e.order.target]} · {fmt(e.order.produced, 2)} / {fmt(e.order.amount, 2)} kg delivered.</p>
            <div className="row surface-wrap"><button className="btn small" onClick={cancel}>Close valve</button>
              <button className="btn small" disabled={!check || check.checkAt <= t || Number.isFinite(clock.stopAt)} onClick={forward}>Warp to plant check</button></div></>}
          {check && check.amount > 0 && <p className="muted">{check.checkAt > t ? `Forecast · ${fmt(Math.max(0, (check.checkAt - t) / HOUR), 1)} h to the next check.` : 'Supply water or stored gas to begin.'}
            {check.waterLimited ? ' The available water will limit this order.' : !check.complete ? ' The target depends on power and available storage.' : ''}
            {targetAir && !e.order ? ` This target adds about ${fmt(addedAirDays(s, check.amount), 1)} crew-days at current use.` : ''}</p>}
          {e.order && e.lastGrid.served + .01 < e.lastGrid.demand && <p className="amber">A power limit is holding production. It resumes when the grid has capacity above the reserve.</p>}
          {e.notice && <p className="green" role="status">{e.notice.detail}</p>}
        </section>}
        {tab === 'rover' && <section className="panel panel-pad stack" aria-label="Field equipment controls">
          <h3>Field fuel cell</h3>
          <p>Open the flow gradually to charge the parked rover. Hydrogen and oxygen feed the cell. Heat disperses to the chassis and recovered water stays in the canister.</p>
          <MotionControl label="Meter reactants through the fuel cell"
            disabled={!localRover || cellEnergy(e) <= .002 || s.surface.roverBattery >= roverRange(s) - 1}
            onMotion={travel => commit(sys, state => recoveryCell(state, travel * 2))}
          />
          <label className="row"><input type="checkbox" checked={e.chargeCell} onChange={event => {
            const chargeCell = event.target.checked; mutate(sys, () => ({ chargeCell }));
          }} /> Refill docked cell from the plant buffer</label>
          <button className="btn small" onClick={() => s.go('map')}>Find an ice seam</button>
        </section>}
        <div className="panel panel-pad row surface-wrap">
          <button className="btn small" onClick={() => showLesson('energy-loops')}>Practice power and fuel cells</button>
          <button className="btn small" onClick={() => showLesson('mars-chemistry')}>Practice Mars chemistry</button>
          {s.settings.survival && <button className="btn small" onClick={() => s.go('workshop')}>Repairs and supplies</button>}
        </div>
      </div>
    </div>
    {lesson && <LessonModal id={lesson} onClose={() => showLesson(undefined)} />}
  </div>;
}
