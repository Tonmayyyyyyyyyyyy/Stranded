import { crewDutyReadiness } from '../game/crewProfiles';
import { CrewProfile } from './common/CrewProfile';
import { Appearance } from './Appearance';
import { Adventures } from './Adventures';
import { ExpeditionNotebook } from './ExpeditionAlbum';
import { preserveExpedition } from '../game/expeditionRecords';
import { useState } from 'react';
import { CREW, crewAwake, type CrewId, type Duty } from '../game/narrativeState';
import { assignDuty, crewGoal, echoMemory, objectLabel, repairPod } from '../game/narrative';
import { LOGS, playLog } from '../game/story';
import { useGame } from '../game/store';
import { CrewPortrait } from './common/CrewPortrait';
import { StoryInvestigations } from './StoryInvestigations';

export function EvidenceBoard() {
  const s=useGame();
  const [archive,showArchive]=useState(false);
  const findings=archive?s.narrativeArchive.findings:s.narrative.findings;
  return <section className="stack evidence-board" aria-label="Halcyon evidence board">
    <div className="row between"><h2>What we know</h2><button className="btn small" onClick={()=>showArchive(!archive)}>{archive?'This journey':'Retained archive'}</button></div>
    <p className="muted">Observation → supported inference → open question. A finding survives a skipped scene. The retained archive can include discoveries from earlier attempts.</p>
    {!findings.length&&<p className="faint">Your instruments and field work will add evidence here. The next Halcyon cache is a place to investigate, not a promise of an answer.</p>}
    {findings.map(f=><details key={`${f.chapter}-${f.id}`} className="panel panel-pad"><summary>Chapter {f.chapter} · {f.observation.split(/\.(?:\s|$)/)[0]}</summary>
      <dl><dt>Observed</dt><dd>{f.observation}</dd><dt>Supported</dt><dd>{f.inference}</dd><dt>Still open</dt><dd>{f.question}</dd></dl>
      {!!f.previous?.length && <details><summary>Earlier annotations ({f.previous.length})</summary>{f.previous.map((p,i)=><div key={i}><p>{p.observation}</p><p className="muted">{p.inference}</p><p className="faint">{p.question}</p></div>)}</details>}
      <div className="meter-label">Filed with {CREW[f.observer].name}</div></details>)}
  </section>;
}
export function CrewPresence() {
  const s=useGame();
  if(s.settings.freeRoam||s.tutorial.active) return null;
  const awake=s.narrative.awakened;
  return <button className="crew-presence panel" onClick={()=>s.go('crew')} aria-label="Open the crew cabin">
    <span className="crew-miniatures">{(['vale','ada','tomas','june'] as const).map(id=><span key={id} style={{opacity:awake.includes(id)?1:.42}}><CrewPortrait who={id} size={36}/></span>)}</span>
    <span><b>Kestrel cabin</b><small>{awake.length?`${awake.length} crew on scheduled watches`:'Four quiet pod lamps'} · {s.logs.filter(id=>!s.narrativeArchive.read.includes(id)).length} unread logs</small></span>
  </button>;
}
export function Crew() {
  const s=useGame();
  const [notebook,setNotebook]=useState(false);
  const [adventures,setAdventures]=useState(false);
  const [tab,setTab]=useState<'crew'|'evidence'>('crew');
  const [message,setMessage]=useState('');
  const [coupling,setCoupling]=useState(.2);
  const [repair,setRepair]=useState<'sealed'|'braced'>('sealed');
  const n=s.narrative;
  const duty=(d:Duty,id:CrewId)=>setMessage(assignDuty(d,n.duties[d]?null:id)??'Watch roster updated. Your established procedure and resource limits stay with the task.');
  const logs=s.logs.filter(id=>LOGS[id]&&(LOGS[id].chapter===s.chapter||LOGS[id].chapter===0));
  return <div className="screen scroll crew-screen"><div className="crew-content stack">
    <div className="row between"><div><div className="meter-label">Kestrel{s.appearance.shipAlias.trim()?` · “${s.appearance.shipAlias.trim()}”`:''} · {s.navigatorName.trim() || 'Navigator'}’s watch</div><h1>The cabin</h1></div>
      <button className="btn small" onClick={()=>s.go('hub')}>Back to camp</button></div>
    <p className="crew-goal">{crewGoal(s)}</p>
    <div className="row crew-tabs" role="tablist" aria-label="Cabin workspace"><button role="tab" aria-selected={tab==='crew'} className={`btn ${tab==='crew'?'primary':''}`} onClick={()=>setTab('crew')}>Crew & watches</button><button role="tab" aria-selected={tab==='evidence'} className={`btn ${tab==='evidence'?'primary':''}`} onClick={()=>setTab('evidence')}>Evidence bench</button></div>
    {tab==='evidence'?<><StoryInvestigations key={`${s.runId}-${s.chapter}`}/><EvidenceBoard/></>:<>
      <button className="btn" onClick={()=>window.dispatchEvent(new Event('stranded-meet-crew'))}>Meet the crew · recorded introductions</button>
      <button className="btn" onClick={()=>setAdventures(true)}>Open the crew’s field adventures</button>
      {adventures&&<Adventures onClose={()=>setAdventures(false)}/>}
      <button className="btn" onClick={()=>{preserveExpedition();setNotebook(true);}}>Open Navigator’s Journal</button>
      {notebook&&s.atlas.find(c=>c.id===s.runId)&&<ExpeditionNotebook card={s.atlas.find(c=>c.id===s.runId)!} onClose={()=>setNotebook(false)}/>}
      <Appearance/>
      <div className="cabin-shelf" aria-label="Objects that reflect the crew’s work">
        <svg viewBox="0 0 800 155" role="img" aria-label="The cabin, pod indicators, coil bench and sample tray"><path d="M12 140V20L46 5H754L788 20V140Z" fill="#14232c" stroke="#46545d"/><path d="M20 125H780" stroke="#66716d"/>
          {[0,1,2,3].map((i)=><g key={i}><rect x={40+i*68} y="25" width="50" height="91" rx="16" fill="#263640" stroke="#61717b"/><rect x={48+i*68} y="33" width="34" height="56" rx="10" fill="#101c26"/><circle cx={65+i*68} cy="104" r="4" fill={i===0&&n.pod==='monitored'?'#d9ad70':'#94d1bc'}/></g>)}
          <path d="M365 100H510V118H365Z" fill="#44545d"/>{n.objects.includes('coil-bench')&&<g stroke={n.objects.includes('coil-restored')?'#91d1c6':'#cd9d75'} fill="none"><ellipse cx="423" cy="80" rx="34" ry="15"/><ellipse cx="423" cy="74" rx="34" ry="15"/><ellipse cx="423" cy="68" rx="34" ry="15"/></g>}
          <path d="M555 105H650V117H555Z" fill="#5b6262"/>{n.objects.includes('sample-tray')&&[0,1,2,3].map(i=><g key={i}><rect x={566+i*19} y={67-i%2*9} width="11" height={38+i%2*9} rx="4" fill="#c2c3a6" stroke="#e0dec5"/><path d={`M${566+i*19} 93h11`} stroke="#85acbc" strokeWidth="7"/></g>)}
          <rect x="684" y="23" width="65" height="82" rx="3" fill="#bab19a"/>{[0,1,2,3,4].map(i=><path key={i} d={`M694 ${40+i*11}h42`} stroke="#565d5d" strokeWidth="2"/>)}
        </svg>
        <div className="row surface-wrap">{n.objects.map(o=><span key={o} className="cabin-label">{objectLabel[o]??o}</span>)}</div>
      </div>
      <div className="crew-grid">{(['vale','ada','tomas','june'] as const).map(id=><article key={id} className={`panel panel-pad stack crew-card crew-${id}`}>
        <div className="row"><CrewPortrait who={id} size={82}/><div><h2>{CREW[id].name}</h2><div className="crew-role">{CREW[id].role}</div><div className="meter-label">{crewAwake(s,id)?id==='vale'&&n.pod==='braced'?'Briefing watches · Ada monitors':'Available for scheduled watches':'In cryo · watch not yet needed'}</div></div></div>
        <p>{CREW[id].habit}</p><p className="muted">{CREW[id].home}</p><CrewProfile person={id} />
        {id==='vale'&&<p className="crew-note">{n.choices.report==='quiet'?'Your written reports stay beside her pod. Quiet company counts here.':n.choices.report==='range'?'She asks for the uncertainty with the plan because you offered it at the first watch.':n.choices.report==='plain'?'She carries your short action plan while you work on the measurements.':'“Tell me what we can support. Then tell me what we need to learn.”'}</p>}
        {id==='ada'&&<p className="crew-note">Pod loop · {n.pod==='monitored'?'monitored, awaiting optional repair':n.pod==='sealed'?'sealed joint, steadier thermal margin':'braced joint, closer medical watch'}. Cabin oxygen and food stay on the resource board.</p>}
        {id==='tomas'&&<p className="faint">Plant watch: {crewDutyReadiness(s,'plant').reason}<br />Tow watch: {crewDutyReadiness(s,'tow').reason}</p>}
        {id==='june'&&<p className="faint">Deposit watch: {crewDutyReadiness(s,'geology').reason}</p>}
        {id==='tomas'&&<div className="row surface-wrap"><button className="btn small" disabled={!crewAwake(s,id)||!(s.surface.economy?.processed??0)} onClick={()=>duty('plant',id)}>{n.duties.plant?'Return plant to controller':'Assign repeat plant watch'}</button><button className="btn small" disabled={!crewAwake(s,id)||!(s.surface.tows??0)} onClick={()=>duty('tow',id)}>{n.duties.tow?'Return towing to controller':'Assign established tow watch'}</button></div>}
        {id==='june'&&<button className="btn small" disabled={!crewAwake(s,id)||!Object.keys(s.surface.surveyed??{}).length} onClick={()=>duty('geology',id)}>{n.duties.geology?'Return hauls to controller':'Assign sampled deposit watch'}</button>}
      </article>)}</div>
      <section className="panel panel-pad stack"><div className="row"><CrewPortrait who="echo" size={60}/><h2>ECHO · navigation intelligence</h2></div><CrewProfile person="echo" /></section>
      <p className="faint">The existing expedition provisions include scheduled crew watches and cryo between duties. Assignments supervise repeat procedures after your first hands-on work. They use the same supplies, route estimates and limits.</p>
      {s.chapter>=4&&<section className="panel panel-pad stack"><div className="row"><CrewPortrait who="ada" size={52}/><h2>The pod coupling</h2></div>
        {n.pod!=='monitored'?<p>{n.pod==='sealed'?'A steady lamp and a replaced seal. Two parts were used.':'A fitted brace and Ada’s watch label. One part was used.'} Ada has adjusted Vale’s watch schedule to this repair.</p>:<>
          <p>A bounded repair for the pod’s thermal loop. Ada can keep monitoring while you decide. This does not replenish cabin oxygen. Available parts · {s.survival.parts}.</p>
          <label className="field">Repair approach<select className="input" value={repair} onChange={e=>setRepair(e.target.value as typeof repair)}><option value="sealed">Replace seal · 2 parts · longer command watches</option><option value="braced">Fit brace · 1 part · closer medical watch</option></select></label>
          <label className="story-dial">Seat the thermal coupling · target band 0.645–0.715<input type="range" aria-label="Pod thermal coupling" min={0} max={1} step={.005} value={coupling} onChange={e=>setCoupling(Number(e.target.value))}/></label>
          <div className="coupling-meter"><i style={{left:'64.5%',width:'7%'}}/><b style={{left:`${coupling*100}%`}}/></div>
          <button className="btn" disabled={Math.abs(coupling-.68)>.035||s.survival.parts<(repair==='sealed'?2:1)} onClick={()=>setMessage(repairPod(repair,coupling)??'Repair complete. Ada’s pod record and the cabin lamp have been updated.')}>Secure the coupling</button>
        </>}
      </section>}
      <section className="panel panel-pad stack"><div className="row"><CrewPortrait who="echo" size={60}/><div><h2>ECHO’s memory</h2><span className="faint">{s.chapter<3?'Fragments with missing context':s.chapter<8?'Recovered records, unresolved origin':'Archive registered against an independent stellar origin'}</span></div></div>
        <details><summary>Ask what ECHO remembers</summary>{echoMemory(s).map((text,i)=><p key={i}>{text}</p>)}</details>
        <label className="field">Your call sign (optional)<input className="input" maxLength={32} value={s.navigatorName} placeholder="Navigator" onChange={e=>useGame.setState({navigatorName:e.target.value})}/></label>
        <label className="field">Story presentation<select className="input" value={s.storyPreference} onChange={e=>useGame.setState({storyPreference:e.target.value as 'scenes'|'logs', ...(e.target.value==='logs'?{storyQueue:[]}: {})})}><option value="scenes">Crew scenes at safe pauses</option><option value="logs">Quiet watches · collect in Logs</option></select></label>
        <p className="faint">This preference is independent of coaching and difficulty. Discoveries remain available in both modes. No plot answer or relationship requires choosing the long dialogue.</p>
      </section>
    </>}
    {message&&<p className="hint" role="status">{message}</p>}
    <section className="stack"><h2>This chapter’s watch notes</h2><div className="crew-log-list">{logs.map(id=><button key={id} className="btn" onClick={()=>playLog(id)}>{LOGS[id].title}{!s.narrativeArchive.read.includes(id)?' · unread':''}</button>)}</div></section>
  </div></div>;
}
