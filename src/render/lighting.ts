import { flightAtmosphere } from '../engine/atmosphere';
import { DEG } from '../engine/constants';
import { localFrame, topocentric } from '../engine/sky';
import { blackbodyRGB } from '../engine/sky';
import type { Site, StarSystem } from '../engine/types';
import type { RGB } from './color';
import { toLocal, type Scene } from './scene';

/** Read-only scenic lighting. Optical readings still use the exact engine geometry.
 * Intensities are a display mapping, not a radiometric/exposure measurement. */
export interface SurfaceLighting {
  sun: readonly [number, number, number];
  sunAltitude: number;
  sunAzimuth: number;
  /** Positive means the source is to the right of the view centre. */
  screenX: number;
  screenY: number;
  direct: number;
  ambient: number;
  shade: number;
  keyColor: RGB;
  airDensity: number;
}
const clamp = (v: number) => Math.max(0, Math.min(1, v));

export function surfaceLighting(sys: StarSystem, scene: Pick<Scene, 'sun' | 'sunAltDeg'>, viewAzimuth: number, observerHeight = sys.site.height ?? 0, arrival = false): SurfaceLighting {
  const altitude = scene.sunAltDeg * DEG;
  const azimuth = Math.atan2(scene.sun[0], scene.sun[1]);
  const atmosphere = flightAtmosphere(!!sys.features.real, arrival);
  const density = atmosphere.rho0 * Math.exp(-Math.max(0, observerHeight) / atmosphere.scaleH);
  const daylight = clamp((scene.sunAltDeg + 8) / 18);
  const direct = Math.max(0, Math.sin(altitude)) ** .45;
  // Thin air contributes less diffuse sky fill; a small floor preserves the
  // camera's readable dynamic range without inventing another light source.
  const ambient = .035 + daylight * (.13 + .15 * clamp(density / 1.1));
  const stellar = blackbodyRGB(sys.star.temperature);
  const peak = Math.max(...stellar, .001);
  const warm = clamp((12 - scene.sunAltDeg) / 18) * clamp(density / 1.1);
  const keyColor = stellar.map((v, i) => 255 * (v / peak) * (1 - warm * [0, .15, .29][i])) as RGB;
  return { sun: [...scene.sun], sunAltitude: altitude, sunAzimuth: azimuth,
    screenX: Math.sin(azimuth - viewAzimuth), screenY: Math.sin(altitude),
    direct, ambient, shade: clamp(.91 - ambient - .69 * direct), keyColor, airDensity: density };
}

/** Explicit 2D contact shadow, with projection away from the solar source.
 * Decorative equipment only: never call for measured gnomon shadows. */
export function contactShadow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, lighting?: SurfaceLighting) {
  const direct = lighting?.direct ?? .4;
  const extension = lighting && lighting.sunAltitude > 0 ? Math.min(3, 1 / Math.max(.2, Math.tan(lighting.sunAltitude))) : 0;
  const dx = -(lighting?.screenX ?? 0) * radius * extension;
  ctx.save(); ctx.translate(x, y); ctx.scale(1, .22);
  const g = ctx.createRadialGradient(dx * .4, 0, 0, dx * .4, 0, radius * (1 + extension * .3));
  g.addColorStop(0, `rgba(3,5,8,${.35 + .2 * direct})`); g.addColorStop(1, 'rgba(3,5,8,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(dx * .4, 0, radius * (1 + extension * .3), radius, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

/** Fast surface-only path: no star catalogue or Milky Way transformation. */
export function surfaceLightingAt(sys: StarSystem, at: number, site: Site = sys.site, viewAzimuth = 0, arrival = false): SurfaceLighting {
  const sun = toLocal(topocentric(sys, 'star', at, site), localFrame(sys, at, site));
  return surfaceLighting(sys, { sun, sunAltDeg: Math.asin(Math.max(-1, Math.min(1, sun[2]))) / DEG }, viewAzimuth, site.height ?? 0, arrival);
}
