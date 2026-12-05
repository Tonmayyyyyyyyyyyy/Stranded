// The current star system, derived (and cached) from seed + difficulty + chapter.
// It is never persisted: regenerating from the seed is deterministic.

import { generateSolvableSystem } from '../engine/solver';
import { starCatalog, type CatalogStar } from '../engine/sky';
import type { Difficulty, StarSystem } from '../engine/types';
import { solarDay } from '../engine/ephemeris';

let cacheKey = '';
/** Include in shared results; bump when generation, physics or scoring changes. */
export const RULESET_VERSION = 12;
let cached: { system: StarSystem; catalog: CatalogStar[]; solarDay: number } | null = null;

/** Precompute expensive solvability searches away from the UI thread. */
export async function prepareWorld(seed: number, difficulty: Difficulty, chapter = 1, signal?: AbortSignal) {
  const key = `${seed}:${difficulty}:${chapter}`;
  if (cacheKey === key && cached) return cached;
  if (typeof Worker === 'undefined') return world(seed, difficulty, chapter);
  const value = await new Promise<NonNullable<typeof cached>>((resolve, reject) => {
    const worker = new Worker(new URL('../workers/world.worker.ts', import.meta.url), { type: 'module' });
    const abort = () => { worker.terminate(); reject(new DOMException('Charting cancelled', 'AbortError')); };
    const finish = () => { worker.terminate(); signal?.removeEventListener('abort', abort); };
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = e => { finish(); if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data); };
    worker.onerror = e => { finish(); reject(new Error(e.message || 'The charting worker could not start.')); };
    worker.postMessage({ seed, difficulty, chapter });
  });
  if (signal?.aborted) throw new DOMException('Charting cancelled', 'AbortError');
  cacheKey = key; cached = value;
  return value;
}

export function world(seed: number, difficulty: Difficulty, chapter = 1) {
  const key = `${seed}:${difficulty}:${chapter}`;
  if (key !== cacheKey || !cached) {
    const { system } = generateSolvableSystem(seed, difficulty, chapter);
    cached = { system, catalog: starCatalog(system.seed), solarDay: solarDay(system) };
    cacheKey = key;
  }
  return cached;
}

export const randomSeed = () => Math.floor(Math.random() * 1e9);

/** Calendar labels and Daily turnover always use UTC, independent of locale. */
export function dailyDateKey(date = new Date()) {
  const key=date.toISOString().slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key)||key.startsWith('0000'))throw new RangeError('Daily date is outside the supported calendar');
  return key;
}
export function parseDailyDate(key: string): Date | null {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key)||key.startsWith('0000'))return null;
  const date=new Date(`${key}T00:00:00.000Z`);
  return Number.isFinite(date.getTime())&&dailyDateKey(date)===key?date:null;
}

/** Same seed for everyone on a UTC date. Padded keys avoid Jan 11 / Nov 1
 * ambiguity; imul computes exact low 32 bits without floating-point rounding. */
export function dailySeed(date = new Date()) {
  return Math.imul(Number(dailyDateKey(date).replaceAll('-','')),2654435761) >>> 0;
}
