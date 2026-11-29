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
  return <div className="screen scroll crew-screen"><div className="homecoming stack">
    <div className="meter-label">Kestrel · home</div><h1>A sky with names</h1>
    <HomeSky/>
    <p>{s.arrival&&s.arrival.landing!=='skipped'?'The ship rests on Earth. For a moment, nobody unfastens a harness.':'Earth fills the window. Home traffic has answered. The ship and everyone aboard are accounted for.'}</p>
    <div className="row surface-wrap">{(['vale','ada','tomas','june'] as const).map(id=><div className="row" key={id}><CrewPortrait who={id} size={60}/><span>{CREW[id].name}</span></div>)}</div>
    <h2>Halcyon journal · delivered</h2><p>The original pages, Mira’s corrections and your annotations travel together. Her final camp record confirms that she died on Mars. The journey she left unfinished has reached home.</p>
    {onFumes&&<p className="crew-note">Tomas reads the remaining reserve twice, closes the display, and puts both hands against the cabin wall. “Enough,” he says. “We brought enough.”</p>}
    <p>{s.narrative.choices.home==='people'?'Vale points out the approaching ground crew. “The people waiting under it. You were right.”':s.narrative.choices.home==='quiet'?'Vale takes the next watch. “You said you wanted somewhere you could stop. I’ve got this.”':'Vale looks toward the bright horizon. “When you’re ready, show me morning. I think we have time now.”'}</p>
    <div className="row surface-wrap"><button className="btn" onClick={()=>playLog('cache9')}>Sit with the crew</button>
      {s.arrival?.coordinate&&s.arrival.at!==undefined&&<button className="btn" onClick={()=>showLook(true)}>Look outside and take a photograph</button>}
      <button className="btn primary" onClick={onDebrief}>Open the mission debrief</button></div>
    {look&&s.arrival?.coordinate&&s.arrival.at!==undefined&&<ArrivalFirstLook sys={system} catalog={catalog} site={s.arrival.coordinate} at={s.arrival.at} logs={s.logs} names={s.names} onClose={()=>showLook(false)}/>}
  </div></div>;
}
