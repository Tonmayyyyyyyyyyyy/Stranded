import { CREW_PROFILES } from '../../game/crewProfiles';
import { CREW, type Voice } from '../../game/narrativeState';
import { SpeechControls } from './SpeechControls';
export function CrewProfile({person}:{person:Voice}) {
 const p=CREW_PROFILES[person];
 return <details className="crew-profile"><summary>Get to know {CREW[person].name.split(' ')[0]}</summary><div className="stack">
  <h3>How they approach a problem</h3><p>{p.approach}</p>
  <h3>Working together</h3><p>{p.collaboration}</p>
  <h3>{person==='echo'?'The archive':'What home means'}</h3><p>{p.personal}</p>
  <blockquote>{p.voice}</blockquote><SpeechControls text={`${CREW[person].name}. ${p.approach} ${p.collaboration} ${p.personal} ${p.voice}`} />
  <p className="faint">Personnel profile and recorded voice. Current relationships, discoveries and watch availability are shown separately.</p>
 </div></details>;
}
