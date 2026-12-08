import './storyVisual.css';
import cabinInterior from '../assets/cabin-interior.webp';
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

export function EvidenceBoard({query=''}:{query?:string}) {
  const s=useGame();
  const [archive,showArchive]=useState(false);
  const findings=(archive?s.narrativeArchive.findings:s.narrative.findings).filter(f=>`${f.chapter} ${f.observation} ${f.inference} ${f.question}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section className="stack evidence-board" aria-label="Halcyon evidence board">
    <div className="row between"><h2>What we know</h2><button className="btn small" onClick={()=>showArchive(!archive)}>{archive?'This journey':'Retained archive'}</button></div>
    <p className="muted">Observation → supported inference → open question. A finding survives a skipped scene. The retained archive can include discoveries from earlier attempts.</p>
    {!findings.length&&<p className="faint">Your instruments and field work will add evidence here. The next Halcyon cache is a place to investigate, not a promise of an answer.</p>}
    {findings.map(f=><details key={`${f.chapter}-${f.id}`} className="panel panel-pad"><summary>Chapter {f.chapter} · {f.observation.split(/\.(?:\s|$)/)[0]}</summary>
      <dl className="evidence-triad"><div><dt>Observed · original record</dt><dd>{f.observation}</dd></div><div><dt>Supported · interpretation</dt><dd>{f.inference}</dd></div><div><dt>Still open · limits</dt><dd>{f.question}</dd></div></dl>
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
  const [selected,setSelected]=useState<CrewId>('vale');
  const [message,setMessage]=useState('');
  const [coupling,setCoupling]=useState(.2);
  const [repair,setRepair]=useState<'sealed'|'braced'>('sealed');
  const n=s.narrative;
  const duty=(d:Duty,id:CrewId)=>setMessage(assignDuty(d,n.duties[d]?null:id)??'Watch roster updated. Your established procedure and resource limits stay with the task.');
  const logs=s.logs.filter(id=>LOGS[id]&&(LOGS[id].chapter===s.chapter||LOGS[id].chapter===0));
  return <div className="screen scroll crew-screen"><div className="crew-content stack">
    <div className="row between"><div><div className="meter-label">Kestrel{s.appearance.shipAlias.trim()?` · “${s.appearance.shipAlias.trim()}”`:''} · {s.navigatorName.trim() || 'Navigator'}’s watch</div><h1>The cabin</h1></div>
      <button className="btn small" onClick={()=>s.go('hub')}>Back to camp</button></div>
    <p className="crew-goal cabin-goal">{crewGoal(s)}</p>
    <div className="row crew-tabs" role="tablist" aria-label="Cabin workspace"><button role="tab" aria-selected={tab==='crew'} className={`btn ${tab==='crew'?'primary':''}`} onClick={()=>setTab('crew')}>Crew & watches</button><button role="tab" aria-selected={tab==='evidence'} className={`btn ${tab==='evidence'?'primary':''}`} onClick={()=>setTab('evidence')}>Evidence bench</button></div>
    {tab==='evidence'?<><StoryInvestigations key={`${s.runId}-${s.chapter}`}/><EvidenceBoard/></>:<>
      <section className="watch-roster" aria-label="Crew watch roster">{(['vale','ada','tomas','june'] as const).map(id=><button key={id} className={`watch-person ${selected===id?'selected':''}`} aria-pressed={selected===id} onClick={()=>setSelected(id)}>
        <CrewPortrait who={id} size={48}/><span><b>{CREW[id].name}</b><small>{crewAwake(s,id)?'Scheduled watch':'In cryo'}</small></span>
      </button>)}</section>
      <div className="cabin-workspace-layout"><div className="crew-grid selected-crew-work">{(['vale','ada','tomas','june'] as const).filter(id=>id===selected).map(id=><article key={id} className={`panel panel-pad stack crew-card crew-${id}`}>
        <div className="row"><CrewPortrait who={id} size={82}/><div><h2>{CREW[id].name}</h2><div className="crew-role">{CREW[id].role}</div><div className="meter-label">{crewAwake(s,id)?id==='vale'&&n.pod==='braced'?'Briefing watches · Akeem monitors':'Available for scheduled watches':'In cryo · watch not yet needed'}</div></div></div>
        <p>{CREW[id].habit}</p><p className="muted">{CREW[id].home}</p><CrewProfile person={id} />
        {id==='vale'&&<p className="crew-note">{n.choices.report==='quiet'?'Your written reports stay beside her pod. Quiet company counts here.':n.choices.report==='range'?'She asks for the uncertainty with the plan because you offered it at the first watch.':n.choices.report==='plain'?'She carries your short action plan while you work on the measurements.':'“Tell me what we can support. Then tell me what we need to learn.”'}</p>}
        {id==='ada'&&<p className="crew-note">Pod loop · {n.pod==='monitored'?'monitored, awaiting optional repair':n.pod==='sealed'?'sealed joint, steadier thermal margin':'braced joint, closer medical watch'}. Cabin oxygen and food stay on the resource board.</p>}
        {id==='tomas'&&<p className="faint">Plant watch: {crewDutyReadiness(s,'plant').reason}<br />Tow watch: {crewDutyReadiness(s,'tow').reason}</p>}
        {id==='june'&&<p className="faint">Deposit watch: {crewDutyReadiness(s,'geology').reason}</p>}
        {id==='tomas'&&<div className="row surface-wrap"><button className="btn small" disabled={!crewDutyReadiness(s,'plant').ready} onClick={()=>duty('plant',id)}>{n.duties.plant?'Return plant to controller':'Assign repeat plant watch'}</button><button className="btn small" disabled={!crewDutyReadiness(s,'tow').ready} onClick={()=>duty('tow',id)}>{n.duties.tow?'Return towing to controller':'Assign established tow watch'}</button></div>}
        {id==='june'&&<button className="btn small" disabled={!crewDutyReadiness(s,'geology').ready} onClick={()=>duty('geology',id)}>{n.duties.geology?'Return hauls to controller':'Assign sampled deposit watch'}</button>}
      </article>)}</div>
      <CabinKeepsakes/></div>
      <section className="cabin-utilities" aria-label="Personal records and activities">
        <button className="btn" onClick={()=>window.dispatchEvent(new Event('stranded-meet-crew'))}>Meet the crew · recorded introductions</button>
        <button className="btn" onClick={()=>setAdventures(true)}>Open the crew’s field adventures</button>
        <button className="btn" onClick={()=>{preserveExpedition();setNotebook(true);}}>Open Navigator’s Journal</button>
      </section>
      {adventures&&<Adventures onClose={()=>setAdventures(false)}/>}
      {notebook&&s.atlas.find(c=>c.id===s.runId)&&<ExpeditionNotebook card={s.atlas.find(c=>c.id===s.runId)!} onClose={()=>setNotebook(false)}/>}
      <Appearance/>
      <section className="panel panel-pad stack"><div className="row"><CrewPortrait who="echo" size={60}/><h2>ECHO · navigation intelligence</h2></div><CrewProfile person="echo" /></section>
      <p className="faint">The existing expedition provisions include scheduled crew watches and cryo between duties. Assignments supervise repeat procedures after your first hands-on work. They use the same supplies, route estimates and limits.</p>
      {s.chapter>=4&&<section className="panel panel-pad stack"><div className="row"><CrewPortrait who="ada" size={52}/><h2>The pod coupling</h2></div>
        {n.pod!=='monitored'?<p>{n.pod==='sealed'?'A steady lamp and a replaced seal. Two parts were used.':'A fitted brace and Akeem’s watch label. One part was used.'} Akeem has adjusted Tabakova’s watch schedule to this repair.</p>:<>
          <p>A bounded repair for the pod’s thermal loop. Akeem can keep monitoring while you decide. This does not replenish cabin oxygen. Available parts · {s.survival.parts}.</p>
          <label className="field">Repair approach<select className="input" value={repair} onChange={e=>setRepair(e.target.value as typeof repair)}><option value="sealed">Replace seal · 2 parts · longer command watches</option><option value="braced">Fit brace · 1 part · closer medical watch</option></select></label>
          <label className="story-dial">Seat the thermal coupling · target band 0.645–0.715<input type="range" aria-label="Pod thermal coupling" min={0} max={1} step={.005} value={coupling} onChange={e=>setCoupling(Number(e.target.value))}/></label>
          <div className="coupling-meter"><i style={{left:'64.5%',width:'7%'}}/><b style={{left:`${coupling*100}%`}}/></div>
          <button className="btn" disabled={Math.abs(coupling-.68)>.035||s.survival.parts<(repair==='sealed'?2:1)} onClick={()=>setMessage(repairPod(repair,coupling)??'Repair complete. Akeem’s pod record and the cabin lamp have been updated.')}>Secure the coupling</button>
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

/** Decorative cabin view; labelled objects are driven only by retained crew state. */
function CabinKeepsakes() {
  const n=useGame(s=>s.narrative);
  return <section className="cabin-keepsakes panel" aria-label="Objects that reflect the crew’s work">
    <div className="cabin-interior cabin-interior-art" style={{backgroundImage:`linear-gradient(0deg, #070f1a99, transparent 60%), url(${cabinInterior})`}} role="img" aria-label="Kestrel cabin interior illustration. Crew work records are listed below.">
      <div className="cabin-pod-lamps" aria-hidden="true">{[0,1,2,3].map(i=><i key={i} className={i===0&&n.pod==='monitored'?'monitoring':''}/>)}</div>
      <svg className="cabin-object-layer" viewBox="0 0 1536 1024" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="cabin-copper"><stop stopColor="#3d241a"/><stop offset=".38" stopColor="#b17a48"/><stop offset=".55" stopColor="#e0b07b"/><stop offset=".73" stopColor="#765038"/><stop offset="1" stopColor="#291e18"/></linearGradient><linearGradient id="cabin-sample-glass"><stop stopColor="#1b201e"/><stop offset=".3" stopColor="#777a68"/><stop offset=".48" stopColor="#b9baa1"/><stop offset=".6" stopColor="#5b665b"/><stop offset="1" stopColor="#262e2c"/></linearGradient></defs>
        {n.objects.includes('coil-bench')&&<g transform="translate(1248 588)"><ellipse cx="0" cy="26" rx="54" ry="12" fill="#0009"/><path d="M-45 15L42 23L53 13L-34 5Z" fill="#3f403d" stroke="#8e8778"/>{[0,1,2,3,4,5].map(i=><ellipse key={i} cx="0" cy={9-i*6} rx="35" ry="9" fill="none" stroke="url(#cabin-copper)" strokeWidth="5"/>)}{n.objects.includes('coil-restored')&&<path d="M-25 -18L-29 12M25 -15L29 15" stroke="#9cabb0" strokeWidth="5"/>}</g>}
        {n.objects.includes('sample-tray')&&<g transform="translate(1410 620)"><path d="M-42 12L42 25L68 9L-14 -3Z" fill="#151b1c" stroke="#8d8a78"/>{[0,1,2].map(i=><g key={i} transform={`translate(${-16+i*25} ${i*4})`}><ellipse cy="10" rx="10" ry="4" fill="#0007"/><path d="M-8 -28V7Q0 13 8 7V-28Z" fill="url(#cabin-sample-glass)" stroke="#b4b49b" strokeWidth=".7"/><ellipse cy="-28" rx="8" ry="3" fill="#454c49" stroke="#b9bdac"/><path d="M-7 -10L7 -8V-2L-7 -4Z" fill="#bcbba1"/></g>)}</g>}
      </svg>
      <span className="cabin-art-label">Cabin illustration · acquired objects and state records below</span>
    </div>
    <div className="cabin-keepsake-records"><h2>What we carry</h2>
      <div className="row surface-wrap">{n.objects.map(o=><span key={o} className="cabin-label">{objectLabel[o]??o}</span>)}</div>
      <p className="muted">Pod coupling · {n.pod==='monitored'?'Akeem is monitoring the original joint':n.pod==='sealed'?'replacement seal fitted':'brace fitted; closer medical watch'}.</p>
      {n.objects.includes('sample-tray')&&<p className="muted">Freyr’s labelled samples are aboard.</p>}
      {n.objects.includes('coil-bench')&&<p className="muted">Saquibus’s coil housing · {n.objects.includes('coil-restored')?'restored':'open for inspection'}.</p>}
    </div>
  </section>;
}
