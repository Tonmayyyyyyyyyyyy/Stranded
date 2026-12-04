import { adventureLandmarks, drawAdventureCamera, drawAdventureField } from '../render/adventure';
import { CanvasView } from './common/CanvasView';
import { isPresentationPaused } from '../game/presentationPause';
import { AdventureArtwork } from './common/AdventureArtwork';
import { useEffect, useRef, useState } from 'react';
import { ADVENTURES, ADVENTURE_VERSION, advanceAdventure, adventureResult, angleDifference, ghostPosition, isCamera, isLander, isOrbital, keepAdventure, newAdventure, speed, starAltitude, sunAngle, type AdventureControls, type AdventureId, type AdventureState } from '../game/adventures';
import { clock } from '../game/clock';
import { useGame } from '../game/store';
import { Modal } from './common/widgets';
import { CrewPortrait } from './common/CrewPortrait';
import { activeDialog } from './common/dialogFocus';

function Field({s,thrust=0}:{s:AdventureState;thrust?:number}) {
 return <CanvasView className="adventure-field" role="img" aria-label={`${s.id} field. Position ${s.x.toFixed(0)}, ${s.y.toFixed(0)} metres.`} draw={({ctx,w,h})=>drawAdventureField(ctx,w,h,s,true,thrust)}/>;
}
function CameraView({s,exposure=false}:{s:AdventureState;exposure?:boolean}) {
 return <figure style={{margin:0}}><div className="meter-label">{exposure?'Recorded simulation exposure':'Live simulated camera'}</div><CanvasView className="adventure-camera" role="img" aria-label={s.id==='eclipse-chase'?'Solar-filtered camera, 14 degree field and magnified crop':'Landscape camera, 14 degree field'} draw={({ctx,w,h})=>drawAdventureCamera(ctx,w,h,s,!exposure)}/></figure>;
}
function fieldState(s:AdventureState) {
 if(s.id==='last-light')return s.stage?'Rover coupled · return to camp; paired symbols show the secured load.':'Coupling open · stranded rover and ridge charger marked; shadow edge follows exercise time.';
 if(s.id==='ghost-signal')return s.stage<3?`${s.bearings.length} timed bearings recorded · source position remains unknown.`:'Position beacon decoded from three bearings · recorder location follows its transmitted position.';
 if(s.id==='dawn-vale')return `Eastern observation ridge · star altitude ${starAltitude(s).toFixed(1)}° · ${s.frames.length} exposure recorded.`;
 if(s.id==='glass-garden')return s.stage?`Culture tray secured · integrity ${s.integrity.toFixed(0)}% · shaded rock zone is rough ground.`:'Culture tray waits at the greenhouse · shaded rock zone is rough ground.';
 if(s.id==='night-landing')return `Pad lights at x = 300 m · height ${s.y.toFixed(0)} m · lateral drift ${s.vx.toFixed(2)} m/s.`;
 if(s.id==='quiet-grid')return s.stage===0?'Connector waits west of the array · circuit open.':s.stage===1?'Connector carried · visit the array to fit it.':'Connector fitted · pale arrow is the panel normal; gold line is the current star bearing.';
 if(s.id==='eclipse-chase')return `Filtered camera · ${s.frames.length} of 3 timed exposures recorded · angular disks use the same projection.`;
 if(s.id==='drift-recorder')return s.stage?'Recorder secured · match the origin port’s position and velocity.':'Recorder is freely drifting · match position and velocity before collection.';
 return `${Math.min(3,s.stage)} of 3 survey gates crossed · blue shelf matches the low-traction ice zone.`;
}
function actionLabel(s:AdventureState) {
 if(isCamera(s))return 'Take exposure';
 if(s.id==='quiet-grid')return s.stage===0?'Pick up connector':s.stage===1?'Fit connector':'Check the array';
 if(s.id==='ghost-signal')return 'Recover recorder';
 if(s.id==='last-light')return s.stage?'Deliver coupled rover':'Couple stranded rover';
 if(s.id==='glass-garden')return s.stage?'Deliver culture tray':'Collect culture tray';
 if(isOrbital(s))return s.stage?'Dock at origin port':'Collect drifting recorder';
 return 'Check in at shelter';
}
function toggleMove(keys: Set<string>, key: string) {
 const aliases: Record<string, string> = { a: 'ArrowLeft', d: 'ArrowRight', w: 'ArrowUp', s: 'ArrowDown' };
 const k = aliases[key] ?? key;
 const opposite: Record<string, string> = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft', ArrowUp: 'ArrowDown', ArrowDown: 'ArrowUp' };
 const active = [...keys].some(value => (aliases[value] ?? value) === k);
 for (const value of [...keys]) if ([k, opposite[k]].includes(aliases[value] ?? value)) keys.delete(value);
 if (!active) keys.add(k);
}
function Hold({label,k,keys}:{label:string;k:string;keys:React.RefObject<Set<string>>}){
 const toggle=useGame(s=>s.accessibility.toggleHolds);
 const active=keys.current.has(k);
 const change=()=>toggleMove(keys.current,k);
 const name:Record<string,string>={ArrowLeft:'Move left',ArrowRight:'Move right',ArrowUp:'Move up',ArrowDown:'Move down',' ':'Brake'};
 if(toggle)return <button className="btn adventure-hold" aria-label={name[k]+' · tap to toggle'} aria-pressed={active} onKeyDown={e=>{if(e.repeat&&e.key==='Enter')e.preventDefault();}} onClick={change}>{label}</button>;
 return <button className="btn adventure-hold" aria-label={name[k]??label} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(k);}} onPointerUp={()=>keys.current.delete(k)} onPointerCancel={()=>keys.current.delete(k)} onLostPointerCapture={()=>keys.current.delete(k)} onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();keys.current.add(k);}}} onKeyUp={()=>keys.current.delete(k)} onBlur={()=>keys.current.delete(k)}>{label}</button>;
}
function AdventureSession({id,onBack}:{id:AdventureId;onBack:()=>void}) {
 const arena=useRef<HTMLElement>(null);
 const stored=useGame.getState().adventures.saves[id],initial=stored?.version===ADVENTURE_VERSION?stored:newAdventure(id);
 const [s,setS]=useState(initial),live=useRef(initial),keys=useRef(new Set<string>()),action=useRef(false);
 const [paused,setPaused]=useState(true),[slow,setSlow]=useState(false),[aim,setAim]=useState(initial.aim),[elevation,setElevation]=useState(initial.elevation),[load,setLoad]=useState(initial.load),[throttle,setThrottle]=useState(0);
 const inputs=useRef({aim,elevation,load,throttle,paused,slow});inputs.current={aim,elevation,load,throttle,paused,slow};
 const adventure=ADVENTURES.find(a=>a.id===id)!,result=adventureResult(s);
 const save=()=>{const g=useGame.getState();g.set({adventures:keepAdventure(g.adventures,live.current)});};
 useEffect(()=>{
   let previous=performance.now(),lastSave=previous;const frame=setInterval(()=>{
     const now=performance.now(),i=inputs.current,dt=Math.min(.1,(now-previous)/1000);previous=now;
     if(i.paused||isPresentationPaused()||document.hidden||live.current.done||live.current.failed)return;
     const held=keys.current;const u:AdventureControls={x:Number(held.has('ArrowRight')||held.has('d'))-Number(held.has('ArrowLeft')||held.has('a')),y:Number(held.has('ArrowDown')||held.has('s'))-Number(held.has('ArrowUp')||held.has('w')),brake:held.has(' '),action:action.current,aim:i.aim,elevation:i.elevation,load:i.load,throttle:i.throttle};
     action.current=false;live.current=advanceAdventure(live.current,u,dt*(i.slow?.5:1));setS(live.current);
     if(now-lastSave>1500||live.current.done||live.current.failed){save();lastSave=now;}
   },40);
   const key=(e:KeyboardEvent,down:boolean)=>{if(!activeDialog()?.contains(arena.current)||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLElement&&e.target.isContentEditable||e.target instanceof HTMLButtonElement&&[' ','Enter'].includes(e.key))return;
     if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','w','a','s','d'].includes(e.key)){e.preventDefault();if(useGame.getState().accessibility.toggleHolds){if(down&&!e.repeat)toggleMove(keys.current,e.key);}else if(down)keys.current.add(e.key);else keys.current.delete(e.key);}
     if(down&&!e.repeat&&e.key==='p'){setPaused(v=>!v);keys.current.clear();action.current=false;}if(down&&!e.repeat&&e.key==='e'&&!inputs.current.paused)action.current=true;};
   const down=(e:KeyboardEvent)=>key(e,true),up=(e:KeyboardEvent)=>key(e,false),blur=()=>{keys.current.clear();action.current=false;setPaused(true);setThrottle(0);save();};
   window.addEventListener('keydown',down,true);window.addEventListener('keyup',up,true);window.addEventListener('blur',blur);window.addEventListener('stranded-pause',blur);document.addEventListener('visibilitychange',blur);
   return()=>{clearInterval(frame);window.removeEventListener('keydown',down,true);window.removeEventListener('keyup',up,true);window.removeEventListener('blur',blur);window.removeEventListener('stranded-pause',blur);document.removeEventListener('visibilitychange',blur);save();};
 },[]);
 const retry=()=>{live.current=newAdventure(id,s.seed);setS(live.current);setPaused(true);setThrottle(0);setSlow(false);keys.current.clear();action.current=false;setAim(live.current.aim);setElevation(live.current.elevation);setLoad(live.current.load);save();};
 const target=ghostPosition(s),signal=Math.max(0,Math.cos(angleDifference(aim,Math.atan2(target.x-s.x,s.y-target.y)*180/Math.PI)*Math.PI/180))**16;
 return <section ref={arena} tabIndex={0} aria-label={`${adventure.title} controls`} data-game-controls className="adventure-session stack" onPointerDown={e=>{if(!(e.target as Element).closest('button,input,select,textarea,a,summary'))arena.current?.focus({preventScroll:true});}}><div className="row between"><div><div className="meter-label">Crew field simulation · {adventure.tag}</div><h1>{adventure.title}</h1></div><button className="btn" onClick={()=>{save();onBack();}}>Save & return</button></div>
  <div className="adventure-brief"><CrewPortrait who={adventure.crew} size={64}/><p>{adventure.intro}</p></div><p>{adventure.goal}</p>
  <div className="adventure-instruments"><span>Elapsed <b>{s.t.toFixed(0)} s</b></span><span>Speed <b>{speed(s).toFixed(2)} m/s</b></span><span>{isLander(s)||isOrbital(s)?<>Thrust Δv <b>{s.impulse.toFixed(1)} m/s</b></>:<>Battery <b>{s.energy.toFixed(1)} {s.id==='quiet-grid'?'Wh':'%'}</b></>}</span>{s.id==='glass-garden'&&<span>Tray <b>{s.integrity.toFixed(0)}%</b></span>}{isLander(s)&&<span>Vertical speed · up + <b>{s.vy.toFixed(2)} m/s · height {s.y.toFixed(0)} m</b></span>}</div>
  <div className="meter-label">{paused?'Held':'Live'} simulation · {isLander(s)?'landing side view':isOrbital(s)?'relative orbit diagram':'survey plan'}</div>
  <div className="adventure-scene"><Field s={{...s,aim,elevation,load}} thrust={!paused&&!s.done&&!s.failed?throttle:0}/>{paused&&!s.done&&!s.failed&&<div className="adventure-paused">PAUSED · plan your next move</div>}</div>
  <p className="faint" aria-label="Field equipment state">{fieldState(s)}</p>
  <details className="adventure-field-key"><summary>Field key · landmarks and coordinates</summary><p>{isLander(s)?'x is along the pad; y is height above it.':'Coordinates match the plotted metre grid. Arrow keys move in its displayed directions.'} Vehicle and payload symbols are enlarged for visibility. Coupled-load spacing is schematic; only the controlling vehicle position is integrated. {paused&&'Dial changes preview the next setting; the exercise clock stays held.'}</p><table className="log"><thead><tr><th>Landmark</th><th>x (m)</th><th>y (m)</th></tr></thead><tbody>{adventureLandmarks(s).map(p=><tr key={p.name}><td>{p.name}</td><td>{p.x.toFixed(0)}</td><td>{p.y.toFixed(0)}</td></tr>)}</tbody></table></details>
  {s.id==='ghost-signal'&&s.bearings.length>0&&<details className="adventure-bearing-log"><summary>Recorded bearings ({s.bearings.length})</summary><p>Receiver direction: 0° north, 90° east. Times are seconds on this exercise’s clock. The source moves between readings; these lines are not a simultaneous fix.</p><table className="log"><thead><tr><th>Station</th><th>Time (s)</th><th>Bearing (°)</th><th>Receiver (m)</th></tr></thead><tbody>{s.bearings.map((b,i)=><tr key={i}><td>{i+1}</td><td>{b.at===undefined?'Not recorded':b.at.toFixed(1)}</td><td>{((b.angle%360+360)%360).toFixed(1)}</td><td>{b.x.toFixed(0)}, {b.y.toFixed(0)}</td></tr>)}</tbody></table><p className="faint">Older saved readings may lack a timestamp. No date is reconstructed for them.</p></details>}
  <p className="adventure-status" role="status">{s.note}</p>
  {s.done?<section className="adventure-outcome"><div className="meter-label">{result?.assisted?'Slower practice':'Standard pace'} · personal field record</div><h2>{'★'.repeat(result?.stars??1)} Adventure complete</h2><p>{adventure.epilogue}</p><p className="faint">{result?.stars===3?'A careful recovery.':s.id==='glass-garden'?'For another star: protect the tray with gentler acceleration and a smoother route.':isLander(s)?'For another star: reduce touchdown speed and pad offset.':isOrbital(s)?'For another star: use earlier, smaller counter-thrusts to preserve thrust Δv.':'For another star: reduce powered travel and preserve battery reserve.'} This memory is kept once per setup and assistance level. Repeats earn no campaign points or supplies.</p>{s.frames.length>0&&<div className="adventure-frames">{s.frames.map((f,i)=><figure key={i}><CameraView s={{...s,t:f.at,aim:f.aim,elevation:f.elevation}} exposure/><figcaption>Frame {i+1} · {f.at.toFixed(1)} s</figcaption></figure>)}</div>}</section>:s.failed?<p className="callout warn">{s.failed}</p>:<>
  <div className="row surface-wrap"><button className="btn primary" onClick={()=>{setPaused(v=>!v);keys.current.clear();action.current=false;arena.current?.focus({preventScroll:true});}}>{paused?'Start / resume':'Pause'}</button><label className="journal-include"><input type="checkbox" checked={slow} onChange={e=>{setSlow(e.target.checked);if(e.target.checked){live.current={...live.current,assisted:true};setS(live.current);save();}}}/>Half-speed practice · labelled separately</label></div>
  <div className="adventure-controls"><div className="adventure-pad"><Hold label="↑" k="ArrowUp" keys={keys}/><div className="row"><Hold label="←" k="ArrowLeft" keys={keys}/>{!isOrbital(s)&&!isLander(s)&&<Hold label="Brake" k=" " keys={keys}/>}<Hold label="→" k="ArrowRight" keys={keys}/></div><Hold label="↓" k="ArrowDown" keys={keys}/></div><div className="stack adventure-dials">
  {isLander(s)&&<label className="field">Main engine · {(throttle*100).toFixed(0)}% · hover ≈ 43%<input type="range" min="0" max="1" step=".01" value={throttle} onChange={e=>setThrottle(+e.target.value)}/></label>}
  {(isCamera(s)||s.id==='ghost-signal'||s.id==='quiet-grid')&&<label className="field">{isCamera(s)?'Camera azimuth':s.id==='quiet-grid'?'Array normal':'Receiver bearing (0° north, 90° east)'} · {aim.toFixed(0)}°<input type="range" min={s.id==='ghost-signal'?-180:0} max={s.id==='ghost-signal'?180:180} step=".5" value={aim} onChange={e=>setAim(+e.target.value)}/></label>}
  {isCamera(s)&&<><label className="field">Camera altitude · {elevation.toFixed(1)}°<input type="range" min="-10" max="60" step=".25" value={elevation} onChange={e=>setElevation(+e.target.value)}/></label><CameraView s={{...s,aim,elevation}}/><span className="faint">Star: azimuth 90° · altitude {starAltitude(s).toFixed(1)}°</span></>}
  {s.id==='ghost-signal'&&<><label>Signal strength <meter aria-label="Signal strength" aria-valuetext={`${(signal*100).toFixed(0)} percent`} min="0" max="1" value={signal}/><output> {(signal*100).toFixed(0)}%</output></label><span>Station {Math.min(3,s.stage+1)} · stable lock {s.hold.toFixed(1)} / 2 s</span><p className="faint">Sweep the bearing slider slowly; the percentage rises toward the source. Stop at the marked station and hold the strongest bearing for two seconds.</p></>}
  {s.id==='quiet-grid'&&<><label className="field">Optional load · {load} W<input type="range" min="0" max="900" step="25" value={load} onChange={e=>setLoad(+e.target.value)}/></label><span>Sun bearing {sunAngle(s).toFixed(1)}° · generation {s.stage>=2?(1800*Math.max(0,Math.cos(angleDifference(aim,sunAngle(s))*Math.PI/180))).toFixed(0):0} W · essential load 600 W · stable {s.hold.toFixed(1)} / 10 s</span></>}
  {!isLander(s)&&<button className="btn" disabled={paused} onClick={()=>action.current=true}>{actionLabel(s)} · E</button>}
  </div></div><p className="faint">Hold arrows / WASD or the on-screen controls to move. {isOrbital(s)?'Apply counter-thrust to slow down.':isLander(s)?'Left/right control lateral thrust; use the engine slider for descent.':'Hold Space or Brake to stop.'} P pauses. All sliders work while paused. Leaving the window pauses automatically. The campaign stays paused and untouched.</p></>}
  <details><summary>The science and your next attempt</summary><p>{adventure.science}</p><p>These are bounded crew training scenarios, with a separate simulation clock and saved attempts. The illustrative field is not a measured campaign map. No question asks you to enter a hidden numerical answer.</p></details>
  <button className="btn small" onClick={retry}>Retry these conditions · no resource cost</button>
 </section>;
}
export function Adventures({onClose}:{onClose:()=>void}) {
 const [selected,setSelected]=useState<AdventureId|null>(null),profile=useGame(s=>s.adventures);
 useEffect(()=>{const paused=clock.paused;clock.paused=true;clock.emit();return()=>{clock.paused=paused;clock.emit();};},[]);
 return <Modal onClose={onClose} className="adventures-modal">{selected?<AdventureSession key={selected} id={selected} onBack={()=>setSelected(null)}/>:<div className="stack"><div className="meter-label">Optional · nine independent adventures</div><h1>The crew’s field book</h1><p>Small journeys with something worth bringing back. Drive, listen, repair, photograph and fly. Each takes a few minutes once you know the controls; pause freely and return whenever you like.</p><p className="faint">No expiry, streak, campaign requirement or resource cost. Base ship colours are already yours. These memories record what you did, with standard and slower practice kept separately.</p><div className="adventure-grid">{ADVENTURES.map((a,i)=>{const results=profile.results.filter(r=>r.id===a.id),best=Math.max(0,...results.filter(r=>!r.assisted).map(r=>r.stars)),slower=Math.max(0,...results.filter(r=>r.assisted).map(r=>r.stars));return <button key={a.id} className="adventure-card" onClick={()=>setSelected(a.id)}><AdventureArtwork id={a.id} index={i}/><span className="meter-label">{a.tag}</span><h2>{a.title}</h2><p>{a.goal}</p><span className="memory-grade">{best?`Standard · ${'★'.repeat(best)}`:profile.saves[a.id]?'Resume saved attempt':'Begin a new story'}{slower?` · Slower practice · ${'★'.repeat(slower)}`:''}</span></button>;})}</div></div>}</Modal>;
}
