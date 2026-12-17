// The opening's playable cabin: the ship is dead and spinning, the navigator
// pulls a handle to restart ECHO, then times the spin for it through the window.
// ECHO can't see out, so it takes the spin rate from the player's calls, and the
// ship stops as well as those calls were timed. Nothing here can fail.

import type { Cue } from './synth';

export type WakePhase = 'dark' | 'handle' | 'wake' | 'call' | 'stop' | 'done';

export interface WakeState {
  phase: WakePhase;
  /** Seconds in this phase, and since the cabin began. */
  t: number;
  clock: number;
  /** Ship's spin, rad; whole turns bring the planet to the middle of the window. */
  turn: number;
  /** Spin rate, rad/s. */
  rate: number;
  /** 0..1: how far the restart handle has been pulled. */
  pull: number;
  /** When the player called the planet (clock seconds), and how far past the middle it was (s). */
  calls: number[];
  late: number[];
  /** Turn time ECHO worked out, s. */
  estimate?: number;
  /** Stop: spin when it began, coast before the thrusters, and the rate ECHO left behind. */
  from?: number;
  coast?: number;
  left?: number;
  said: string[];
}

export interface WakeInput { hold: boolean; call: boolean }
export interface WakeEvents { lines: string[]; sounds: Cue[]; done: boolean }

/** One full turn of the ship, s. */
export const TURN_TIME = 6.4;
export const CALLS = 3;
export const DARK = { lamp: 3.7, back: 5.8, cut: 11 };
const RATE = (2 * Math.PI) / TURN_TIME;
/** The planet counts as "in the window" this far either side of the middle, rad. */
export const IN_VIEW = 1.15;
const PULL_TIME = 0.9;
/** A handle nobody pulls lets go by itself, so the scene can't get stuck. */
const HANDLE_WAIT = 30;
const BRAKE = 4.6, REST = -0.06;
const STOP_END = 9.6;

const WAKE: [number, string][] = [
  [0.7, '…gator. Navigator. I’m back. Most of me.'],
  [4.2, 'My outside sensors are gone. I can feel us spinning. I can’t see how fast.'],
];
const ASK = 'You have the window. Each time the planet fills it, call it.';

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const planetInView = (s: Pick<WakeState, 'turn'>) => Math.abs(wrap(s.turn)) < IN_VIEW;

export const newWake = (): WakeState => ({
  // Placed so the light first crosses the pods about 2.7 s in.
  phase: 'dark', t: 0, clock: 0, turn: -2.9 * RATE, rate: RATE, pull: 0, calls: [], late: [], said: [],
});

