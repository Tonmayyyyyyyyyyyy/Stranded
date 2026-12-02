import { isPresentationPaused } from '../game/presentationPause';
import { AdventureArtwork } from './common/AdventureArtwork';
import { useEffect, useRef, useState } from 'react';
import { ADVENTURES, ADVENTURE_VERSION, advanceAdventure, adventureResult, angleDifference, eclipseOffset, ghostPosition, iceGates, isCamera, isLander, isOrbital, keepAdventure, newAdventure, recorderPosition, speed, starAltitude, stations, sunAngle, type AdventureControls, type AdventureId, type AdventureState } from '../game/adventures';
import { clock } from '../game/clock';
import { useGame } from '../game/store';
import { Modal } from './common/widgets';
import { CrewPortrait } from './common/CrewPortrait';
import { activeDialog } from './common/dialogFocus';

function Field({s}:{s:AdventureState}) {
 const land=isLander(s),orbital=isOrbital(s),camera=isCamera(s),p=ghostPosition(s),recorder=recorderPosition(s.t);
 const marker=(x:number,y:number,label:string,color='#e8c796')=><g key={label}><circle cx={x} cy={y} r="16" fill="none" stroke={color} strokeDasharray="4 3"/><text x={x} y={y-22} textAnchor="middle" fill={color} fontSize="18">{label}</text></g>;
 return <svg className="adventure-field" viewBox="0 0 600 400" role="img" aria-label={`${s.id} field. Position ${s.x.toFixed(0)}, ${s.y.toFixed(0)} metres.`}>
  <defs><linearGradient id="field-sky" x2="0" y2="1"><stop stopColor="#081626"/><stop offset="1" stopColor="#233d48"/></linearGradient><pattern id="field-grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M0 50V0H50" stroke="#8aafa9" strokeOpacity=".13" fill="none"/></pattern></defs>
  <rect width="600" height="400" fill="url(#field-sky)"/>
  {land||orbital?Array.from({length:40},(_,i)=><circle key={i} cx={(i*139+11)%590} cy={(i*83+9)%340} r={i%4===0?1.5:.7} fill="#d7e4df" opacity=".55"/>):<><path d="M0 45Q140 95 260 32T600 55V370H0Z" fill="#303f43"/><path d="M0 335Q150 280 250 335T600 300V400H0Z" fill="#4f5150"/><rect x="15" y="15" width="570" height="350" rx="24" stroke="#b2b8a1" strokeDasharray="5 7" fill="url(#field-grid)"/>
  {s.id==='blue-crossing'?<path d="M160 75H480V330H160Z" fill="#77b9ce" opacity=".3"/>:<g fill="#807665" opacity=".5">{Array.from({length:24},(_,i)=><path key={i} d={`M${205+i%6*33} ${145+Math.floor(i/6)*32}l12 -8 10 18 -17 6Z`}/>)}</g>}</>}
  {orbital&&<rect x="15" y="15" width="570" height="350" stroke="#a5bdb3" strokeDasharray="5 7" fill="url(#field-grid)"/>}
  {s.id==='last-light'&&<><rect x={Math.max(15,Math.min(585,610-s.t*1.3))} y="15" width={585-Math.max(15,Math.min(585,610-s.t*1.3))} height="350" fill="#030914" opacity=".65"/>{marker(270,65,'Ridge charger','#a8d5bd')}</>}
  {!land&&<>{marker(60,300,orbital?'Origin port':'Camp')}<polyline points={s.trace.map(([x,y])=>`${x},${y}`).join(' ')} stroke="#b5cdca" strokeWidth="1" opacity=".45" fill="none"/></>}
  {(s.id==='last-light'||s.id==='glass-garden')&&s.stage===0&&marker(500,170,s.id==='last-light'?'Rover':'Greenhouse')}
  {s.id==='ghost-signal'&&<>{stations.map((q,i)=>marker(q.x,q.y,`${i<s.stage?'✓ ':''}Station ${i+1}`,i===s.stage?'#f1c58a':'#9ab6b6'))}{s.bearings.map((b,i)=><line key={i} x1={b.x} y1={b.y} x2={b.x+600*Math.sin(b.angle*Math.PI/180)} y2={b.y-600*Math.cos(b.angle*Math.PI/180)} stroke="#8ed4bf" opacity=".5" strokeDasharray="5 4"/>)}{s.stage>=3&&marker(p.x,p.y,'Source')}</>}
  {camera&&marker(390,105,'Observation ridge')}
  {s.id==='quiet-grid'&&<>{s.stage===0&&marker(190,290,'Connector')}{marker(440,100,'Solar array')}<g transform={`translate(440 100) rotate(${s.aim})`}><path d="M-22 -12H22V12H-22Z" fill="#507ca0" stroke="#a5c6d5"/><path d="M0 -12V12M-22 0H22" stroke="#d0cbb4"/></g></>}
  {s.id==='blue-crossing'&&<>{iceGates.map((q,i)=>marker(q.x,q.y,`${i<s.stage?'✓ ':''}Gate ${i+1}`,i===s.stage?'#f1c58a':'#9ab6b6'))}{marker(550,90,'Shelter')}</>}
  {orbital&&s.stage===0&&<>{marker(recorder.x,recorder.y,'Recorder')}<path d={`M${recorder.x-5} ${recorder.y-4}h10v8h-10Z`} fill="#e9c188"/></>}
  {land?<><path d="M0 365L50 351 105 369 160 354 240 365H340L420 354 500 368 555 350 600 366V400H0Z" fill="#505555"/><path d="M288 363H312" stroke="#a5dbc4" strokeWidth="4"/><text x="300" y="388" textAnchor="middle" fill="#c2e3d6" fontSize="12">PAD · x = 300 m</text><g transform={`translate(${s.x} ${365-s.y*1.8})`}><path d="M-9 8L-6 -9H6L9 8Z" fill="#d4d7cb"/><path d="M-5 10L0 18 5 10" fill="#efb57a"/><path d="M-14 12L-8 5M8 5L14 12" stroke="#d4d7cb"/></g></>:<g transform={`translate(${s.x} ${s.y})`}><circle r="18" fill="#9bcbd3" opacity=".12"/><rect x="-8" y="-5" width="16" height="10" rx="3" fill="#d0e0d8" stroke="#213b42"/><path d={`M0 0l${s.vx*6} ${s.vy*6}`} stroke="#edc18b" strokeWidth="2"/>{s.stage>0&&(s.id==='last-light'||s.id==='glass-garden')&&<rect x="-20" y="-4" width="9" height="8" fill="#e7b78b"/>}{s.id==='ghost-signal'&&<path d={`M0 0l${40*Math.sin(s.aim*Math.PI/180)} ${-40*Math.cos(s.aim*Math.PI/180)}`} stroke="#a1dec6"/>}</g>}
  <text x="20" y="390" fill="#b8cbc9" fontSize="11">{land?'Side view · height scale 1.8 px/m':orbital?'Orbit frame · x radial, y along-track · 50 m grid':'Plan view · 50 m grid · marked boundary · north ↑ east →'}</text>
 </svg>;
}
function CameraView({s}:{s:AdventureState}) {
 const dx=angleDifference(90,s.aim)*8,dy=(s.elevation-starAltitude(s))*8,moon=eclipseOffset(s)*130;
 return <svg viewBox="0 0 300 140" className="adventure-camera" role="img" aria-label="Filtered camera view with aiming reticle">
  <rect width="300" height="140" fill={s.id==='dawn-vale'?'#4b4650':'#0b1a29'}/><path d="M0 115Q45 100 80 113T170 108T300 111V140H0Z" fill="#1c3038"/>
  <g transform={`translate(${150+dx} ${70+dy})`}><circle r={s.id==='eclipse-chase'?32.5:10} fill="#f3d3a2"/>{s.id==='eclipse-chase'&&<circle cx={moon} r="35.1" fill="#0a1623"/>}</g>
  <path d="M125 70H140M160 70H175M150 45V60M150 80V95" stroke="#a9ddc8"/><rect x="120" y="40" width="60" height="60" rx="4" stroke="#b2d8ca" fill="none" strokeDasharray="4 5"/>
 </svg>;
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
     if(down&&e.key==='p'){setPaused(v=>!v);keys.current.clear();}if(down&&!e.repeat&&e.key==='e')action.current=true;};
   const down=(e:KeyboardEvent)=>key(e,true),up=(e:KeyboardEvent)=>key(e,false),blur=()=>{keys.current.clear();action.current=false;setPaused(true);setThrottle(0);save();};
   window.addEventListener('keydown',down,true);window.addEventListener('keyup',up,true);window.addEventListener('blur',blur);window.addEventListener('stranded-pause',blur);document.addEventListener('visibilitychange',blur);
   return()=>{clearInterval(frame);window.removeEventListener('keydown',down,true);window.removeEventListener('keyup',up,true);window.removeEventListener('blur',blur);window.removeEventListener('stranded-pause',blur);document.removeEventListener('visibilitychange',blur);save();};
 },[]);
 const retry=()=>{live.current=newAdventure(id,s.seed);setS(live.current);setPaused(true);setThrottle(0);setSlow(false);keys.current.clear();action.current=false;setAim(live.current.aim);setElevation(live.current.elevation);setLoad(live.current.load);save();};
 const target=ghostPosition(s),signal=Math.max(0,Math.cos(angleDifference(aim,Math.atan2(target.x-s.x,s.y-target.y)*180/Math.PI)*Math.PI/180))**16;
 return <section ref={arena} tabIndex={0} aria-label={`${adventure.title} controls`} data-game-controls className="adventure-session stack" onPointerDown={e=>{if(!(e.target as Element).closest('button,input,select,textarea,a,summary'))arena.current?.focus({preventScroll:true});}}><div className="row between"><div><div className="meter-label">Crew field simulation · {adventure.tag}</div><h1>{adventure.title}</h1></div><button className="btn" onClick={()=>{save();onBack();}}>Save & return</button></div>
  <div className="adventure-brief"><CrewPortrait who={adventure.crew} size={64}/><p>{adventure.intro}</p></div><p>{adventure.goal}</p>
  <div className="adventure-instruments"><span>Elapsed <b>{s.t.toFixed(0)} s</b></span><span>Speed <b>{speed(s).toFixed(2)} m/s</b></span><span>{isLander(s)||isOrbital(s)?<>Thrust Δv <b>{s.impulse.toFixed(1)} m/s</b></>:<>Battery <b>{s.energy.toFixed(1)} {s.id==='quiet-grid'?'Wh':'%'}</b></>}</span>{s.id==='glass-garden'&&<span>Tray <b>{s.integrity.toFixed(0)}%</b></span>}{isLander(s)&&<span>Vertical speed · up + <b>{s.vy.toFixed(2)} m/s · height {s.y.toFixed(0)} m</b></span>}</div>
  <div className="adventure-scene"><Field s={s}/>{paused&&!s.done&&!s.failed&&<div className="adventure-paused">PAUSED · plan your next move</div>}</div>
  <p className="adventure-status" role="status">{s.note}</p>
  {s.done?<section className="adventure-outcome"><div className="meter-label">{result?.assisted?'Slower practice':'Standard pace'} · personal field record</div><h2>{'★'.repeat(result?.stars??1)} Adventure complete</h2><p>{adventure.epilogue}</p><p className="faint">{result?.stars===3?'A careful recovery.':s.id==='glass-garden'?'For another star: protect the tray with gentler acceleration and a smoother route.':isLander(s)?'For another star: reduce touchdown speed and pad offset.':isOrbital(s)?'For another star: use earlier, smaller counter-thrusts to preserve thrust Δv.':'For another star: reduce powered travel and preserve battery reserve.'} This memory is kept once per setup and assistance level. Repeats earn no campaign points or supplies.</p>{s.frames.length>0&&<div className="adventure-frames">{s.frames.map((f,i)=><figure key={i}><CameraView s={{...s,t:f.at,aim:f.aim,elevation:f.elevation}}/><figcaption>Frame {i+1} · {f.at.toFixed(1)} s</figcaption></figure>)}</div>}</section>:s.failed?<p className="callout warn">{s.failed}</p>:<>
  <div className="row surface-wrap"><button className="btn primary" onClick={()=>{setPaused(v=>!v);keys.current.clear();action.current=false;arena.current?.focus({preventScroll:true});}}>{paused?'Start / resume':'Pause'}</button><label className="journal-include"><input type="checkbox" checked={slow} onChange={e=>{setSlow(e.target.checked);if(e.target.checked){live.current={...live.current,assisted:true};setS(live.current);save();}}}/>Half-speed practice · labelled separately</label></div>
  <div className="adventure-controls"><div className="adventure-pad"><Hold label="↑" k="ArrowUp" keys={keys}/><div className="row"><Hold label="←" k="ArrowLeft" keys={keys}/>{!isOrbital(s)&&!isLander(s)&&<Hold label="Brake" k=" " keys={keys}/>}<Hold label="→" k="ArrowRight" keys={keys}/></div><Hold label="↓" k="ArrowDown" keys={keys}/></div><div className="stack adventure-dials">
  {isLander(s)&&<label className="field">Main engine · {(throttle*100).toFixed(0)}% · hover ≈ 43%<input type="range" min="0" max="1" step=".01" value={throttle} onChange={e=>setThrottle(+e.target.value)}/></label>}
  {(isCamera(s)||s.id==='ghost-signal'||s.id==='quiet-grid')&&<label className="field">{isCamera(s)?'Camera azimuth':s.id==='quiet-grid'?'Array normal':'Receiver bearing (0° north, 90° east)'} · {aim.toFixed(0)}°<input type="range" min={s.id==='ghost-signal'?-180:0} max={s.id==='ghost-signal'?180:180} step=".5" value={aim} onChange={e=>setAim(+e.target.value)}/></label>}
  {isCamera(s)&&<><label className="field">Camera altitude · {elevation.toFixed(1)}°<input type="range" min="-10" max="60" step=".25" value={elevation} onChange={e=>setElevation(+e.target.value)}/></label><CameraView s={{...s,aim,elevation}}/><span className="faint">Star: azimuth 90° · altitude {starAltitude(s).toFixed(1)}°</span></>}
  {s.id==='ghost-signal'&&<><label>Signal strength <meter aria-label="Signal strength" aria-valuetext={`${(signal*100).toFixed(0)} percent`} min="0" max="1" value={signal}/><output> {(signal*100).toFixed(0)}%</output></label><span>Station {Math.min(3,s.stage+1)} · stable lock {s.hold.toFixed(1)} / 2 s</span><p className="faint">Sweep the bearing slider slowly; the percentage rises toward the source. Stop at the marked station and hold the strongest bearing for two seconds.</p></>}
  {s.id==='quiet-grid'&&<><label className="field">Optional load · {load} W<input type="range" min="0" max="900" step="25" value={load} onChange={e=>setLoad(+e.target.value)}/></label><span>Sun bearing {sunAngle(s).toFixed(1)}° · generation {s.stage>=2?(1800*Math.max(0,Math.cos(angleDifference(aim,sunAngle(s))*Math.PI/180))).toFixed(0):0} W · essential load 600 W · stable {s.hold.toFixed(1)} / 10 s</span></>}
  {!isLander(s)&&<button className="btn" disabled={paused} onClick={()=>action.current=true}>{isCamera(s)?'Take exposure':s.id==='quiet-grid'?'Pick up / fit connector':s.id==='ghost-signal'?'Recover recorder':'Couple / collect / dock'} · E</button>}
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
