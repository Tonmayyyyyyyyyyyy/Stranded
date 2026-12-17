import { describe, expect, it } from 'vitest';
import { DesertSounds, LENGTH, type DesertNow } from '../src/game/desertSounds';

const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const DT = 1 / 30;
/** Runs the desert for `seconds` and lists what was heard, and when. */
function listen(d: DesertSounds, seconds: number, at: (t: number) => DesertNow, from = 0) {
  const heard: { t: number; sound: string; take: number }[] = [];
  for (let t = 0; t < seconds; t += DT) d.step(DT, at(from + t)).forEach((m) => heard.push({ t: from + t, ...m }));
  return heard;
}
const noon = (): DesertNow => ({ sunAlt: 40, rate: 1, quiet: true });
/** The star goes from 10° up to 20° down in `len` seconds. */
const sunset = (len: number, rate = 600) => (t: number): DesertNow => ({ sunAlt: 10 - 30 * Math.min(1, t / len), rate, quiet: true });

describe('desert sounds at camp', () => {
  it('leaves long silences between gusts', () => {
    for (let s = 1; s < 20; s++) {
      const gusts = listen(new DesertSounds(rng(s)), 900, noon).filter((m) => m.sound === 'gust');
      expect(gusts.length).toBeGreaterThanOrEqual(4);
      expect(gusts[0].t).toBeLessThan(30);
      gusts.slice(1).forEach((g, i) => { expect(g.t - gusts[i].t).toBeGreaterThan(85); expect(g.take).not.toBe(gusts[i].take); });
    }
  });
  it('rattles only in a gust', () => {
    for (let s = 1; s < 20; s++) { const all = listen(new DesertSounds(rng(s)), 900, noon); all.forEach((m, i) => { if (m.sound === 'rattle') { expect(all[i - 1].sound).toBe('gust'); expect(m.t - all[i - 1].t).toBeLessThan(3); } }); }
  });
  it('hums once at the first sunset, then lets the hull tick', () => {
    for (let s = 1; s < 20; s++) for (const len of [20, 200]) {
      const all = listen(new DesertSounds(rng(s)), len + 60, sunset(len)), boom = all.filter((m) => m.sound === 'boom'), hull = all.filter((m) => m.sound === 'hull');
      expect(boom).toHaveLength(1); expect(hull).toHaveLength(1);
      expect(hull[0].t).toBeGreaterThan(boom[0].t + LENGTH.boom[boom[0].take]);
    }
  });
  it('never hums more than twice, and never at dawn', () => {
    for (let s = 1; s < 10; s++) {
      const d = new DesertSounds(rng(s)); let booms = 0;
      for (let day = 0; day < 16; day++) booms += listen(d, 120, sunset(60)).filter((m) => m.sound === 'boom').length;
      expect(booms).toBeGreaterThanOrEqual(1); expect(booms).toBeLessThanOrEqual(2);
    }
    expect(listen(new DesertSounds(rng(3)), 60, (t) => ({ sunAlt: -20 + t / 2, rate: 600, quiet: true })).some((m) => m.sound === 'boom' || m.sound === 'hull')).toBe(false);
  });
  it('stays rare at the usual speed, where a day lasts 22 seconds', () => {
    for (let s = 1; s < 20; s++) {
      const alt = (t: number) => 60 * Math.sin((2 * Math.PI * t) / 22), all = listen(new DesertSounds(rng(s)), 900, (t) => ({ sunAlt: alt(t), rate: 3600, quiet: true })), n = (k: string) => all.filter((m) => m.sound === k);
      expect(n('boom').length).toBeGreaterThanOrEqual(1); expect(n('boom').length).toBeLessThanOrEqual(2); expect(n('hull').length).toBeGreaterThanOrEqual(1); expect(n('hull').length).toBeLessThanOrEqual(4); expect(n('gust').length).toBeGreaterThanOrEqual(3);
      n('hull').forEach((m) => expect(alt(m.t)).toBeLessThan(5));
      all.filter((m) => m.sound !== 'rattle').reduce((a, b) => { expect(b.t - a.t).toBeGreaterThan(10); return b; });
    }
  });
  it('is silent during a timing, a story line or a pause, and when days fly past', () => {
    expect(listen(new DesertSounds(rng(5)), 400, (t) => ({ ...sunset(100)(t), quiet: false }))).toEqual([]);
    expect(listen(new DesertSounds(rng(5)), 400, (t) => sunset(1, 86400)(t % 4))).toEqual([]);
  });
  it('blows the sand up and lets it settle', () => {
    const d = new DesertSounds(rng(2)); let most = 0; for (let t = 0; t < 45; t += DT) { d.step(DT, noon()); expect(d.wind).toBeGreaterThanOrEqual(0); most = Math.max(most, d.wind); }
    expect(most).toBeGreaterThan(0.98); expect(d.wind).toBe(0);
  });
});
