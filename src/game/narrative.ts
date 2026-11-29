import { DAY } from '../engine/constants';
import { clock } from './clock';
import { useGame, type GameState } from './store';
import { CREW, crewAwake, freshNarrative, type CrewId, type Duty, type Finding } from './narrativeState';
import { unlockLog, type StoryLine, type StoryLog } from './story';

function award(s: GameState, finding: Finding): Partial<GameState> {
  const same = (f: Finding) => f.id === finding.id && f.chapter === finding.chapter;
  const old = s.narrative.findings.find(same);
  if (old && old.observation === finding.observation && old.inference === finding.inference && old.question === finding.question) return {};
  const archive = s.narrativeArchive ?? { findings: [], read: [] };
  const previous = old ?? archive.findings.find(same);
  const updated = previous ? { ...finding, previous: [...previous.previous ?? [], { observation:previous.observation, inference:previous.inference, question:previous.question, at:previous.at }].slice(-12) } : finding;
  return { narrative: { ...s.narrative, findings: [...s.narrative.findings.filter(f=>!same(f)), updated] },
    narrativeArchive: { ...archive, findings: [...archive.findings.filter(f=>!same(f)), updated] } };
}
export function recordFinding(finding: Omit<Finding, 'chapter' | 'at'>) {
  const s = useGame.getState();
  if (s.tutorial.active || s.settings.freeRoam) return;
  const patch = award(s, { ...finding, chapter: s.chapter, at: clock.t });
  if (patch.narrative) useGame.setState(patch);
  unlockLog(`mira-correction-${s.chapter}`, false);
}
function wake(id: CrewId, log: string) {
  const s = useGame.getState(), n = s.narrative;
  if (n.awakened.includes(id)) return;
  useGame.setState({ narrative: { ...n, awakened: [...n.awakened, id] } });
  unlockLog(log);
}
/** Event reconciliation has no timers or invented callbacks. Everything here has a saved cause. */
export function syncNarrative() {
  let s = useGame.getState();
  if (!['play','results'].includes(s.phase) || s.tutorial.active || s.settings.freeRoam || s.schoolSession) return;
  if (!s.narrative) useGame.setState({ narrative: freshNarrative(s.chapter) });
  s = useGame.getState();
  const e = s.surface.economy;
  if (s.readings.length) wake('ada', 'wake-ada');
  if (s.readings.length >= 2 || s.relayTag || (e?.processed ?? 0) > 0 || s.probesLaunched > 0) wake('tomas', 'wake-tomas');
  if (s.readings.some(r => r.key === 'R1') || Object.keys(s.surface.surveyed ?? {}).length || s.surface.collected.length) wake('june', 'wake-june');
  if (s.actsSeen.includes(3) || s.chapter > 1) wake('vale', `vale${s.chapter}`);
  s = useGame.getState();
  if (s.actsSeen.includes(3)) unlockLog(`vale${s.chapter}`);
  if (s.surface.collected.includes('halcyon-survey-cache')) {
    unlockLog('field-recorder', false);
    recordFinding({ id:'field-recorder', observer:'june', observation:'A shielded recorder recovered from the far Halcyon debris field preserves an outgoing handshake and its reference frame.', inference:'The frame can be compared with the Kestrel’s damaged incoming strip.', question:'Are the two frames compatible with an independently measured origin?' });
  }
  if (e?.ridgeCache) {
    unlockLog('ridge-record', false);
    recordFinding({ id:'ridge-record', observer:'june', observation:'The Blue Dusk service cache contains sealed water, parts and a repair slip matching the recorder’s casing.', inference:'The cache was prepared and maintained for another crew.', question:'Who made the stitched bird on the packing slip?' });
  }
  if (s.relayTag?.mark === 'HALCYON') recordFinding({ id:'relay', observer:'tomas', observation:`The narrow-field capture at expedition day ${(s.relayTag.at / DAY + 1).toFixed(2)} reads HALCYON. Multiple sightings show motion.`, inference:'A Halcyon object passed through the observed field.', question:'The short arc does not uniquely determine range, period or age. A later pass could discriminate orbital models.' });
  if (s.chapter === 8 && s.navFix) recordFinding({ id:'origin', observer:'echo', observation:`Three stellar distance constraints support the independently confirmed location ${s.navFix}.`, inference:'The recovered frame can be registered against the Navigator’s origin. The stale automatic reply explains the first misfire.', question:'The crew must verify isolation of automatic frame adoption before the next jump.' });
  // Physical presence follows work, not a relationship score.
  s = useGame.getState();
  const objects = new Set(s.narrative.objects);
  if (s.narrative.awakened.includes('ada')) objects.add('pod-board');
  if (s.narrative.awakened.includes('june') && Object.keys(s.surface.surveyed ?? {}).length) objects.add('sample-tray');
  if (s.narrative.awakened.includes('tomas')) objects.add('coil-bench');
  if (s.chapter >= 8 || s.chapter === 7 && s.phase === 'results' && s.outcome?.result.outcome === 'success') objects.add('coil-restored');
  if (s.chapter >= 2 || s.logs.includes('cache1') && s.phase === 'results') objects.add('return-manifest');
  if (objects.size !== s.narrative.objects.length) useGame.setState({ narrative: { ...s.narrative, objects: [...objects] } });
}
export function chooseStory(key: string, value: string) {
  const s = useGame.getState();
  if (s.narrative.choices[key]) return;
  useGame.setState({ narrative: { ...s.narrative, choices: { ...s.narrative.choices, [key]: value } } });
}
export function assignDuty(duty: Duty, person: CrewId | null): string | null {
  const s = useGame.getState();
  if (s.phase !== 'play' || s.surface.task) return 'Finish the current trip before changing the watch roster.';
  const qualified = duty === 'geology' ? 'june' : 'tomas';
  if (person && (person !== qualified || !crewAwake(s, person))) return 'This specialist is not on an available watch.';
  if (person && duty === 'plant' && !(s.surface.economy?.processed ?? 0)) return 'Operate the plant once before handing over repeat batches.';
  if (person && duty === 'geology' && !Object.keys(s.surface.surveyed ?? {}).length) return 'Take a core first so June can follow your field procedure.';
  if (person && duty === 'tow' && !(s.surface.tows ?? 0)) return 'Complete a tow first so Tomas can use your established procedure.';
  const duties = { ...s.narrative.duties };
  if (person) duties[duty] = person; else delete duties[duty];
  useGame.setState({ narrative: { ...s.narrative, duties } });
  return null;
}
/** One finite repair. No new health countdown and no free oxygen or delta-v. */
export function repairPod(kind: 'sealed' | 'braced', alignment: number): string | null {
  const s = useGame.getState();
  if (s.phase !== 'play' || s.screen !== 'crew' || s.chapter < 4 || s.surface.task || !crewAwake(s,'ada')) return 'Ada can supervise this repair at camp from The Long Ellipse onward.';
  if (s.narrative.pod !== 'monitored') return 'This repair is already complete.';
  if (!Number.isFinite(alignment) || Math.abs(alignment - .68) > .035) return 'Seat the thermal coupling within the marked band first.';
  const cost = kind === 'sealed' ? 2 : 1;
  if (s.survival.parts < cost) return `This repair needs ${cost} spare ${cost === 1 ? 'part' : 'parts'}. Ada can maintain the monitoring watch while you recover them.`;
  useGame.setState({ survival: { ...s.survival, parts: s.survival.parts - cost }, narrative: { ...s.narrative, pod: kind,
    choices: { ...s.narrative.choices, pod: kind }, objects: [...s.narrative.objects, kind === 'sealed' ? 'quiet-lamp' : 'pod-brace'] } });
  unlockLog(kind === 'sealed' ? 'pod-sealed' : 'pod-braced', false);
  return null;
}
export function finishScene(id: string) {
  const s = useGame.getState(), n = s.narrative;
  const archive = s.narrativeArchive ?? { findings: [], read: [] };
  useGame.setState({ storyQueue: s.storyQueue.filter(k => k !== id), narrative: { ...n, active:null,
    played: [...new Set([...n.played,id])], cursor: { ...n.cursor, [id]: 0 } },
    narrativeArchive: { ...archive, read: [...new Set([...archive.read,id])] } });
}
export function rememberScene(id: string, log: StoryLog) {
  const s = useGame.getState(), n = s.narrative;
  if (n.active === id && n.snapshots[id]) return;
  useGame.setState({ narrative: { ...n, active:id, snapshots: { ...n.snapshots, [id]: log.lines } } });
}
export function setSceneCursor(id: string, at: number) {
  const s = useGame.getState();
  useGame.setState({ narrative: { ...s.narrative, cursor: { ...s.narrative.cursor,[id]:at } } });
}
export function echoMemory(s: GameState): string[] {
  const lines: string[] = [];
  const before = s.readings.filter(r => !r.kept).length;
  if (before) lines.push(`You set aside ${before} reading${before === 1 ? '' : 's'}. Their original records remain in the instrument log.`);
  const reviews = s.verificationHistory.filter(r => r.kind === 'evidence');
  if (reviews.length) lines.push(`We have ${reviews.length} saved evidence review${reviews.length === 1 ? '' : 's'}. They describe the observations that existed when you requested them.`);
  if (s.rewindsUsed) lines.push(`The archive retains ${s.rewindsUsed} earlier flight attempt${s.rewindsUsed === 1 ? '' : 's'}. The current crew and repair state belong to this checkpoint.`);
  if (s.narrative.choices.report === 'quiet') lines.push('You sat quietly with Vale and left the written report within reach. I kept the report too.');
  if (s.narrative.findings.length) lines.push(`${s.narrative.findings.length} findings have observations and limits attached. I have kept the open questions.`);
  if (!lines.length) lines.push('I can keep your observations, decisions and corrections. I will not invent a memory to fill a gap.');
  return lines;
}
export function failureLines(s: GameState, kind: string): StoryLine[] {
  if (kind === 'expired') return [{ who:'ada',text:'We have reached the supply limit recorded by the ship. I’m moving the crew into deep cryo with the remaining power.' },{ who:'echo',text:'The beacon carries our position, our observations and the names aboard. Rescue is uncertain. We are making ourselves findable.' }];
  if (kind === 'no-escape') return [{ who:'tomas',text:'The departure could not meet the required escape energy. The flight record preserves the limiting burn. We can review it before another attempt.' },{ who:'vale',text:'Bring the crew back to the checklist. An aborted departure is still a decision we can learn from.' }];
  if (kind === 'flyby') return [{ who:'note',text:'The bright limb recedes across the window. There was a moment when the clouds had texture.' },{ who:'vale',text:'We reached it. We could not stop there. Keep those as separate facts when we look at the plan.' }];
  return [{ who:'tomas',text:'The remaining correction reserve cannot reach the planned encounter. I have preserved the flight record.' },{ who: s.logs.includes('mira2') ? 'mira' : 'vale',text: s.logs.includes('mira2') ? 'It’s honest, though. Honest is the only thing out here that doesn’t run out.' : 'Keep the observations. We have not made this journey for nothing.' }];
}
export function archiveFailure(s: GameState, kind: string) {
  if (kind === 'success' || s.tutorial.active || s.settings.freeRoam) return;
  const id = `failure-${s.runId}-${s.rewindsUsed}`;
  if (s.narrativeArchive.findings.some(f => f.id === id)) return;
  useGame.setState(award(s, { id, chapter:s.chapter, at:clock.t, observer:'vale', observation:failureLines(s,kind).map(l => l.text).join(' '),
    inference:'The attempt is retained. A rewind restores the earlier crew and resource state.', question:'Review the actual flight record before changing the plan.' }));
}
export const crewGoal = (s: GameState) => s.chapter === 9 ? 'Finish Mira’s transfer table with your measurements. Bring five people and her journal home.' : s.chapter === 8 ? 'Find an independent stellar origin. Verify the frame. Aim for the sky that leads home.' : 'Reach the next Halcyon cache. Restore the route and bring everyone home together.';
export const objectLabel: Record<string,string> = { 'pod-board':'Ada’s pod telemetry', 'sample-tray':'June’s labelled core tray', 'coil-bench':'Tomas’s open coil housing', 'return-manifest':'Five names · return together', 'quiet-lamp':'Vale’s steady pod lamp', 'pod-brace':'The brace with Ada’s watch label', 'coil-restored':'Power coil restored' };
export function dutyNote(s: GameState, duty: Duty) {
  const person = s.narrative?.duties[duty];
  return person && crewAwake(s,person) ? `${CREW[person].name} supervises this repeat procedure. The same route, resource limits and stopping conditions apply.` : 'Automatic controller available. A crew watch can supervise repeats after your first field procedure.';
}
// Keep this module's only side effects explicit. Reconciliation is hosted at safe app boundaries.
