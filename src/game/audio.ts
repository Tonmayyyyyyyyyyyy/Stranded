import { storySafe } from './narrativeState';
import { clock } from './clock';
import { cueFeedback, feedback } from './feedback';
import { speechActive } from './speech';
import { isPresentationPaused } from './presentationPause';
import { useGame, type Settings } from './store';
import { sceneFor, scoreStep, STEP_SECONDS } from './score';
import { Synth, type Cue, type Texture } from './synth';
import { PrologueScore, type ScoreCue } from './prologueScore';

export type Sfx = Cue;
export const AUDIO_DEFAULTS = { musicVolume: 0.65, effectsVolume: 0.8 };
const volume = (value: number | undefined, fallback: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value!)) : fallback);

let ctx: AudioContext | null = null;
let master: GainNode;
let musicGain: GainNode;
let effectsGain: GainNode;
let music: Synth;
let effects: Synth;
let timer: ReturnType<typeof setInterval> | null = null;
let next = 0;
let step = 0;
let wanted = false;
let unlocked = false;
let engineCaption = false;
let engine: ReturnType<Synth['engine']> | null = null;
let unsubscribe: (() => void) | null = null;
let score: PrologueScore | null = null;
const lastCue = new Map<Cue, number>();
let instrument: { kind: Texture; voice: ReturnType<Synth['texture']>; touched: number } | null = null;
let instrumentTimer: ReturnType<typeof setInterval> | null = null;
const audibleStory = () => { const s = useGame.getState(); return storySafe(s, clock.realtime) && !!(s.narrative.active || s.storyQueue.length); };

export function stopInstrument() {
  instrument?.voice.stop();
  instrument = null;
  if (instrumentTimer) clearInterval(instrumentTimer);
  instrumentTimer = null;
}

/** Called from visible tool motion, never advances physics or counts swings. */
export function setInstrument(kind: Texture, level: number, detail = 0.5) {
  // Frame callbacks must not create/resume an AudioContext before a gesture.
  if (!ctx || !useGame.getState().settings.sound || document.hidden || isPresentationPaused() || audibleStory() || !(level > 0.01)) {
    stopInstrument();
    return;
  }
  if (instrument?.kind !== kind) {
    stopInstrument();
    instrument = { kind, voice: effects.texture(kind), touched: performance.now() };
    instrumentTimer = setInterval(() => {
      if (instrument && performance.now() - instrument.touched > 250) stopInstrument();
    }, 100);
  }
  instrument!.touched = performance.now();
  instrument!.voice.set(level, detail);
}

