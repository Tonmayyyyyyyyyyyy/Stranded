// Manual checkpoints and the automatic pre-launch save behind "rewind".
// Saved separately from the main save so they survive autosaves. Per-run
// counters and earned investigation credit, and progress that
// belongs to the player rather than the run (codex, achievements, lessons) are
// never rolled back.

import { freshNarrative } from './narrativeState';
import { clock } from './clock';
import { useGame, type GameState } from './store';
import { VERIFICATION_COST } from './verification';
import { modeOf } from './modes';
import { canWriteSave } from './saveStorage';

const KEY = 'stranded-checkpoints-v1';
export const SLOTS = 3;

interface Snapshot {
  t: number;
  savedAt: number;
  state: Partial<GameState>;
}

interface Store {
  runId: number;
  slots: (Snapshot | null)[];
  prelaunch: Snapshot | null;
  savedUses?: number;
  rewindUses?: number;
  beforeLoad?: Snapshot | null;
}

const KEEP: (keyof GameState)[] = ['crewWelcome', 'accessibility', 'accessUsed', 'appearance', 'adventures', 'narrativeArchive', 'navigatorName', 'storyPreference', 'codex', 'achievements', 'atlas', 'logs', 'campaign', 'tutorial', 'training', 'transitArchive', 'schoolRewards', 'radiusFieldNote', 'radiusDiscoveries', 'checkpointsUsed', 'rewindsUsed', 'debriefSeen', 'pacingRecord', 'relayTag', 'runId', 'cadetHelp', 'piloting', 'pendulumMilestones', 'sharpEyeAwards', 'sharpEyeNotified'];

function read(): Store {
  const runId = useGame.getState().runId;
  try {
    const raw = localStorage.getItem(KEY);
    const st = raw ? (JSON.parse(raw) as Store) : null;
    if (st && (!st.prelaunch || Number.isFinite(st.prelaunch.t) && st.prelaunch.t >= 0 && st.prelaunch.state?.seed === useGame.getState().seed) && [st.savedUses,st.rewindUses].every(count => count === undefined || Number.isSafeInteger(count) && count >= 0) && st.runId === runId && Array.isArray(st.slots) && st.slots.length === SLOTS && st.slots.every(slot => !slot || Number.isFinite(slot.t) && slot.t >= 0 && slot.state && slot.state.seed === useGame.getState().seed)) return st;
  } catch {
    /* storage blocked or corrupt: start empty */
  }
  return { runId, slots: Array(SLOTS).fill(null), prelaunch: null };
}

function write(st: Store) {
  if (!canWriteSave()) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(st));
    return true;
  } catch {
    return false;
  }
}

function snapshot(): Snapshot {
  const s = useGame.getState();
  const state: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) if (typeof v !== 'function' && !KEEP.includes(k as keyof GameState)) state[k] = v;
  return { t: clock.t, savedAt: Date.now(), state: JSON.parse(JSON.stringify(state)) };
}

function restore(snap: Snapshot) {
  const current = useGame.getState();
  const savedChecks = snap.state.checksUsed ?? 0;
  const checksUsed = Math.max(current.checksUsed, savedChecks);
  const spentSinceSave = Math.max(0, checksUsed - savedChecks) * VERIFICATION_COST;
  const hintsSeen = { ...snap.state.hintsSeen, ...current.hintsSeen };
  for (const key of Object.keys(hintsSeen)) hintsSeen[key] = Math.max(current.hintsSeen?.[key] ?? 0, snap.state.hintsSeen?.[key] ?? 0);
  const paid = modeOf((snap.state.settings ?? current.settings).difficulty).hintsCost;
  // Legacy slots can contain different branches of unlocked hints. Preserve
  // their union and at least one paid use per unlocked level, without refunds.
  const paidLevels = paid ? Object.values(hintsSeen).reduce<number>((total, level) => total + (level ?? 0), 0) : 0;
  const hintsUsed = Math.max(current.hintsUsed, snap.state.hintsUsed ?? 0, paidLevels);
  clock.t = snap.t;
  clock.stopAt = Infinity;
  clock.paused = true;
  useGame.setState({ ...snap.state, settings: { ...(snap.state.settings ?? current.settings), sound: current.settings.sound, musicVolume: current.settings.musicVolume, effectsVolume: current.settings.effectsVolume }, narrative: snap.state.narrative ?? freshNarrative(snap.state.chapter ?? current.chapter), foldJump: null, sharpEyeAwards: current.sharpEyeAwards ?? {}, sharpEyeNotified: current.sharpEyeNotified ?? [], moonStudies: snap.state.moonStudies ?? [], occultations: snap.state.occultations ?? [], eclipseSightings: snap.state.eclipseSightings ?? [], phaseSightings: snap.state.phaseSightings ?? [], flareSessions: snap.state.flareSessions ?? [], parallaxPair: snap.state.parallaxPair ?? null, roverOuting: snap.state.roverOuting ?? null, constellationSketches: snap.state.constellationSketches ?? [], meteorPhotos: snap.state.meteorPhotos ?? [], auroraPhotos: snap.state.auroraPhotos ?? [], parallaxInvestigations: snap.state.parallaxInvestigations ?? [], hintsSeen, hintsUsed, checksUsed, verificationHistory: current.verificationHistory ?? [], penaltyDv: (snap.state.penaltyDv ?? 0) + spentSinceSave, phase: 'play', outcome: null, savedT: snap.t });
}

