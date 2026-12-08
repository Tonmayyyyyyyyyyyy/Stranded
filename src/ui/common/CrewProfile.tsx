import { CREW_PROFILES } from '../../game/crewProfiles';
import { CREW, type Voice } from '../../game/narrativeState';

/** The part that matters for play: what this person does and what they need from you. */
export function CrewJob({person}:{person:Voice}) {
 const p=CREW_PROFILES[person];
 return <div className="crew-job">
  <ul>{p.does.map(d=><li key={d}>{d}</li>)}</ul>
  <p className="crew-needs"><b>Needs from you:</b> {p.needs}</p>
 </div>;
}
/** Personality, folded away. */
export function CrewProfile({person}:{person:Voice}) {
 const p=CREW_PROFILES[person];
 return <details className="crew-profile"><summary>About {CREW[person].name.split(' ')[0]}</summary>
  <p>{p.about}</p><blockquote>{p.voice}</blockquote>
 </details>;
}
