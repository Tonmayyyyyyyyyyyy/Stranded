// The opening's own score: a dramatic synth score (organ, pads, distorted bass,
// big drums, brass-like hits) that follows the flight. It replaces the calm
// ambient music while the opening plays. Cues come from the Prologue; the
// score never reads or changes flight state.

export type ScoreCue = 'transit' | 'warning' | 'impact' | 'tumble' | 'resolve' | 'burn' | 'entry' | 'blackout' | 'chute' | 'descent' | 'silence' | 'day1' | 'off';

const BPM = 84;
const STEP = 60 / BPM / 4; // sixteenth
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

// D minor. Each bar is one chord (root position triad + the octave).
const D = 50; // D3
const PROG_CALM = [[D, D + 3, D + 7], [D - 4, D, D + 3], [D + 3, D + 7, D + 10], [D - 2, D + 2, D + 5]]; // Dm Bb F C
const PROG_DRIVE = [[D, D + 3, D + 7], [D - 4, D, D + 3], [D - 7, D - 4, D], [D - 5, D - 1, D + 2]]; // Dm Bb Gm A

export class PrologueScore {
  readonly out: GainNode;
  private dry: GainNode;
  private wet: GainNode;
  private tone: BiquadFilterNode;
  private noise: AudioBuffer;
  private staticGain: GainNode;
  private cue: ScoreCue = 'off';
  private step = 0;
  private next = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** 0..1, set by the flight: thrust in the burn, heat in entry, nearness to the ground in descent. */
  level = 0;

  constructor(readonly ctx: BaseAudioContext, destination: AudioNode) {
    this.out = ctx.createGain();
    this.out.gain.value = 0.9;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 18000;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.35;
    const verb = ctx.createConvolver();
    verb.buffer = this.impulse(3.6);
    this.dry.connect(this.tone);
    this.wet.connect(verb).connect(this.tone);
    this.tone.connect(this.out).connect(destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Radio static for the blackout, held at zero until needed.
    this.staticGain = ctx.createGain();
    this.staticGain.gain.value = 0;
    const st = ctx.createBufferSource(); st.buffer = this.noise; st.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.7;
    st.connect(bp).connect(this.staticGain).connect(this.dry);
    st.start();
  }

  private impulse(seconds: number) {
    const c = this.ctx, n = Math.floor(c.sampleRate * seconds), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.6;
    }
    return b;
  }

