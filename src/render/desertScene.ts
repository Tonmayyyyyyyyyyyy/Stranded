// Joins the desert sky and ground to the ordinary sky painter. Used by the camp and the home screen.
import { milkyWayFrame } from '../engine/sky';
import type { StarSystem } from '../engine/types';
import { limitingMag, type RGB } from './color';
import { drawCampGround, drawDesertSky } from './campGround';
import { desertLight, setMorning } from './desertAir';
import { starRGB } from './paint';
import type { Camera } from './projection';
import { buildScene, toLocal } from './scene';
import type { SkyOptions } from './skyDraw';
import type { Station } from './stations';
import type { Landscape } from './terrain';
import type { CatalogStar } from '../engine/sky';

const frames = new Map<number, ReturnType<typeof milkyWayFrame>>();

/** Sky options that paint the desert look. `ground` says whether the detailed land was drawn. */
export function desertOptions(ctx: CanvasRenderingContext2D, cam: Camera, sys: StarSystem, catalog: CatalogStar[], land: Landscape, t: number, now: number, stations: readonly Station[]) {
  // Is the star going up or down? Steepest possible climb is one turn per day.
  const alt = (q: number) => buildScene(sys, catalog, q).sunAltDeg, climb = (alt(t + 300) - alt(t - 300)) / ((360 * 600) / Math.abs(sys.home.siderealDay));
  setMorning(0.5 + climb * 3);
  const star = starRGB(sys), drawn = { sky: false, ground: false };
  const options: Partial<SkyOptions> = {
    drawAir: (P, alt) => {
      let axes = frames.get(sys.seed); if (!axes) frames.set(sys.seed, axes = milkyWayFrame(sys.seed));
      const scene = buildScene(sys, catalog, t), local = axes.map((v) => toLocal(v, scene.frame)), show = Math.max(0, Math.min(1, (limitingMag(alt) - 4.5) / 1.9)); // the same moment the old one appeared
      drawn.sky = drawDesertSky(ctx, cam, P.scale, scene.sun, alt, star, { axes: local, show }, now);
      if (!drawn.sky) return false; const q = desertLight(alt, star).sun, m = Math.max(...q); return { sun: (m > 0 ? q.map((v) => 255 * (v / m) ** (1 / 2.2)) : [255, 120, 60]) as RGB };
    },
    drawGround: (P, look, alt, light) => (drawn.ground = !!light && drawCampGround(ctx, cam, P.scale, land, look, light, alt, stations, drawn.sky ? star : undefined)),
  };
  return { options, drawn, star };
}

let sheet: HTMLCanvasElement | null = null, veil: HTMLCanvasElement | null = null;
/** Draws sprites through `paint`, then washes them in the colour of the light so they sit in the scene. */
export function inDesertLight(ctx: CanvasRenderingContext2D, w: number, h: number, sunAltDeg: number, star: RGB, paint: (c: CanvasRenderingContext2D) => void) {
  const c = (sheet ??= document.createElement('canvas')); if (c.width !== w) c.width = w; if (c.height !== h) c.height = h; const q = c.getContext('2d')!; q.clearRect(0, 0, w, h); paint(q);
  const light = desertLight(sunAltDeg, star), k = 0.62 * (1 - light.night), tint = light.tint.map((v) => Math.round(255 + (v - 255) * k));
  // Multiplying also fills empty pixels, so the wash is cut to what was painted.
  const mask = (veil ??= document.createElement('canvas')); if (mask.width !== w) mask.width = w; if (mask.height !== h) mask.height = h; const m = mask.getContext('2d')!; m.globalCompositeOperation = 'copy'; m.drawImage(c, 0, 0); m.globalCompositeOperation = 'source-in'; m.fillStyle = `rgb(${tint.join(',')})`; m.fillRect(0, 0, w, h); m.globalCompositeOperation = 'source-over';
  q.globalCompositeOperation = 'multiply'; q.drawImage(mask, 0, 0); q.globalCompositeOperation = 'source-over'; ctx.drawImage(c, 0, 0);
}