function sync(settings: Settings) {
  if (!ctx) return;
  const audible = settings.sound && !document.hidden;
  if (!audible) {
    stopRumble();
    stopInstrument();
  }
  // Mute the shared bus, including already scheduled notes and engine tails.
  master.gain.setTargetAtTime(audible ? 0.8 : 0, ctx.currentTime, 0.015);
  musicGain.gain.setTargetAtTime(volume(settings.musicVolume, AUDIO_DEFAULTS.musicVolume), ctx.currentTime, 0.1);
  effectsGain.gain.setTargetAtTime(volume(settings.effectsVolume, AUDIO_DEFAULTS.effectsVolume), ctx.currentTime, 0.03);
  if (audible && wanted) schedule();
  else if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function ac() {
  if (!unlocked || !useGame.getState().settings.sound || document.hidden) return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 12;
    limiter.ratio.value = 5;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 28;
    master.connect(highpass).connect(limiter).connect(ctx.destination);
    musicGain = ctx.createGain();
    effectsGain = ctx.createGain();
    musicGain.connect(master);
    effectsGain.connect(master);
    music = new Synth(ctx, musicGain, true);
    effects = new Synth(ctx, effectsGain);
    next = ctx.currentTime + 0.04;
    unsubscribe = useGame.subscribe((s, prev) => {
      if (s.settings !== prev.settings) sync(s.settings);
    });
    document.addEventListener('visibilitychange', onVisibility);
    sync(useGame.getState().settings);
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

/** The game tells the music whether it is night and how full the Sheet is. */
let musicContext: () => { night: boolean; intensity: number } = () => ({ night: false, intensity: 0 });
export function setMusicContext(probe: typeof musicContext) { musicContext = probe; }
/** An instrument can ask for near-silence while a timing is running. */
let hushProbe: (() => boolean) | null = null;
export function setMusicHush(probe: (() => boolean) | null) { hushProbe = probe; }
let lastScene = '';
/** Evens out loudness between arrangements (the quieter moods have fewer voices). */
const SCENE_LEVEL: Partial<Record<string, number>> = { field: 1.7, stargaze: 1.8, calm: 1.8, sheet: 1.7, focus: 2.0, planning: 1.35, camp: 1.4 };
let fadeFrom = -Infinity;

function schedule() {
  if (timer || !ctx) return;
  next = Math.max(next, ctx.currentTime + 0.03);
  const pump = () => {
    if (!ctx || ctx.state !== 'running') return;
    // A throttled tab must not replay a backlog of notes when it returns.
    if (next < ctx.currentTime) next = ctx.currentTime + 0.02;
    const s = useGame.getState();
    const story = audibleStory();
    let context = { night: false, intensity: 0 };
    try { context = musicContext(); } catch { /* keep the day arrangement */ }
    const scene = sceneFor({ ...(story ? s : { ...s, storyQueue: [] }), night: context.night });
    // Changing place: dip and rise over about two seconds instead of a hard cut.
    if (scene !== lastScene) { if (lastScene) fadeFrom = ctx.currentTime; lastScene = scene; }
    const fade = Math.min(1, Math.max(0.15, (ctx.currentTime - fadeFrom) / 2));
    const hushed = !!hushProbe?.();
    const base = speechActive() ? 0.22 : story ? 0.38 : hushed ? 0.06 : SCENE_LEVEL[scene] ?? 1;
    const under = ctx.currentTime < duckUntil ? 0.3 : 1;
    music.out.gain.setTargetAtTime(score ? 0 : 1.8 * base * fade * under, ctx.currentTime, score ? 0.4 : hushed ? 0.5 : 0.25);
    while (next < ctx.currentTime + 0.15) {
      // The home screen has a recording of its own (see musicLoop).
      if (scene !== 'title') scoreStep(scene, step, context.intensity).forEach((n) => music.note(n, next));
      step++;
      next += STEP_SECONDS;
    }
  };
  pump();
  timer = setInterval(pump, 35);
}

function onVisibility() {
  if (!ctx) return;
  sync(useGame.getState().settings);
  if (document.hidden) {
    stopRumble();
    void ctx.suspend().catch(() => {});
  } else if (useGame.getState().settings.sound) {
    next = ctx.currentTime + 0.04;
    void ctx.resume().catch(() => {});
  }
}

export function sfx(kind: Sfx) {
  cueFeedback(kind);
  const a = ac();
  if (!a) return;
  // Mission batches may award several unlocks together. Keep the reward clear.
  if (a.currentTime - (lastCue.get(kind) ?? -Infinity) < (kind === 'unlock' ? 0.45 : kind === 'detent' ? 0.09 : 0.035)) return;
  lastCue.set(kind, a.currentTime);
  effects.cue(kind, a.currentTime + 0.002);
}

let lastAccent = -Infinity;
/** Quiet, rare variations of the existing E-minor score; only for acquired events. */
export function musicAccent(event: 'discovery' | 'return' | 'crew', voice = 'echo') {
  if (!ctx || !useGame.getState().settings.sound || document.hidden || ctx.currentTime - lastAccent < 20) return;
  const s = useGame.getState();
  if (s.screen === 'pendulum' || speechActive()) return;
  lastAccent = ctx.currentTime;
  const notes = event === 'return' ? [71, 67, 64] : event === 'discovery' ? [64, 71, 78] :
    ({ vale: [71, 74, 78], ada: [67, 71, 64], tomas: [64, 67, 71], june: [67, 74, 71], echo: [64, 71, 76], mira: [71, 67, 66] } as Record<string, number[]>)[voice] ?? [64, 71];
  notes.forEach((midi, i) => music.note({ instrument: 'arp', midi, duration: .45, velocity: .16, pan: 0 }, ctx!.currentTime + i * .22));
}

/** A short rising swell for a discovery moment. Plays even at an instrument,
 * because it only follows a finished measurement, never a running one. */
export function discoverySwell() {
  if (!ctx || !useGame.getState().settings.sound || document.hidden || hushProbe?.()) return;
  const t = ctx.currentTime + 0.05;
  [52, 59, 64, 71].forEach((midi, i) => music.note({ instrument: 'pad', midi, duration: 3.2, velocity: 0.3, pan: (i - 1.5) * 0.4 }, t));
  [64, 71, 76, 83].forEach((midi, i) => music.note({ instrument: 'arp', midi, duration: 0.9, velocity: 0.22, pan: (i % 2 ? 0.4 : -0.4) }, t + 0.15 + i * 0.18));
  fadeFrom = ctx.currentTime + 1.2;
}

/** Gesture-unlocked original music, arranged live for the current game scene. */
export function startAmbient() {
  unlocked = true;
  wanted = true;
  if (ac()) schedule();
}
export function stopAmbient() {
  wanted = false;
  if (timer) clearInterval(timer);
  timer = null;
  if (ctx) musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
}
export function setRumble(level: number, tone = 0.3, caption = true) {
  const l = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  const t = Number.isFinite(tone) ? Math.max(0, Math.min(1, tone)) : 0.3;
  if (caption && l > .01 && !engineCaption) feedback('Engine firing · vibration through the hull');
  engineCaption = caption && l > .01;
  if (!ac()) return;
  if (!engine && l > 0.001) engine = effects.engine(effectsGain);
  engine?.set(l, t);
}
let thrusterVoice: ReturnType<Synth['thruster']> | null = null;
/** Thruster hiss for the deorbit burn and attitude jets; 0 silences it. */
export function setThrusters(level: number) {
  const l = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  if (!ac()) return;
  if (!thrusterVoice && l > 0.001) thrusterVoice = effects.thruster(effectsGain);
  thrusterVoice?.set(l);
}
export function stopThrusters() {
  thrusterVoice?.stop();
  thrusterVoice = null;
}
export function stopRumble() {
  stopThrusters();
  engineCaption = false;
  engine?.stop();
  engine = null;
}

// Short recordings, for sounds the synth can't make. Loaded once sound is on.
const takes = new Map<string, AudioBuffer | 'loading' | 'failed'>();
const playing = new Set<{ source: AudioBufferSourceNode; gain: GainNode }>();
let duckUntil = -Infinity;
/** Nothing at camp should speak over a story line, a timing, a pause or the opening. */
export const campQuiet = () => !document.hidden && !isPresentationPaused() && !audibleStory() && !speechActive() && !hushProbe?.() && !score;
export function loadTakes(urls: string[]) {
  if (!ctx || !useGame.getState().settings.sound) return;
  for (const url of urls) {
    if (takes.has(url)) continue;
    takes.set(url, 'loading'); const c = ctx;
    // Older Safari only has the callback form of decodeAudioData.
    void fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((data) => new Promise<AudioBuffer>((ok, no) => { void c.decodeAudioData(data, ok, no)?.catch?.(no); })).then((b) => { takes.set(url, b); }, () => { takes.set(url, 'failed'); });
  }
}
/** `mirror` swaps left and right; `duck` lowers the music for that many seconds. */
export function playTake(url: string, o: { level: number; pitch?: number; mirror?: boolean; duck?: number }) {
  const a = ac(), buffer = takes.get(url);
  if (!a || !buffer || typeof buffer === 'string') return false;
  const source = a.createBufferSource(), gain = a.createGain(), nodes: AudioNode[] = [source, gain], voice = { source, gain };
  source.buffer = buffer; source.playbackRate.value = o.pitch ?? 1; gain.gain.value = o.level;
  if (o.mirror && buffer.numberOfChannels === 2) { const split = a.createChannelSplitter(2), merge = a.createChannelMerger(2); source.connect(split); split.connect(merge, 0, 1); split.connect(merge, 1, 0); merge.connect(gain); nodes.push(split, merge); } else source.connect(gain);
  gain.connect(effectsGain); playing.add(voice); source.onended = () => { playing.delete(voice); nodes.forEach((n) => n.disconnect()); }; source.start();
  if (o.duck) duckUntil = a.currentTime + o.duck;
  return true;
}
/** Walking away from camp: let whatever is sounding fade out. */
export function stopTakes() {
  duckUntil = -Infinity; if (!ctx) return;
  for (const { source, gain } of playing) { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.35); source.stop(ctx.currentTime + 1.8); }
}

// A recorded piece on the music bus. The file runs a few seconds past its loop point, so the
// jump can land inside it and the encoder's silence at either end is never heard.
const LOOP_FROM = 2;
let loop: { url: string; source: AudioBufferSourceNode; tone: BiquadFilterNode; gain: GainNode } | null = null;
/** True until the browser's first tap or key press: no page may make a sound before that. */
export const soundWaiting = () => !unlocked;
/** Call every frame while the piece should play. `open`: 0 is faint and muffled, 1 is the full sound. */
export function musicLoop(url: string, seconds: number, open: number) {
  if (!ctx || !useGame.getState().settings.sound) return;
  loadTakes([url]);
  const buffer = takes.get(url), o = Math.max(0, Math.min(1, open)), level = 0.16 + 0.36 * o, cutoff = 420 * 24 ** o;
  if (!buffer || typeof buffer === 'string') return;
  if (loop && loop.url !== url) stopMusicLoop();
  if (!loop) {
    const source = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = buffer; source.loop = true; source.loopStart = LOOP_FROM; source.loopEnd = LOOP_FROM + seconds;
    tone.type = 'lowpass'; tone.frequency.value = cutoff; tone.Q.value = 0.4; gain.gain.value = 0;
    source.connect(tone).connect(gain).connect(musicGain); source.onended = () => { source.disconnect(); tone.disconnect(); gain.disconnect(); };
    source.start(); loop = { url, source, tone, gain };
  }
  loop.gain.gain.setTargetAtTime(level, ctx.currentTime, 1.6); loop.tone.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.8);
}
/** Fades the piece out and lets go of it: decoded, it is some 30 MB. */
export function stopMusicLoop() {
  if (!loop || !ctx) return;
  const { url, source, gain } = loop; loop = null; takes.delete(url);
  gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(0, ctx.currentTime, 0.7); source.stop(ctx.currentTime + 4);
}

