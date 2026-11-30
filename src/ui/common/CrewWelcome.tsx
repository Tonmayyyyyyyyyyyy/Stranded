import { useEffect, useState } from 'react';
import { useGame } from '../../game/store';
import { CREW } from '../../game/narrativeState';
import { CREW_ORDER, CREW_PROFILES, shouldIntroduceCrew } from '../../game/crewProfiles';
import { holdPresentation } from '../../game/presentationPause';
import { Modal } from './widgets';
import { CrewPortrait } from './CrewPortrait';
import { SpeechControls } from './SpeechControls';
import { stopSpeech } from '../../game/speech';

export function CrewWelcomeHost() {
  const s = useGame();
  const [replay, setReplay] = useState(false);
  const open = replay || shouldIntroduceCrew(s);
  const index = Math.max(0, Math.min(CREW_ORDER.length-1, s.crewWelcome.cursor));
  const person = CREW_ORDER[index], profile = CREW_PROFILES[person];
  useEffect(() => {
    const show = () => { const g=useGame.getState();g.set({crewWelcome:{...g.crewWelcome,cursor:g.crewWelcome.completed?0:g.crewWelcome.cursor}});setReplay(true); };
    window.addEventListener('stranded-meet-crew',show);return()=>window.removeEventListener('stranded-meet-crew',show);
  }, []);
  useEffect(() => { if (open) { const release=holdPresentation();return()=>{release();stopSpeech();}; } },[open]);
  useEffect(()=>()=>stopSpeech(),[index]);
  if (!open) return null;
  const close=(completed=false)=>{s.set({crewWelcome:{offered:true,cursor:index,completed:s.crewWelcome.completed||completed}});setReplay(false);};
  return <Modal onClose={()=>close()} className="crew-welcome">
    <div className="meter-label">At camp · meet the crew · {index+1}/{CREW_ORDER.length}</div>
    <div className="row"><CrewPortrait who={person} size={88}/><div><h2>{CREW[person].name}</h2><p className="crew-role">{CREW[person].role}</p></div></div>
    <p>{profile.introduction}</p><SpeechControls text={`${CREW[person].name}. ${profile.introduction}`} />
    <p className="faint">Personnel recordings from before the fold. These introductions do not wake the cryo crew or assign duties. Their current watch availability is shown in the cabin.</p>
    <div className="row between"><button className="btn ghost" onClick={()=>close()}>Meet them later</button><button className="btn primary" onClick={()=>index===CREW_ORDER.length-1?close(true):s.set({crewWelcome:{...s.crewWelcome,cursor:index+1}})}>{index===CREW_ORDER.length-1?'Back to camp':'Next crewmate'}</button></div>
    <p className="faint">You can replay these introductions and learn more about each person in Crew. The expedition is paused while you read.</p>
  </Modal>;
}
