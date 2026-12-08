// Original score “Error Bars”: 112 BPM, E minor. No third-party recordings.
// The same motif changes arrangement with the task. Pure composition permits
// rendering the actual score with OfflineAudioContext as well as live playback.
export type AudioScene = 'title' | 'explore' | 'focus' | 'planning' | 'flight' | 'story' | 'success' | 'failure'
  | 'field' | 'stargaze' | 'calm' | 'sheet' | 'camp';
export type Instrument = 'pad' | 'bass' | 'arp' | 'lead' | 'kick' | 'snare' | 'hat';
export interface Note {
  instrument: Instrument;
  midi: number;
  duration: number;
  velocity: number;
  pan?: number;
}
export const STEP_SECONDS = 60 / 112 / 4;
// Em9 → Cmaj9 → Gmaj9 → D6. Two bars per harmony.
const CHORDS = [
  [52, 55, 59, 62, 66],
  [48, 52, 55, 59, 62],
  [43, 47, 50, 54, 57],
  [50, 54, 57, 59, 64],
];
// Tense colour for outdoor and daytime work: Em9 → Cmaj7♯11 → Am9 → Bsus4♭9.
const TENSE = [
  [40, 52, 55, 59, 66],
  [36, 52, 55, 59, 66],
  [33, 52, 55, 59, 60],
  [35, 52, 54, 57, 60],
];
// Night sky: the same key, opened out. Cmaj9 → G/B → Em9 → Dsus2.
const NIGHT = [
  [48, 55, 59, 62, 64],
  [47, 55, 59, 62, 67],
  [40, 55, 59, 62, 66],
  [38, 57, 62, 64, 69],
];
const NIGHT_LINE = [79, 0, 0, 76, 0, 0, 74, 0, 71, 0, 0, 0, 74, 0, 76, 0];
const TENSE_LINE = [71, 0, 70, 0, 67, 0, 0, 0, 66, 0, 67, 0, 64, 0, 0, 0];
const MOTIF = [76, 0, 79, 0, 83, 81, 79, 0, 78, 0, 74, 0, 71, 74, 78, 0];
const ANSWER = [79, 0, 83, 0, 86, 83, 81, 0, 78, 0, 81, 0, 78, 74, 71, 0];

