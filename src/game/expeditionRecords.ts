import { measurementMethodLabel } from './accessibility';
import { DAY } from '../engine/constants';
import { chapterOf } from './campaign';
import { clock } from './clock';
import { useGame, type GameState } from './store';
import type { AtlasCard } from './atlas';
import { ACCENTS, freshMemories, identityOf, identityKey, type ActivityMedal, type ExpeditionRecord, type JournalEntry } from './expeditionRecord';
import { assistedFlight } from './piloting';

/** Snapshots contain only events the player actually acquired. No world truth is
 * consulted here; completed numerical comparisons are owned by the debrief. */
export function expeditionRecord(s: GameState, revealed = false, at = clock.t): ExpeditionRecord {
  const identity = { ...identityOf(s), assisted: assistedFlight(s) || identityOf(s).assisted };
  const entries: JournalEntry[] = [];
  const add = (id: string, when: number, title: string, text: string, author?: string) => entries.push({ id, at: when, title, text, author });
  if (s.readings.length) add('observations', s.readings.at(-1)!.at, 'A record made by hand', `${s.readings.length} instrument records; ${s.readings.filter(r=>r.kept).length} currently kept. Originals and exclusions belong to the field log.`);
  for (const [key, value] of Object.entries(s.sheet)) if (value) add(`sheet-${key}`, at, `Worksheet · ${key}`, `${value.value.toPrecision(6)} ± ${value.sigma.toPrecision(3)} (SI units). Player-entered estimate as of this snapshot; not a published true value.`);
  for (const f of s.narrative.findings) add(`finding-${f.id}`, f.at, f.id.replaceAll('-', ' '), `${f.observation}\nInterpretation: ${f.inference}\nOpen question: ${f.question}`, f.observer);
  for (const f of (s.surface.fieldLog ?? []).slice(0,16)) add(`field-${f.at}-${f.title}`, f.at, f.title, f.detail);
  for (const [key, choice] of Object.entries(s.narrative.choices)) add(`choice-${key}`, at, `Crew record · ${key}`, `Your recorded choice: ${choice}. Snapshot date shown; the original choice time was not recorded.`, s.navigatorName || 'Navigator');
  if (s.narrative.pod !== 'monitored') add('pod', at, 'Akeem’s repair watch · snapshot', s.narrative.pod === 'sealed' ? 'The thermal coupling was sealed with two spare parts. The pod lamp is steady.' : 'The one-part brace is fitted. Akeem maintains the closer monitoring watch.', 'Akeem');
  for (const p of s.predictions.filter(p=>p.result)) add(`prediction-${p.id}`, p.due, p.fieldTrial ? 'An estimate met an observation' : 'A forecast checked', `${p.kind} · ${p.result!.z <= 1 ? 'comparison fell inside' : 'comparison fell outside'} the committed range. Original range and result remain in the forecast log.`);
  if (s.arrival?.at !== undefined) add('arrival', s.arrival.at, 'A new horizon', `${s.arrival.site} · ${s.arrival.landing} landing${s.arrival.precision === undefined ? '' : ` · ${s.arrival.precision.toFixed(1)} m from the selected pad`}.`);
  if (s.accessUsed?.length) add('access-methods', at, 'Measurement methods', s.accessUsed.map(measurementMethodLabel).join(', ') + '. Control preferences do not change scientific difficulty or impose flight penalties.');
  const m = s.memories ?? freshMemories();
  return { identity, title: s.names.star ? `${s.names.star} system` : `System ${s.seed}`, navigator: s.navigatorName || 'Navigator',
    ship: s.appearance?.shipAlias.trim() || 'Kestrel', chapterName: chapterOf(s.chapter).title, elapsed: at,
    entries: entries.sort((a,b)=>a.at-b.at), photos: [...m.photos], sketches: [...s.constellationSketches],
    edits: structuredClone(m.edits), medals: [...m.medals], crew: [...s.narrative.awakened], accent: ACCENTS[s.appearance?.color ?? 'blue'],
    route: s.outcome ? { depart:s.outcome.plan.departTime, duration:s.outcome.plan.tof, family:s.foldJump?'Stellar fold':s.outcome.plan.flyby?'Giant assist':'Direct transfer' } : undefined,
    inputCount: Object.keys(s.sheet).length, revealed };
}
export function unfinishedCard(s: GameState, at = clock.t, includeFieldJournal = false): AtlasCard | null {
  if (!s.runId || s.tutorial.active || s.schoolSession || s.settings.flightPractice || s.debriefSeen) return null;
  if (s.settings.freeRoam && !includeFieldJournal && !s.memories.photos.length && !s.constellationSketches.length) return null;
  if (!(at > 0 || s.readings.length || s.narrative.findings.length)) return null;
  const arrived=!!s.foldJump||s.phase==='results'&&!!s.arrival&&s.outcome?.result.outcome==='success';
  return { id:s.runId, seed:s.seed, mode:s.settings.difficulty, survival:s.settings.survival, date:Date.now(), names:{...s.names},
    outcome:arrived?'success':'unfinished', grade:'—', score:0, status:arrived?'finished':'unfinished', camp:s.camp, predictions:{made:0,inside:0}, rows:[], record:expeditionRecord(s,false,at) };
}
export function preserveExpedition(includeFieldJournal = false) {
  const s=useGame.getState(), card=unfinishedCard(s, clock.t, includeFieldJournal);
  if (card) useGame.setState({atlas:[...s.atlas.filter(c=>c.id!==card.id),card]});
  return card;
}
export function updateRecord(id:number, edit:(record:ExpeditionRecord)=>ExpeditionRecord) {
  const s=useGame.getState();
  const card=s.atlas.find(c=>c.id===id);
  if (!card?.record) return;
  const record=edit(card.record);
  useGame.setState({atlas:s.atlas.map(c=>c.id===id?{...c,record}:c),
    ...(id===s.runId?{memories:{...s.memories,edits:record.edits,photos:record.photos}}:{})});
}
export function recordMedal(m: Omit<ActivityMedal,'at'|'context'> & { context?: string }) {
  const s=useGame.getState();
  if (s.tutorial.active || s.settings.freeRoam || s.schoolSession || s.settings.flightPractice) return;
  const medal={...m,at:clock.t,context:`${identityKey(identityOf(s))}:${m.context ?? m.kind}`};
  // One result per concrete attempt; reloading a completion never adds another.
  if(s.memories.medals.some(x=>x.id===m.id)) return;
  useGame.setState({memories:{...s.memories,medals:[...s.memories.medals,medal]}});
}
export function personalBests(cards:AtlasCard[]) {
  const groups=new Map<string,{card:AtlasCard;medal:ActivityMedal}>();
  for(const card of cards) for(const medal of card.record?.medals??[]) {
    const key=`${medal.context}:${medal.assisted?'assisted':'manual'}`;
    const prior=groups.get(key);
    if(!prior||medal.quality>prior.medal.quality) groups.set(key,{card,medal});
  }
  return [...groups.values()];
}
export const journalDay=(at:number)=>`Day ${(at/DAY+1).toFixed(2)}`;

export function scoreBests(cards:AtlasCard[]) {
  const best=new Map<string,AtlasCard>();
  for(const card of cards) {
    const i=card.record?.identity;if(!i||!card.record?.revealed||card.status!=='finished'||i.assisted||i.practice||card.assisted)continue;
    const key=identityKey(i),previous=best.get(key);
    if(!previous||card.score>previous.score)best.set(key,card);
  }
  return [...best.values()];
}
