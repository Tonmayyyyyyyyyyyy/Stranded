import type { GameState, EchoLine } from './store';

export type CrewId = 'vale' | 'ada' | 'tomas' | 'june';
export type Voice = CrewId | 'echo';
export type Duty = 'plant' | 'tow' | 'geology';
export interface Finding {
  id: string; chapter: number; at: number; observer: Voice;
  observation: string; inference: string; question: string;
  previous?: { observation:string; inference:string; question:string; at:number }[];
}
export interface Narrative {
  awakened: CrewId[];
  choices: Record<string, string>;
  duties: Partial<Record<Duty, CrewId>>;
  pod: 'monitored' | 'sealed' | 'braced';
  objects: string[];
  events: string[];
  findings: Finding[];
  played: string[];
  cursor: Record<string, number>;
  active: string | null;
  snapshots: Record<string, { who: string; text: string }[]>;
}
export interface NarrativeArchive { findings: Finding[]; read: string[] }
export const CREW: Record<Voice, { name: string; role: string; color: string; habit: string; home: string }> = {
  vale: { name: 'Toma Tabakova', role: 'Commander · decisions and departure', color: '#e7b983', habit: 'Keeps a paper list of everyone aboard. Crosses off tasks, never names.', home: 'Wants to hear her daughter complain about an ordinary morning.' },
  ada: { name: 'Akeem Salifu', role: 'Medic · cryo and living conditions', color: '#91d1c6', habit: 'Separates what he has measured from what he suspects. Puts a warm cup in your hands before asking a difficult question.', home: 'Promised his brother he would come back for the garden they planted.' },
  tomas: { name: 'Saquibus Chariarius', role: 'Engineer · power, towing and flight hardware', color: '#f0ab83', habit: 'Talks with his hands. Names repairs after the person who helped. Dry jokes when a machine finally behaves.', home: 'Has a half-built boat in a garage. It has never needed an error bar.' },
  june: { name: 'Freyr Hammer', role: 'Geologist · ice, terrain and field evidence', color: '#c5c995', habit: 'Notices the small thing everyone walked past. Labels samples with both a number and a place worth remembering.', home: 'Wants to bring one ordinary Earth pebble on his next expedition.' },
  echo: { name: 'ECHO', role: 'Navigation intelligence · arithmetic and archive memory', color: '#8fbfe8', habit: 'Keeps originals beside corrections. Asks before explaining. Remembers only what this expedition has actually done.', home: 'Wants Mira’s unfinished work to arrive with its uncertainties intact.' },
};
export function freshNarrative(chapter = 1): Narrative {
  return { awakened: chapter >= 3 ? ['vale', 'ada', 'tomas', 'june'] : chapter === 2 ? ['vale', 'ada', 'tomas'] : [],
    choices: {}, duties: {}, pod: 'monitored', objects: [], events: [], findings: [], played: [], cursor: {}, active: null, snapshots: {} };
}
/** Only a successful, sequential campaign leg carries relationships forward. */
export function nextNarrative(s: GameState, chapter: number, campaign: boolean): Narrative {
  if (!campaign || s.settings.campaignRun === false || chapter !== s.chapter + 1 || !(s.foldJump || s.outcome?.result.outcome === 'success')) return freshNarrative(chapter);
  const old = s.narrative ?? freshNarrative(s.chapter);
  return { ...old, awakened: [...new Set([...old.awakened, ...freshNarrative(chapter).awakened])], played: [], cursor: {}, active: null, snapshots: {} };
}
export function crewAwake(s: Pick<GameState, 'narrative' | 'chapter' | 'phase'>, id: CrewId) {
  return (s.narrative ?? freshNarrative(s.chapter)).awakened.includes(id) && !['prologue', 'intro', 'title'].includes(s.phase);
}
export function crewReviewer(s: GameState, key: string): Voice {
  const id: CrewId = /R1|dPar|thetaP/.test(key) ? 'june' : /P1|S2|tOpp/.test(key) ? 'vale' : 'tomas';
  return crewAwake(s, id) ? id : 'echo';
}
export function dutyOperator(s: GameState, duty: Duty): Voice {
  const id = s.narrative?.duties[duty];
  return id && crewAwake(s, id) ? id : 'echo';
}
/** Route existing practical guidance to a qualified, available crewmate. */
export function crewVoice(s: GameState, line: EchoLine): EchoLine {
  if (line.speaker || s.tutorial.active || s.settings.freeRoam) return line;
  const role: Partial<Record<string, CrewId>> = { gravity: 'tomas', radius: 'june', mass: 'june', plan: 'vale', lowLife: 'ada', roverArrived: 'june', flare: 'ada', lockedSky: 'june', nameIt: 'june', relayHint: 'tomas', identify:'june', year:'june', track:'tomas', retrograde:'vale', parallax:'june', moon:'tomas', predict:'vale', transitSoon:'tomas' };
  const key = line.id.startsWith('transitSoon-') ? 'transitSoon' : line.id;
  const speaker = role[key];
  if (!speaker || !crewAwake(s, speaker)) return line;
  const text: Record<string, string> = {
    identify: 'A steady blue light is a candidate, not an identification by color alone. Give it a telescope sighting and see how it behaves against the stars.',
    year: 'Keep the star’s position against the background at dawn or dusk, then come back on another date. The long baseline is part of the instrument.',
    track: 'The tracker can repeat your pointing each clear night. I’ll keep the mount checks with its log. We need the times as well as the angles.',
    retrograde: 'The recorded path is turning back against the stars. We are overtaking the outer planet. Keep enough points on both sides to locate the middle of the loop.',
    parallax: 'A nearby opposition gives us a useful baseline experiment. Put the rover east and capture the planet at the same time from both sites. I want both locations on the record.',
    moon: 'There’s a small companion beside the planet. Track its angular separation and period. The scale you measure for the system lets us turn those into a mass estimate.',
    predict: 'Two dated sightings can support a first prediction. Put a range around it and choose a later date to check. Being surprised usefully is progress.',
    transitSoon: 'The inner planet is approaching the star in our current model. Have the solar camera ready. Keep the event timing separate from the beacon receiver.',
    gravity: 'The rig is steady. Your thumb has the same delay whether you time one swing or twenty. Give it twenty and spread that timing error across them.',
    radius: 'From the hill, measure the horizon below level. Keep the height and the air conditions with the angle. A beautiful horizon can still be a biased one.',
    mass: 'Gravity and radius belong together. M = gR²/G. Bring both uncertainties to the sheet. Squaring the radius magnifies its relative uncertainty.',
    plan: 'We have a working model. Bring it to the launch planner. Show me the fuel remaining and the supplies the wait would use. We can choose together.',
    lowLife: 'Our supply margin is below fifteen percent. I’m checking the cabin and pods separately. Review the remaining flight and waiting time before committing.',
    roverArrived: 'The rover is at the station. Both cameras share a clock. We need the planet high enough in both skies for a useful pair.',
    flare: 'The glow has risen. Protect the optical work until it fades. Our count can estimate risk over an interval. It cannot promise a quiet hour.',
    lockedSky: 'The same light, all day. This world turns once per orbit. Look at the stars instead of waiting for a sunset that won’t come.',
    nameIt: 'We keep calling it “the blue one”. You can name it on the sheet. I’ll put your name for it on the sample labels.',
    relayHint: 'There’s a moving light near dusk. Try the narrow-field scope. If it’s hardware, a hull marking would tell us more than a short arc.',
  };
  return { ...line, speaker, text: text[key] ?? line.text };
}
export function storySafe(s: GameState, realtime: boolean) {
  return !s.tutorial.active && !s.schoolOpen && !s.schoolSession && !s.settings.freeRoam && !realtime &&
    (s.phase === 'results' || s.phase === 'play' && (['hub', 'codex', 'crew'].includes(s.screen) || s.screen === 'launch' && s.chapter === 8) &&
      !s.surface.task && !s.surface.manualDriving && !s.roverOuting && !s.pendingLaunch);
}
