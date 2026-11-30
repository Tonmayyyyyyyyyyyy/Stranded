import { fitOrbit, restoreOrbitFit, type OrbitFit, type OrbitObs } from '../engine/orbitfit';

/** Fit a snapshot of acquired sightings without blocking controls or changing the solver. */
export async function fitOrbitInWorker(obs: OrbitObs[], year: number, opposition: number, guess?: number, circleOnly = false, signal?: AbortSignal): Promise<{ circle: OrbitFit | null; ellipse: OrbitFit | null }> {
  if (signal?.aborted) throw new DOMException('Fit cancelled', 'AbortError');
  if (typeof Worker === 'undefined') {
    const circle = fitOrbit(obs, year, opposition, guess, true);
    return { circle, ellipse: circleOnly ? circle : fitOrbit(obs, year, opposition, guess) };
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/orbit.worker.ts', import.meta.url), { type: 'module' });
    const finish = () => { worker.terminate(); signal?.removeEventListener('abort', abort); };
    const abort = () => { finish(); reject(new DOMException('Fit cancelled', 'AbortError')); };
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = e => {
      finish();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve({ circle: restoreOrbitFit(e.data.circle), ellipse: restoreOrbitFit(e.data.ellipse) });
    };
    worker.onerror = e => { finish(); reject(new Error(e.message || 'Orbit fitting could not start.')); };
    worker.postMessage({ obs, year, opposition, guess, circleOnly });
  });
}
