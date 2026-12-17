// The recordings behind desertSounds.ts, made by scripts/make_desert_sounds.py.
import boom1 from '../assets/sound/dune-boom-1.mp3?url';
import boom2 from '../assets/sound/dune-boom-2.mp3?url';
import gust1 from '../assets/sound/gust-1.mp3?url';
import gust2 from '../assets/sound/gust-2.mp3?url';
import gust3 from '../assets/sound/gust-3.mp3?url';
import hull1 from '../assets/sound/hull-1.mp3?url';
import hull2 from '../assets/sound/hull-2.mp3?url';
import hull3 from '../assets/sound/hull-3.mp3?url';
import rattle1 from '../assets/sound/rattle-1.mp3?url';
import rattle2 from '../assets/sound/rattle-2.mp3?url';
import rattle3 from '../assets/sound/rattle-3.mp3?url';
import { campQuiet, loadTakes, playTake, stopTakes } from './audio';
import { feedback } from './feedback';
import { DesertSounds, type DesertMoment, type DesertNow, type DesertSound } from './desertSounds';

const FILES: Record<DesertSound, string[]> = { boom: [boom1, boom2], gust: [gust1, gust2, gust3], hull: [hull1, hull2, hull3], rattle: [rattle1, rattle2, rattle3] };
const LEVEL: Record<DesertSound, number> = { boom: 0.6, gust: 0.5, hull: 0.6, rattle: 0.16 };

// One per expedition, kept while the player is away at an instrument.
let current: { seed: number; director: DesertSounds } | null = null;

/** Runs the desert for one frame at camp. Returns how hard the wind is blowing, 0 to 1.
 * `toRight`: whether the wind crosses the view from left to right. */
export function desertFrame(seed: number, dt: number, now: Omit<DesertNow, 'quiet'>, toRight: boolean): number {
  if (current?.seed !== seed) current = { seed, director: new DesertSounds() };
  loadTakes(Object.values(FILES).flat());
  current.director.step(dt, { ...now, quiet: campQuiet() }).forEach((m: DesertMoment) => {
    playTake(FILES[m.sound][m.take], { level: LEVEL[m.sound] * (0.9 + Math.random() * 0.2), pitch: 0.96 + Math.random() * 0.08, mirror: m.sound === 'gust' && !toRight, duck: m.sound === 'boom' ? 9 : 0 });
    if (m.sound === 'boom') feedback('A low hum rolls in from the dunes');
    if (m.sound === 'hull') feedback('The hull ticks as it cools');
  });
  return current.director.wind;
}
export const leaveDesert = () => stopTakes();
