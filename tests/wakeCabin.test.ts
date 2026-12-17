import { describe, expect, it } from 'vitest';
import { DARK, newWake, planetInView, stepWake, TURN_TIME, wrap, type WakeState } from '../src/game/wakeCabin';

const DT = 1 / 60;
/** Plays the cabin, calling `late` seconds after the planet is in the middle (one entry per call). */
function play(late: (n: number) => number, opts: { skipPass?: number; idle?: boolean } = {}) {
  const s: WakeState = newWake(), lines: string[] = [];
  let calls = 0, passes = 0, prev = wrap(s.turn), due: number | null = null, done = false, maxRate = 0;
  for (let i = 0; i < 60 * 180 && !done; i++) {
    const now = wrap(s.turn);
    if (s.phase === 'call' && prev < -1.1 && now >= -1.1) { passes++; due = passes === opts.skipPass ? null : s.clock + (1.1 / s.rate) + late(calls); }
    prev = now;
    const call = !opts.idle && s.phase === 'call' && due !== null && s.clock >= due;
    if (call) { due = null; calls++; }
    const out = stepWake(s, DT, { hold: !opts.idle && s.phase === 'handle', call });
    lines.push(...out.lines); done = out.done; maxRate = Math.max(maxRate, s.rate);
  }
  return { s, lines, done, calls, maxRate };
}

describe('waking cabin', () => {
  it('goes from the dark to a still ship with the planet in the window', () => {
    const r = play(() => 0);
    expect(r.done).toBe(true);
    expect(r.calls).toBe(3);
    expect(r.s.estimate).toBeCloseTo(TURN_TIME, 1);
    expect(r.s.rate).toBe(0);
    expect(planetInView(r.s)).toBe(true);
    expect(Math.abs(wrap(r.s.turn))).toBeLessThan(0.2);
  });

  it('a steady delay cancels out, as it does when timing a pendulum', () => {
    const r = play(() => 0.6);
    expect(r.s.estimate).toBeCloseTo(TURN_TIME, 1);
    expect(r.s.left).toBe(0);
    expect(r.lines.some((l) => l.includes('late every time'))).toBe(true);
  });

  it('uneven calls leave some spin, which ECHO then corrects', () => {
    const r = play((n) => (n === 2 ? 0.9 : 0));
    expect(Math.abs(r.s.left!)).toBeGreaterThan(0.02);
    expect(r.lines.some((l) => l.includes('left over'))).toBe(true);
    expect(r.s.rate).toBe(0);
    expect(planetInView(r.s)).toBe(true);
  });

  it('a missed pass restarts the count instead of giving a wrong answer', () => {
    const r = play(() => 0, { skipPass: 2 });
    expect(r.lines.some((l) => l.includes('missed a pass'))).toBe(true);
    expect(r.s.estimate).toBeCloseTo(TURN_TIME, 1);
  });

  it('ignores calls at dark sky and double presses', () => {
    const s = { ...newWake(), phase: 'call' as const, turn: Math.PI, said: [] };
    expect(stepWake(s, DT, { hold: false, call: true }).lines[0]).toContain('dark sky');
    expect(s.calls).toHaveLength(0);
    s.turn = 0; stepWake(s, DT, { hold: false, call: true }); stepWake(s, DT, { hold: false, call: true });
    expect(s.calls).toHaveLength(1);
  });

  it('a released handle springs back, and nobody can get stuck', () => {
    const s = { ...newWake(), phase: 'handle' as const };
    for (let i = 0; i < 30; i++) stepWake(s, DT, { hold: true, call: false });
    expect(s.pull).toBeGreaterThan(0.4);
    for (let i = 0; i < 60; i++) stepWake(s, DT, { hold: false, call: false });
    expect(s.pull).toBe(0);
    expect(play(() => 0, { idle: true }).done).toBe(true);
    expect(DARK.cut).toBeLessThan(15);
  });
});