/** Release timers, subscriptions and voices on app teardown / hot replacement. */
export function disposeAudio() {
  stopAmbient();
  stopRumble();
  stopInstrument();
  stopTakes();
  stopMusicLoop();
  takes.clear();
  unsubscribe?.();
  unsubscribe = null;
  document.removeEventListener('visibilitychange', onVisibility);
  if (ctx) {
    music.stop();
    effects.stop();
    void ctx.close().catch(() => {});
  }
  ctx = null;
  unlocked = false;
  lastAccent = -Infinity;
  step = 0;
  next = 0;
  lastCue.clear();
}
if (import.meta.hot) import.meta.hot.dispose(disposeAudio);

/** The opening's dramatic score. It takes over the music bus until stopped. */
export function startPrologueScore() {
  const a = ac();
  if (!a || score) return;
  score = new PrologueScore(a, musicGain);
  score.start();
}
export function prologueCue(cue: ScoreCue, level?: number) {
  if (!score && cue !== 'off') startPrologueScore();
  if (!score) return;
  if (level !== undefined) score.level = level;
  score.set(cue);
}
/** Pause holds the score where it is; resume carries on with the same cue. */
export function pausePrologueScore(paused: boolean) { score?.pause(paused); }
export function stopPrologueScore() {
  if (!score) return;
  const s = score;
  score = null;
  s.stop();
  setTimeout(() => s.out.disconnect(), 1500);
}
