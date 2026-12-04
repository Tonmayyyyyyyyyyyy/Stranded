import { surfaceLighting } from './lighting';
import { presentation } from '../game/accessibility';
// Convenience wrapper: build the scene for time t and draw the wide sky.

import { flareAt } from '../engine/flares';
import { blackbodyRGB } from '../engine/sky';
import type { CatalogStar } from '../engine/sky';
import type { StarSystem } from '../engine/types';
import { worldSkyColors, type RGB } from './color';
import type { Camera } from './projection';
import { buildScene } from './scene';
import { drawSky, eclipticCircle, type SkyOptions } from './skyDraw';
import type { Landscape } from './terrain';

export const starRGB = (sys: StarSystem): RGB => blackbodyRGB(sys.star.temperature).map((c) => c * 255) as RGB;

export function paintSky(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  sys: StarSystem,
  catalog: CatalogStar[],
  land: Landscape | null,
  t: number,
  now: number,
  dpr: number,
  extra: Partial<SkyOptions> = {},
) {
  const scene = buildScene(sys, catalog, t);
  const lighting = surfaceLighting(sys, scene, cam.az);
  const P = drawSky(ctx, cam, scene, catalog, land, {
    realTime: now,
    lighting,
    starColor: starRGB(sys),
    starAngularRadius: Math.asin(sys.star.radius / scene.sunDist),
    mars: !!sys.features.real,
    dpr,
    eclipticDirs: extra.showEcliptic ? eclipticCircle(scene) : undefined,
    ...extra,
    reduceFlicker: extra.reduceFlicker || presentation.reducedFlicker || presentation.reducedMotion,
  });
  // A red-dwarf flare washes the whole sky with red light.
  const flare = flareAt(sys, t);
  if (flare) {
    ctx.fillStyle = `rgba(255,96,64,${0.18 * flare.peak})`;
    ctx.fillRect(0, 0, cam.w, cam.h);
  }
  return { scene, P, lighting, colors: worldSkyColors(scene.sunAltDeg, !!sys.features.real, lighting.keyColor) };
}