/** intensity (0–1) lets a scene grow, e.g. the Sheet as more stars light up. */
export function scoreStep(scene: AudioScene, step: number, intensity = 0): Note[] {
  const notes: Note[] = [];
  const beat = step % 16;
  const bar2 = Math.floor(step / 32);
  const chord = CHORDS[bar2 % CHORDS.length];
  const add = (instrument: Instrument, midi: number, duration: number, velocity: number, pan = 0) =>
    notes.push({ instrument, midi, duration, velocity, pan });
  const level = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0));
  // Outdoor and daytime jobs: tense, pulsing, but no drum kit near an instrument.
  if (scene === 'field') {
    const c = TENSE[bar2 % TENSE.length];
    if (step % 32 === 0) c.slice(1).forEach((m, i) => add('pad', m, 32 * STEP_SECONDS, 0.22, (i - 1.5) * 0.45));
    if (step % 2 === 0) add('bass', c[0] + (beat === 6 || beat === 14 ? 7 : 0), 0.16, beat === 0 ? 0.5 : 0.32);
    if (step % 4 === 2) add('arp', c[4] + 12, 0.08, 0.12, beat < 8 ? -0.6 : 0.6);
    if (bar2 % 4 >= 2 && step % 4 === 0) { const m = TENSE_LINE[Math.floor(step / 4) % TENSE_LINE.length]; if (m) add('lead', m - 12, 0.6, 0.26, 0.15); }
    return notes;
  }
  // Pendulum: a held breath. Low and dark, clashing clusters, uneven gaps, nothing bright.
  if (scene === 'focus') {
    const c = TENSE[bar2 % TENSE.length];
    if (step % 32 === 0) {
      add('pad', c[0] + 12, 32 * STEP_SECONDS, 0.26);
      add('pad', c[1] - 12, 32 * STEP_SECONDS, 0.2, -0.4);
      add('pad', c[1] - 11, 32 * STEP_SECONDS, 0.12, 0.4);
    }
    const at = step % 64;
    if (at === 18 || at === 45) add('lead', c[2] - 12 + (at === 45 ? -1 : 0), 2.2, 0.16, at === 18 ? -0.3 : 0.3);
    return notes;
  }
  // Night sky: soothing, open chords and slow scattered notes, no pulse.
  if (scene === 'stargaze') {
    const c = NIGHT[bar2 % NIGHT.length];
    if (step % 32 === 0) { c.slice(1).forEach((m, i) => add('pad', m, 32 * STEP_SECONDS, 0.24, (i - 1.5) * 0.5)); add('bass', c[0], 2.4, 0.22); }
    if (step % 6 === 0) add('arp', c[1 + (Math.floor(step / 6) % 4)] + (step % 12 ? 12 : 24), 1.1, 0.14 + 0.04 * Math.sin(step * 0.3), Math.sin(step * 0.21) * 0.8);
    if (bar2 % 4 === 1 && step % 4 === 0) { const m = NIGHT_LINE[Math.floor(step / 4) % NIGHT_LINE.length]; if (m) add('lead', m, 1.2, 0.2, -0.2); }
    return notes;
  }
  // Camp at night, crew cabin and archive: grounded and steady, like sitting by the ship.
  // Minor, middle register, a gentle repeating figure (the night sky floats free instead).
  if (scene === 'calm') {
    if (step % 32 === 0) chord.slice(0, 3).forEach((m, i) => add('pad', m, 32 * STEP_SECONDS, 0.2, (i - 1) * 0.4));
    if (step % 2 === 0) add('arp', chord[[0, 2, 4, 2, 1, 3, 4, 3][Math.floor(step / 2) % 8]], 0.35, beat % 4 === 0 ? 0.2 : 0.13, beat < 8 ? -0.25 : 0.25);
    if (beat === 0 || beat === 10) add('bass', chord[0] - 12, 0.7, 0.3);
    if (bar2 % 2 === 1 && step % 8 === 0) { const m = MOTIF[Math.floor(step / 8) % MOTIF.length]; if (m) add('lead', m - 12, 0.9, 0.24, -0.1); }
    return notes;
  }
  // Camp by day: tense like the field work, but with the camp melody and an off-beat bass.
  if (scene === 'camp') {
    const c = TENSE[bar2 % TENSE.length];
    if (step % 32 === 0) c.slice(1).forEach((m, i) => add('pad', m, 32 * STEP_SECONDS, 0.22, (i - 1.5) * 0.45));
    if ([0, 3, 6, 10, 11, 14].includes(beat)) add('bass', c[0] + (beat === 11 ? 12 : 0), 0.15, beat === 0 ? 0.55 : 0.36);
    if (beat === 0 || beat === 3) add('kick', 36, 0.2, beat === 0 ? 0.42 : 0.26);
    if (step % 4 === 0) { const m = (bar2 % 2 ? ANSWER : MOTIF)[Math.floor(step / 4) % MOTIF.length]; if (m) add('lead', m - 12, 0.45, 0.3, -0.12); }
    if (step % 8 === 6) add('arp', c[3] + 12, 0.1, 0.12, 0.5);
    return notes;
  }
  // The Sheet: thoughtful, and fuller as more of the model is in place.
  if (scene === 'sheet') {
    if (step % 32 === 0) chord.slice(0, 4).forEach((m, i) => add('pad', m, 32 * STEP_SECONDS, 0.22, (i - 1.5) * 0.4));
    if (step % (level > 0.3 ? 2 : 4) === 0) add('arp', chord[[0, 2, 1, 3, 2, 4, 1, 3][Math.floor(step / 2) % 8]] + 12, 0.3, 0.2 + 0.12 * level, Math.sin(step * 0.5) * 0.6);
    if (beat === 0 || level > 0.5 && beat === 8) add('bass', chord[0] - 12, 0.5, 0.32);
    if (level > 0.6 && step % 4 === 0) { const m = (bar2 % 2 ? ANSWER : MOTIF)[Math.floor(step / 4) % MOTIF.length]; if (m) add('lead', m, 0.4, 0.3, -0.1); }
    return notes;
  }
  // Launch planning: tension that builds toward a departure.
  if (scene === 'planning') {
    const c = TENSE[bar2 % TENSE.length];
    if (step % 32 === 0) c.slice(1).forEach((m, i) => add('pad', m, 32 * STEP_SECONDS, 0.24, (i - 1.5) * 0.45));
    if (step % 2 === 0) add('bass', c[0], 0.14, beat % 4 === 0 ? 0.55 : 0.34);
    if (beat === 0 || beat === 8) add('kick', 36, 0.25, 0.45);
    if (step % 2 === 1) add('hat', 42, 0.04, 0.12, beat < 8 ? -0.3 : 0.3);
    add('arp', c[1 + (step % 4)] + 12 + (bar2 % 2 ? 12 : 0), 0.08, step % 4 === 0 ? 0.2 : 0.1, Math.sin(step) * 0.5);
    return notes;
  }
  const quiet = scene === 'story' || scene === 'failure';
  const flight = scene === 'flight';
  if (step % 32 === 0) chord.slice(0, 4).forEach((m, i) => add('pad', m, 32 * STEP_SECONDS, quiet ? 0.2 : 0.28, (i - 1.5) * 0.4));
  if (scene === 'failure') {
    if (beat === 0) add('lead', [71, 69, 67, 66][Math.floor(step / 16) % 4], 1.5, 0.32);
    return notes;
  }
  if (scene === 'story') {
    if (step % 8 === 0) add('arp', chord[(step / 8) % 5] + 12, 0.5, 0.28, beat < 8 ? -0.5 : 0.5);
    return notes;
  }
  if (step % (quiet ? 8 : 2) === 0) {
    const arp = [0, 2, 1, 3, 2, 4, 1, 3][Math.floor(step / 2) % 8];
    add('arp', chord[arp] + 12, flight ? 0.14 : 0.23, quiet ? 0.3 : 0.5, Math.sin(step * 0.5) * 0.65);
  }
  if (!quiet && (beat === 0 || beat === 6 || beat === 8 || beat === 14 || (flight && beat === 11)))
    add('bass', chord[0] - 12 + (beat === 14 ? 12 : 0), 0.18, 0.7);
  if (quiet && beat === 0) add('bass', chord[0] - 12, 0.6, 0.35);
  if (!quiet) {
    if (beat % 4 === 0 || (flight && beat === 14)) add('kick', 36, 0.25, flight ? 0.85 : 0.65);
    if (beat === 4 || beat === 12) add('snare', 38, 0.16, flight ? 0.65 : 0.4);
    if (beat % (flight ? 1 : 2) === 0)
      add('hat', 42, beat % 4 === 2 ? 0.1 : 0.04, beat % 4 === 2 ? 0.38 : 0.2, beat % 4 < 2 ? -0.25 : 0.25);
  }
  // Focus leaves room for instrument timing; full phrases return at camp.
  if (!quiet && step % 4 === 0) {
    const phrase = Math.floor(step / 64) % 2 ? ANSWER : MOTIF;
    const midi = phrase[Math.floor(step / 4) % phrase.length];
    if (midi)
      add(
        'lead',
        midi + (scene === 'success' ? 12 : 0),
        flight ? 0.28 : 0.42,
        scene === 'title' || scene === 'success' ? 0.65 : 0.4,
        -0.12,
      );
  }
  if (flight && step % 2 === 1) add('arp', chord[step % 5] + 24, 0.09, 0.22, 0.5);
  return notes;
}

export interface AudioState {
  phase: string;
  screen: string;
  storyQueue: unknown[];
  outcome: { result: { outcome: string } } | null;
  /** True when the star is below the horizon at camp. */
  night?: boolean;
}
const FIELD = ['hill', 'rover', 'gnomon', 'probe', 'map', 'drive', 'resources', 'workshop'];
export function sceneFor(s: AudioState): AudioScene {
  if (s.phase === 'title') return 'title';
  if (s.storyQueue.length || s.phase === 'intro') return 'story';
  if (s.phase === 'results') return s.outcome?.result.outcome === 'success' ? 'success' : 'failure';
  if (['prologue', 'ascent', 'flight', 'landing', 'hop'].includes(s.phase)) return 'flight';
  if (s.screen === 'launch') return 'planning';
  if (s.screen === 'pendulum') return 'focus';
  if (s.screen === 'observatory') return s.night ? 'stargaze' : 'field';
  if (FIELD.includes(s.screen)) return 'field';
  if (s.screen === 'sheet') return 'sheet';
  if (s.screen === 'crew' || s.screen === 'codex') return 'calm';
  return s.night ? 'calm' : 'camp';
}