  // ---------- voices ----------
  private env(at: number, attack: number, hold: number, release: number, level: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + attack);
    g.gain.setValueAtTime(level, at + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
    return g;
  }
  private send(node: AudioNode, wet: number) {
    node.connect(this.dry);
    if (wet > 0) { const s = this.ctx.createGain(); s.gain.value = wet; node.connect(s).connect(this.wet); }
  }
  private osc(type: OscillatorType, f: number, at: number, end: number, detune = 0) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
    o.start(at); o.stop(end); return o;
  }

  /** Church-organ-like drawbars: fundamental, octave, twelfth. */
  organ(m: number, at: number, dur: number, level: number) {
    const g = this.env(at, 0.6, Math.max(0, dur - 0.6), 2.2, level), end = at + dur + 2.4;
    [[1, 1], [2, 0.5], [3, 0.22], [4, 0.12]].forEach(([k, a]) => {
      const o = this.osc('sine', hz(m) * k, at, end, (k - 1) * 2), v = this.ctx.createGain(); v.gain.value = a;
      o.connect(v).connect(g);
    });
    this.send(g, 0.55);
  }
  pad(chord: number[], at: number, dur: number, level: number, cutoff = 1400) {
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.5;
    const g = this.env(at, 0.9, Math.max(0, dur - 0.9), 1.8, level), end = at + dur + 2;
    for (const m of chord) for (const dt of [-9, 9]) this.osc('sawtooth', hz(m), at, end, dt).connect(f);
    f.connect(g); this.send(g, 0.5);
  }
  bass(m: number, at: number, dur: number, level: number, drive = 3) {
    const sh = this.ctx.createWaveShaper(), curve = new Float32Array(512);
    for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; curve[i] = Math.tanh(x * drive); }
    sh.curve = curve;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, at); f.frequency.exponentialRampToValueAtTime(220, at + dur);
    const g = this.env(at, 0.008, dur * 0.6, dur * 0.5, level), end = at + dur * 1.2 + 0.05;
    this.osc('sawtooth', hz(m - 12), at, end).connect(sh);
    this.osc('square', hz(m - 12), at, end, 7).connect(sh);
    sh.connect(f).connect(g); this.send(g, 0.08);
    const sub = this.osc('sine', hz(m - 24), at, end), sg = this.env(at, 0.01, dur * 0.7, dur * 0.4, level * 0.9);
    sub.connect(sg).connect(this.dry);
  }
  pulse(m: number, at: number, level: number, cutoff: number) {
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 4;
    const g = this.env(at, 0.004, 0.03, 0.12, level);
    this.osc('square', hz(m), at, at + 0.2).connect(f); f.connect(g); this.send(g, 0.25);
  }
  /** A big low drum: a falling sine body plus a dull noise skin. */
  drum(at: number, level: number, pitch = 1) {
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(130 * pitch, at); o.frequency.exponentialRampToValueAtTime(36 * pitch, at + 0.45);
    const g = this.env(at, 0.003, 0.05, 0.9, level); o.connect(g); o.start(at); o.stop(at + 1.1);
    this.send(g, 0.4);
    const n = this.ctx.createBufferSource(); n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    const ng = this.env(at, 0.002, 0.01, 0.25, level * 0.6); n.connect(f).connect(ng); n.start(at); n.stop(at + 0.4);
    this.send(ng, 0.5);
  }
  /** A struck metal plate, for the hits on the downbeats. */
  metal(at: number, level: number) {
    [1, 2.31, 3.89, 5.43].forEach((k, i) => {
      const o = this.osc('sine', 180 * k, at, at + 2.4), g = this.env(at, 0.002, 0, 2.2 / (i + 1), level / (i + 1.5));
      o.connect(g); this.send(g, 0.6);
    });
    const n = this.ctx.createBufferSource(); n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    const g = this.env(at, 0.001, 0, 0.35, level * 0.4); n.connect(f).connect(g); n.start(at); n.stop(at + 0.5); this.send(g, 0.6);
  }
  /** The "braam": low detuned brass-like swell with an opening filter. */
  braam(m: number, at: number, dur: number, level: number) {
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(160, at); f.frequency.exponentialRampToValueAtTime(2600, at + 0.18); f.frequency.exponentialRampToValueAtTime(500, at + dur);
    const sh = this.ctx.createWaveShaper(), curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = (i / 255) * 2 - 1; curve[i] = Math.tanh(2.2 * x); }
    sh.curve = curve;
    const g = this.env(at, 0.05, dur * 0.5, dur * 0.8, level), end = at + dur * 1.4;
    for (const note of [m - 12, m, m + 7]) for (const dt of [-14, -4, 6, 15]) this.osc('sawtooth', hz(note), at, end, dt).connect(sh);
    sh.connect(f).connect(g); this.send(g, 0.45);
    this.drum(at, level * 1.2, 0.7);
  }
  riser(at: number, dur: number, level: number) {
    const n = this.ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(250, at); f.frequency.exponentialRampToValueAtTime(7000, at + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + dur);
    g.gain.setValueAtTime(0.0001, at + dur + 0.01);
    n.connect(f).connect(g); n.start(at); n.stop(at + dur + 0.05); this.send(g, 0.3);
  }

  // ---------- cues ----------
  set(cue: ScoreCue, at = this.ctx.currentTime) {
    if (cue === this.cue) return;
    const prev = this.cue;
    this.cue = cue;
    this.step = 0;
    this.next = Math.max(this.next, at);
    const t = at;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    if (cue === 'silence') { g.setTargetAtTime(0.0001, t, 0.08); return; }
    if (cue === 'off') { g.setTargetAtTime(0.0001, t, 0.6); this.staticGain.gain.setTargetAtTime(0, t, 0.2); return; }
    g.setTargetAtTime(0.9, t, prev === 'silence' ? 0.01 : 0.05);
    this.tone.frequency.setTargetAtTime(cue === 'blackout' ? 700 : 18000, t, 0.4);
    this.staticGain.gain.setTargetAtTime(cue === 'blackout' ? 0.035 : 0, t, 0.3);
    // One-shot moments at the start of a cue.
    if (cue === 'warning') { this.organ(D - 11, t, 4.5, 0.06); this.riser(t + 0.3, 4.2, 0.12); }
    if (cue === 'impact') {
      // A dead second after the flash, then the hit.
      g.setValueAtTime(0.0001, t); g.setValueAtTime(0.9, t + 0.85);
      this.braam(D - 12, t + 0.9, 3.2, 0.32); this.metal(t + 0.9, 0.12);
    }
    if (cue === 'tumble' && prev === 'impact') { this.braam(D - 12, t, 3.5, 0.36); this.metal(t, 0.16); this.drum(t, 0.6, 0.6); }
    if (cue === 'resolve') this.pad(PROG_CALM[0], t, 7, 0.035, 900);
    if (cue === 'entry') { this.braam(D - 7, t, 2.5, 0.22); }
    if (cue === 'chute') { this.metal(t, 0.1); this.organ(D + 7 - 12, t, 9, 0.07); }
    if (cue === 'day1') { this.organ(D - 12, t + 0.4, 7, 0.07); this.pad([D - 12, D - 5, D], t + 0.4, 7, 0.02, 700); }
  }

  /** Schedules the next few steps of the current cue. Call often. */
  pump(now = this.ctx.currentTime, horizon = 0.15) {
    if (this.next < now) this.next = now + 0.02;
    while (this.next < now + horizon) {
      this.play(this.step, this.next);
      this.step++;
      this.next += STEP;
    }
  }

  private held = false;
  pause(on: boolean) {
    if (on === this.held) return;
    this.held = on;
    if (on) { if (this.timer) clearInterval(this.timer); this.timer = null; this.out.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15); }
    else { this.out.gain.setTargetAtTime(this.cue === 'silence' || this.cue === 'off' ? 0.0001 : 0.9, this.ctx.currentTime, 0.2); this.start(); }
  }
  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.pump(), 30);
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.set('off');
  }

  private play(i: number, at: number) {
    const bar = Math.floor(i / 16), s = i % 16, L = Math.max(0, Math.min(1, this.level));
    const calm = PROG_CALM[bar % 4], drive = PROG_DRIVE[bar % 4];
    switch (this.cue) {
      case 'transit':
        if (i === 0) this.organ(D - 12, at, 14, 0.05);
        if (s === 0 && bar % 2 === 0) this.pad([D - 12, D - 5], at, STEP * 32, 0.012, 600);
        break;
      case 'warning':
        if (s % 4 === 0) this.pulse(D + 1 + (s === 8 ? 6 : 0), at, 0.012 + 0.01 * bar, 700 + bar * 500);
        break;
      case 'impact':
        break;
      case 'tumble':
        if (s % 2 === 0) this.pulse(s % 8 === 6 ? D + 6 : D, at, 0.03, 1600);
        if (s === 0 || s === 10) this.drum(at, 0.45, 0.75);
        if (s === 0 && bar % 2 === 0) this.bass(D, at, STEP * 14, 0.08, 4);
        if (s === 0) this.pad([D - 12, D - 6, D], at, STEP * 15, 0.02, 1100);
        break;
      case 'resolve':
        if (s === 0 && bar > 0 && bar % 2 === 0) this.pad(calm, at, STEP * 30, 0.03, 1000);
        if (s === 8 && bar % 2 === 1) this.organ(calm[0] - 12, at, STEP * 14, 0.04);
        break;
      case 'burn':
        if (s % 2 === 0) this.pulse(calm[s % 4 === 0 ? 0 : 2] + 12, at, 0.02 + 0.03 * L, 900 + 2400 * L);
        if (s % 4 === 0) this.drum(at, 0.18 + 0.3 * L, 1.1);
        if (s === 0) { this.bass(calm[0], at, STEP * 15, 0.06 + 0.04 * L); this.pad(calm, at, STEP * 15, 0.022, 1200 + 1500 * L); }
        break;
      case 'entry':
      case 'blackout': {
        const lv = 0.6 + 0.4 * L;
        // Taiko pattern: 1 . . 1 . . 1 . | 1 . 1 . 1 1 1 .
        const hits = bar % 2 === 0 ? [0, 3, 6, 10, 12] : [0, 2, 4, 8, 10, 12, 13, 14];
        if (hits.includes(s)) this.drum(at, (s === 0 ? 0.62 : 0.38) * lv, s === 0 ? 0.8 : 1);
        if (s % 2 === 0) this.bass(drive[0], at, STEP * 1.6, 0.05 * lv, 5);
        if (s === 0) { this.pad(drive, at, STEP * 15.5, 0.03 * lv, 1500 + 2000 * L); this.organ(drive[0] + 12, at, STEP * 15, 0.03 * lv); }
        if (s === 0 && bar % 4 === 0) this.metal(at, 0.08 * lv);
        if (s === 0 && bar % 4 === 3) this.riser(at, STEP * 16, 0.06 * lv);
        if (s % 4 === 2) this.pulse(drive[2] + 12, at, 0.018 * lv, 2200);
        break;
      }
      case 'chute':
        if (s === 0 && bar % 4 === 2) this.pad([D - 5, D, D + 3], at, STEP * 30, 0.02, 700);
        break;
      case 'descent':
        if (s % 2 === 0 && L > 0.2) this.pulse(calm[s % 8 === 0 ? 0 : 1] + 12, at, 0.015 + 0.03 * L, 900 + 2600 * L);
        if (s === 0) this.pad(calm, at, STEP * 15.5, 0.022 + 0.015 * L, 900 + 1800 * L);
        if (s === 0 && L > 0.35) this.bass(calm[0], at, STEP * 15, 0.05 + 0.05 * L, 3 + 3 * L);
        if (L > 0.55 && [0, 6, 8, 12].includes(s)) this.drum(at, 0.2 + 0.4 * L, 0.9);
        if (L > 0.8 && s === 0) this.metal(at, 0.06);
        break;
      case 'day1':
      case 'silence':
      case 'off':
        break;
    }
  }
}
