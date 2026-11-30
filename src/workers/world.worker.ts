import { generateSolvableSystem } from '../engine/solver';
import { starCatalog } from '../engine/sky';
import { solarDay } from '../engine/ephemeris';
import type { Difficulty } from '../engine/types';

self.onmessage = (e: MessageEvent<{ seed: number; difficulty: Difficulty; chapter: number }>) => {
  try {
    const { seed, difficulty, chapter } = e.data;
    const { system } = generateSolvableSystem(seed, difficulty, chapter);
    self.postMessage({ system, catalog: starCatalog(system.seed), solarDay: solarDay(system) });
  } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'Charting failed. Please try another seed.' }); }
};