export function stepWake(s: WakeState, dt: number, input: WakeInput): WakeEvents {
  const out: WakeEvents = { lines: [], sounds: [], done: false };
  const once = (id: string) => (s.said.includes(id) ? false : (s.said.push(id), true));
  const say = (id: string, text: string) => { if (once(id)) out.lines.push(text); };
  const go = (phase: WakePhase) => { s.phase = phase; s.t = 0; };
  s.t += dt; s.clock += dt;
  if (s.phase !== 'stop') s.turn += s.rate * dt;

  if (s.phase === 'dark') {
    if (s.t >= DARK.lamp && once('lamp')) out.sounds.push('bad');
    if (s.t >= DARK.cut) go('handle');
  } else if (s.phase === 'handle') {
    const pulling = input.hold || s.t > HANDLE_WAIT;
    if (pulling && s.pull === 0) out.sounds.push('detent');
    s.pull = Math.max(0, Math.min(1, s.pull + (pulling ? dt / PULL_TIME : -dt / 0.5)));
    if (s.pull >= 1) { out.sounds.push('metal'); go('wake'); }
  } else if (s.phase === 'wake') {
    if (s.t >= WAKE[0][0] && once('boot')) out.sounds.push('radio');
    WAKE.forEach(([at, text], i) => { if (s.t >= at) say(`wake${i}`, text); });
    if (s.t >= 8.2) { out.lines.push(ASK); go('call'); }
  } else if (s.phase === 'call') {
    const last = s.calls[s.calls.length - 1];
    if (input.call) {
      const gap = last === undefined ? Infinity : s.clock - last;
      if (!planetInView(s)) out.lines.push('That’s dark sky. Wait for the planet.');
      else if (gap < TURN_TIME * 0.5) { /* the same pass, pressed twice */ }
      else {
        // Too long for one turn: a pass went by uncalled, so the count starts again.
        const missed = last !== undefined && gap > TURN_TIME * 1.5;
        if (missed) { s.calls = []; s.late = []; }
        s.calls.push(s.clock); s.late.push(wrap(s.turn) / s.rate);
        out.sounds.push('measure');
        if (missed) out.lines.push('That was longer than one turn. We missed a pass. Counting from here.');
        else if (s.calls.length === 1) out.lines.push('Mark. Again when it comes back.');
        else if (s.calls.length === 2) out.lines.push(`One turn: ${gap.toFixed(1)} seconds. Once more, to be sure.`);
        else {
          s.estimate = (s.clock - s.calls[0]) / (CALLS - 1);
          const u = wrap(s.turn), travel = 2 * Math.PI + REST - u;
          // The thrusters take off exactly the spin ECHO was told about.
          const left = s.rate - (2 * Math.PI) / s.estimate;
          s.from = s.turn; s.left = Math.abs(left) < 0.012 ? 0 : left;
          s.coast = travel / s.rate - BRAKE / 2;
          out.lines.push(`${CALLS - 1} turns in ${(s.estimate * (CALLS - 1)).toFixed(1)} seconds. That’s ${Math.round(360 / s.estimate)} degrees a second. Stopping us.`);
          go('stop');
          return out;
        }
      }
    }
    if (!s.calls.length && s.t > 16) say('hint', 'Tell me when the planet is in the window. That’s all I need.');
    if (!s.calls.length && s.t > 60) { // nobody there: ECHO finds another way
      s.estimate = TURN_TIME; s.from = s.turn; s.left = 0; s.coast = Math.max(0, (2 * Math.PI + REST - wrap(s.turn)) / s.rate - BRAKE / 2);
      out.lines.push('I’ll use the warmth on the hull. It comes round once a turn. Stopping us.');
      go('stop');
    }
  } else if (s.phase === 'stop') {
    const coast = s.coast!, left = s.left!, trim = coast + BRAKE + 1.1, trimTime = 0.9;
    const b = Math.max(0, Math.min(BRAKE, s.t - coast));
    if (s.t < coast) s.rate = RATE;
    else if (s.t < trim) s.rate = RATE + (left - RATE) * (b / BRAKE);
    else s.rate = left * Math.max(0, 1 - (s.t - trim) / trimTime);
    s.turn += s.rate * dt;
    if (s.t > coast + BRAKE) {
      const off = Math.round(Math.abs(s.estimate! / TURN_TIME - 1) * 100);
      const meanLate = s.late.reduce((a, b2) => a + b2, 0) / (s.late.length || 1);
      if (left !== 0 && off >= 3) say('left', 'A little left over. That much I can feel. Correcting.');
      else if (Math.abs(meanLate) > 0.35) say('late', `You called ${meanLate > 0 ? 'late' : 'early'} every time, by about the same. So it cancelled out.`);
      else say('clean', 'Stopped. Good eyes, Navigator.');
      if (once('rest')) out.sounds.push('good');
    }
    const rest = coast + BRAKE;
    if (s.t > rest + 3.4) say('lost', 'No beacon. No star I recognise.');
    if (s.t > rest + 6.2) say('fall', 'We’re falling toward that planet whatever we do. Better we choose where.');
    if (s.t > rest + STOP_END) { s.rate = 0; go('done'); out.done = true; }
  }
  return out;
}

/** 0..1: how hard the thrusters are working right now (for sound and things adrift). */
export function wakeThrust(s: WakeState): number {
  if (s.phase !== 'stop' || s.coast === undefined) return 0;
  const b = s.t - s.coast;
  if (b > 0 && b < BRAKE) return Math.min(1, b * 4, (BRAKE - b) * 4);
  const trim = b - BRAKE - 1.1;
  return s.left && trim > 0 && trim < 0.9 ? 0.45 : 0;
}
