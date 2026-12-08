import '../storyVisual.css';
import { Photograph, JournalButton } from '../ExpeditionAlbum';
import { HomeSky } from '../common/HomeSky';
import { countsForCampaign } from '../../game/campaign';
import { useEffect, useState } from 'react';
import { useGame } from '../../game/store';
import { CREW } from '../../game/narrativeState';
import { archiveFailure, failureLines } from '../../game/narrative';
import { SPEAKER, unlockLog, playLog } from '../../game/story';
import { CrewPortrait } from '../common/CrewPortrait';
import { ArrivalFirstLook } from './ArrivalFirstLook';
import { currentWorld } from '../../game/sim';

export function CrewOutcome({kind}:{kind:string}) {
  const s=useGame();
  useEffect(()=>{archiveFailure(useGame.getState(),kind);},[s.runId,s.rewindsUsed,kind]);
  if(s.tutorial.active||s.settings.freeRoam) return null;
  const lines=kind==='success'?[{who:'vale' as const,text:'Everyone accounted for. Keep the observations and the route we actually flew. Those are ours.'}]:failureLines(s,kind);
  return <div className="stack">{lines.map((line,i)=><div className="crew-outcome" key={i}>
    {line.who!=='note'&&<CrewPortrait who={line.who} size={48}/>}
    <div><div className="meter-label">{SPEAKER[line.who].name}{['ada','vale','tomas','june'].includes(line.who)&&!s.narrative.awakened.includes(line.who as 'ada')?' · emergency watch record':''}</div><p>{line.text}</p></div>
  </div>)}</div>;
}
export function Homecoming({onDebrief}:{onDebrief:()=>void}) {
  const s=useGame();
  const [look,showLook]=useState(false);
  const {system,catalog}=currentWorld();
  useEffect(()=>{
    const g=useGame.getState();
    if(!g.narrative.events.includes('homecoming')) useGame.setState({narrative:{...g.narrative,awakened:['vale','ada','tomas','june'],events:[...g.narrative.events,'homecoming']}});
    if (countsForCampaign(g)) useGame.setState({ campaign: { ...g.campaign, 9: { done:true, best:g.campaign[9]?.best ?? {} } } });
    ['cache9','mira9','mira-note-9','mira-correction-9','mars-camp'].forEach(id=>unlockLog(id,id==='cache9'));
  },[]);
  const fuel=s.outcome?.result.fuelLeft;
  const onFumes=fuel!==undefined&&fuel/system.fuelDv<.05;
  const arrivalPhoto=[...s.memories.photos].reverse().find(p=>p.at===s.arrival?.at&&(p.id.includes(':arrival:')||p.title.startsWith('First look from ')));
  const route=s.outcome?.plan;
  return <div className="screen scroll crew-screen"><div className="homecoming stack">
    <div className="meter-label">Kestrel · home</div><h1>A sky with names</h1>
    {arrivalPhoto?<figure className="homecoming-scene"><Photograph id={arrivalPhoto.id} title={arrivalPhoto.title} featured/><figcaption className="faint">Your retained arrival exposure · {arrivalPhoto.location}. This is the photograph you kept.</figcaption></figure>:<HomeSky/>}
    <p>{s.arrival&&s.arrival.landing!=='skipped'?'The ship rests on Earth. For a moment, nobody unfastens a harness.':'Earth fills the window. Home traffic has answered. The ship and everyone aboard are accounted for.'}</p>
    <div className="home-crew">{(['vale','ada','tomas','june'] as const).map(id=><div className="row" key={id}><CrewPortrait who={id} size={60}/><span>{CREW[id].name}</span></div>)}</div>
    <p className="muted">The Navigator and all four crewmates are accounted for. {s.arrival?.landing==='skipped'?'Arrival descent was skipped; no touchdown is reconstructed here.':s.arrival?`Arrival record · ${s.arrival.landing} landing.`:'The orbital arrival record is retained.'}</p>
    <div className="homecoming-keepsakes">
      {route&&<article><b>Your dispatched route</b><p>{s.foldJump?'Stellar fold':route.flyby?'Giant assist':'Direct transfer'} · {s.outcome?.cruise?`recorded cruise ${(s.outcome.cruise.elapsed/86400).toFixed(1)} Earth days`:`planned coast ${(route.tof/86400).toFixed(1)} Earth days`}. Your arrival record, observations and assistance remain together.</p></article>}
      {s.narrative.pod!=='monitored'&&<article><b>Akeem’s final pod watch</b><p>{s.narrative.pod==='sealed'?'The replacement seal is still fitted. Tabakova’s longer command watches are part of this journey.':'The fitted brace and closer medical watches brought Tabakova home. Akeem keeps the repair label.'}</p></article>}
      {s.narrative.objects.includes('sample-tray')&&<article><b>Freyr’s sample tray</b><p>The labelled samples came home with their places and observations. All five names belong on the return manifest.</p></article>}
    </div>
    {s.outcome&&s.outcome.result.path?.length>1&&<RetainedFlightPath points={s.outcome.result.path}/>}
    <h2>Halcyon journal · delivered</h2><p>The original pages, Mira’s corrections and your annotations travel together. Her final camp record confirms that she died on Mars. The journey she left unfinished has reached home.</p>
    {onFumes&&<p className="crew-note">Saquibus reads the remaining reserve twice, closes the display, and puts both hands against the cabin wall. “Enough,” he says. “We brought enough.”</p>}
    <p>{s.narrative.choices.home==='people'?'Tabakova points out the approaching ground crew. “The people waiting under it. You were right.”':s.narrative.choices.home==='quiet'?'Tabakova takes the next watch. “You said you wanted somewhere you could stop. I’ve got this.”':'Tabakova looks toward the bright horizon. “When you’re ready, show me morning. I think we have time now.”'}</p>
    <div className="row surface-wrap"><button className="btn primary" onClick={()=>playLog('cache9')}>Sit with the crew</button>
      {s.arrival?.coordinate&&s.arrival.at!==undefined&&<button className="btn" onClick={()=>showLook(true)}>Look outside and take a photograph</button>}
      <button className="btn" onClick={onDebrief}>Open the mission debrief</button></div>
    <JournalButton/>
    {look&&s.arrival?.coordinate&&s.arrival.at!==undefined&&<ArrivalFirstLook sys={system} catalog={catalog} site={s.arrival.coordinate} at={s.arrival.at} logs={s.logs} names={s.names} onClose={()=>showLook(false)}/>}
  </div></div>;
}

function RetainedFlightPath({points}:{points:[number,number,number][]}) {
  const finite=points.filter(p=>p.every(Number.isFinite));
  if(finite.length<2)return null;
  const xs=finite.map(p=>p[0]),ys=finite.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys);
  const span=Math.max(right-left,top-bottom,1),cx=(left+right)/2,cy=(top+bottom)/2;
  return <details className="panel panel-pad"><summary>The route we recorded</summary><p className="muted">Recorded flight path · heliocentric XY projection. Position is in metres; depth and time spacing are not shown.</p><svg viewBox="0 0 500 240" role="img" aria-label="Recorded flight path projected onto the heliocentric XY plane"><path d="M30 200H470M30 20V200" fill="none" stroke="#66818e"/><polyline points={finite.map(p=>`${250+(p[0]-cx)/span*170},${110-(p[1]-cy)/span*170}`).join(' ')} fill="none" stroke="#a9cdd3" strokeWidth="2"/><text x="35" y="230" fill="#c5d8df" fontSize="12">Plot span {(span/1e9).toFixed(2)} × 10⁹ m · start to arrival</text></svg></details>;
}