export const listSlots = () => read().slots;

export function saveSlot(i: number) {
  if (!canWriteSave()) return false;
  const current = useGame.getState();
  if (!Number.isInteger(i) || i < 0 || i >= SLOTS || current.phase !== 'play' || current.debriefSeen || current.checkpointsUsed >= modeOf(current.settings.difficulty).checkpoints) return false;
  const st = read();
  const used = Math.max(current.checkpointsUsed, st.savedUses ?? 0);
  if (used >= modeOf(current.settings.difficulty).checkpoints) return false;
  st.slots[i] = snapshot();
  st.savedUses = used + 1;
  if (!write(st)) return false;
  useGame.setState({ checkpointsUsed: st.savedUses! });
  return true;
}

export function loadSlot(i: number) {
  if (!canWriteSave()) return false;
  const current = useGame.getState();
  if (!Number.isInteger(i) || i < 0 || i >= SLOTS || current.debriefSeen || !modeOf(current.settings.difficulty).checkpoints) return false;
  const st = read(), snap = st.slots[i];
  if (snap) {
    st.beforeLoad=snapshot();
    if(!write(st)) return false;
    restore(snap); useGame.setState({ checkpointsUsed: Math.max(current.checkpointsUsed, st.savedUses ?? 0), rewindsUsed: Math.max(current.rewindsUsed, st.rewindUses ?? 0) });
  }
  return !!snap;
}
export const hasCheckpointUndo = () => {
  const snap=read().beforeLoad;
  return !!snap && snap.state?.seed===useGame.getState().seed && Number.isFinite(snap.t) && snap.t>=0;
};
export function undoCheckpointLoad() {
  if(!canWriteSave()||!hasCheckpointUndo()) return false;
  const st=read(),snap=st.beforeLoad!;st.beforeLoad=null;
  if(!write(st))return false;
  restore(snap);return true;
}

/** Called right before a launch; the snapshot sits at the launch planner. */
export function savePrelaunch() {
  if (!canWriteSave()) return;
  const st = read();
  st.prelaunch = snapshot();
  write(st);
}

export const hasPrelaunch = () => !!read().prelaunch;

export function canRewindToLaunch() {
  const s = useGame.getState();
  const kind = s.foldJump ? 'success' : s.outcome?.result.outcome ?? 'expired';
  return s.phase === 'results' && !s.settings.freeRoam && !s.tutorial.active && kind !== 'success' && (kind !== 'expired' || !!s.outcome?.cruise) && !s.debriefSeen && Math.max(s.rewindsUsed, read().rewindUses ?? 0) < modeOf(s.settings.difficulty).rewinds && hasPrelaunch();
}

export function rewindToLaunch() {
  if (!canWriteSave()) return false;
  if (!canRewindToLaunch()) return false;
  const st = read(), snap = st.prelaunch;
  if (!snap) return false;
  const s = useGame.getState();
  if (s.debriefSeen || s.rewindsUsed >= modeOf(s.settings.difficulty).rewinds) return false;
  const used = Math.max(s.rewindsUsed, st.rewindUses ?? 0);
  if (used >= modeOf(s.settings.difficulty).rewinds) return false;
  st.rewindUses = used + 1;
  if (!write(st)) return false;
  useGame.setState({ rewindsUsed: st.rewindUses });
  restore(snap);
  useGame.setState({ screen: 'launch' });
  return true;
}

export function clearCheckpoints() {
  if (!canWriteSave()) return;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
