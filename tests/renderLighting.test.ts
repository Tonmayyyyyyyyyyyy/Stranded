import { describe, expect, it } from 'vitest';
import { DEG } from '../src/engine/constants';
import { generateSystem } from '../src/engine/system';
import { starCatalog } from '../src/engine/sky';
import { buildScene } from '../src/render/scene';
import { surfaceLighting, surfaceLightingAt } from '../src/render/lighting';
import { dirFromAltAz } from '../src/render/projection';

describe('shared scenic lighting keeps engine direction and site', () => {
  const sys = generateSystem(316, 'navigator', 1);
  it('moves screen-side lighting with the view, without rotating the solar source', () => {
    const sun = dirFromAltAz(30 * DEG, 90 * DEG);
    const first = surfaceLighting(sys, { sun, sunAltDeg: 30 }, 0);
    const turned = surfaceLighting(sys, { sun, sunAltDeg: 30 }, Math.PI);
    expect(first.screenX).toBeCloseTo(1);
    expect(turned.screenX).toBeCloseTo(-1);
    expect(first.sun).toEqual(turned.sun);
    expect(first.direct).toBe(turned.direct);
    const night = surfaceLighting(sys, { sun: dirFromAltAz(-30 * DEG, 90 * DEG), sunAltDeg: -30 }, 0);
    expect(night.direct).toBe(0);
    expect(night.shade).toBeGreaterThan(first.shade);
  });
  it('fast site-specific lighting agrees with the scene at differing sites/dates', () => {
    for (const chapter of [1, 6, 9]) {
      const world = generateSystem(316, 'navigator', chapter);
      for (const t of [0, 3600, 54000]) {
        const site = { ...world.site, height: 1700, lon: world.site.lon + .2 };
        const scene = buildScene(world, [], t, site);
        const fast = surfaceLightingAt(world, t, site, .7);
        expect(fast).toEqual(surfaceLighting(world, scene, .7, site.height));
        expect(fast.airDensity).toBeLessThan(surfaceLightingAt(world, t, { ...site, height: 0 }, .7).airDensity);
      }
    }
  });
  it('uses Earth air at the real destination rather than Mars departure air', () => {
    const real = generateSystem(316, 'navigator', 9);
    const earth = surfaceLightingAt(real, 500, real.site, 0, true);
    const mars = surfaceLightingAt(real, 500, real.site, 0);
    expect(earth.airDensity / mars.airDensity).toBeCloseTo(1.217 / .016);
  });
  it('does not overwrite an earlier catalogue buffer when another system is rendered', () => {
    const catalog = starCatalog(316), other = starCatalog(317);
    const first = buildScene(sys, catalog, 500);
    const before = first.stars.slice();
    buildScene(generateSystem(317, 'navigator', 1), other, 2000);
    expect(first.stars).toEqual(before);
  });
});
