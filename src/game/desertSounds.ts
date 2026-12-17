// The desert around the Chapter 1 camp. It decides when a gust blows, when the hull
// ticks as it cools, and when a dune hums. Long silences are the point: nothing here
// overlaps, and nothing happens while a story line, a timing or a pause is on.
// Pure logic: the camp calls `step` every frame and plays what comes back.

export type DesertSound = 'boom' | 'gust' | 'hull' | 'rattle';
export interface DesertMoment { sound: DesertSound; take: number }
/** Length of each recording in seconds, and where each gust peaks. */
export const LENGTH: Record<DesertSound, number[]> = { boom: [11, 9], gust: [4.5, 5.5, 3.8], hull: [7, 8, 6], rattle: [3.2, 4, 2.6] };
const PEAK = [1.89, 2.75, 1.33];
/** One hour a second is the usual speed at camp: a day takes about 22 seconds. Any faster and evenings mean nothing. */
const TOO_FAST = 3600;
// So an evening comes round often, and rarity has to be counted in the player's own seconds.
const MOST_BOOMS = 2, BOOM_GAP = 420, HULL_GAP = 240;

export interface DesertNow { sunAlt: number; rate: number; quiet: boolean }

export class DesertSounds {
  private t = 0; // seconds spent at camp with nothing else going on
  private gustAt: number; private gustFrom = -99; private gustTake = 0; private rattleAt = Infinity; private lastTake: Partial<Record<DesertSound, number>> = {};
  private busyUntil = 0; private lastBoom = -Infinity; private lastHull = -Infinity; private lastAlt: number | null = null; private booms = 0;
  private armed = { boom: false, hull: false }; private due = { boom: Infinity, hull: Infinity };
  constructor(private random: () => number = Math.random) { this.gustAt = 14 + random() * 14; }

  /** 0 to 1: how hard it is blowing. The sand hangs on a little after the sound has gone. */
  get wind() { const s = this.t - this.gustFrom, up = PEAK[this.gustTake], down = (LENGTH.gust[this.gustTake] - up) * 1.5; return s < 0 || s > up + down ? 0 : s < up ? Math.sin((Math.PI / 2) * (s / up)) ** 2 : Math.cos((Math.PI / 2) * ((s - up) / down)) ** 2; }

  private take(sound: DesertSound) { const n = LENGTH[sound].length, last = this.lastTake[sound]; let k = Math.min(n - 1, Math.floor(this.random() * n)); if (k === last) k = (k + 1) % n; this.lastTake[sound] = k; return k; }

  step(dt: number, now: DesertNow): DesertMoment[] {
    const fast = now.rate > TOO_FAST, before = this.lastAlt; this.lastAlt = now.sunAlt;
    // The evening is watched even while something else is going on, so it isn't missed.
    if (now.sunAlt > 7) { this.armed.boom = this.armed.hull = true; this.due.boom = this.due.hull = Infinity; }
    if (fast) { this.due.boom = this.due.hull = Infinity; if (now.sunAlt < 0) this.armed.boom = this.armed.hull = false; }
    // Daylight again before its turn came: let it go, and try another evening.
    if (now.sunAlt > 4.5 && this.due.hull < Infinity) this.due.hull = Infinity;
    const brisk = now.rate > 1000, falling = before !== null && now.sunAlt < before;
    if (falling && !fast) {
      if (this.armed.boom && now.sunAlt < 4) { this.armed.boom = false; if (this.booms < MOST_BOOMS && this.t - this.lastBoom > BOOM_GAP) this.due.boom = this.t + (brisk ? 0 : 2 + this.random() * 3); }
      if (this.armed.hull && now.sunAlt < -1) { this.armed.hull = false; if (this.t - this.lastHull > HULL_GAP) this.due.hull = this.t + (brisk ? 0.5 : 5 + this.random() * 5); }
    }
    if (!now.quiet) return [];
    this.t += Math.min(dt, 0.1);
    const out: DesertMoment[] = [];
    // A rattle belongs to its gust, so it may sound over it.
    if (this.t >= this.rattleAt) { this.rattleAt = Infinity; const take = this.take('rattle'); out.push({ sound: 'rattle', take }); this.busyUntil = Math.max(this.busyUntil, this.t + LENGTH.rattle[take] + 4); }
    if (this.t < this.busyUntil || fast) return out;
    const start = (sound: DesertSound, rest: number) => { const take = this.take(sound); this.busyUntil = this.t + LENGTH[sound][take] + rest; out.push({ sound, take }); return take; };
    if (this.t >= this.due.boom) { this.due.boom = Infinity; this.booms++; this.lastBoom = this.t; start('boom', 6); }
    else if (this.t >= this.due.hull) { this.due.hull = Infinity; this.lastHull = this.t; start('hull', 12); }
    else if (this.t >= this.gustAt && this.due.boom === Infinity && this.due.hull === Infinity) {
      this.gustTake = start('gust', 10); this.gustFrom = this.t; this.gustAt = this.t + 90 + this.random() * 110;
      if (this.random() < 0.5) this.rattleAt = this.t + PEAK[this.gustTake] * 0.8;
    }
    return out;
  }
}
