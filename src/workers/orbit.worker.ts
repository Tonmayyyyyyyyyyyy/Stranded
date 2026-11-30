import { fitOrbit, serializeOrbitFit, type OrbitObs } from '../engine/orbitfit';

self.onmessage = (event: MessageEvent<{ obs: OrbitObs[]; year: number; opposition: number; guess?: number; circleOnly: boolean }>) => {
  const { obs, year, opposition, guess, circleOnly } = event.data;
  try {
    const circle = fitOrbit(obs, year, opposition, guess, true);
    const ellipse = circleOnly ? circle : fitOrbit(obs, year, opposition, guess);
    self.postMessage({ circle: serializeOrbitFit(circle), ellipse: serializeOrbitFit(ellipse) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Orbit fitting could not complete.' });
  }
};
