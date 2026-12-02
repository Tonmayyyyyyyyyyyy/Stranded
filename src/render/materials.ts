import equipmentUrl from '../assets/equipment-atlas.webp';
import terrainUrl from '../assets/terrain-atlas.webp';

type Equipment = 'ship' | 'rover' | 'observatory' | 'habitat';
export type SurfaceMaterial = 'regolith' | 'rock' | 'sand' | 'ice';
const equipmentTiles: Record<Equipment, number> = { ship: 0, rover: 1, observatory: 2, habitat: 3 };
const terrainTiles: Record<SurfaceMaterial, number> = { regolith: 0, rock: 1, sand: 2, ice: 3 };
let equipment: HTMLImageElement | undefined, terrain: HTMLImageElement | undefined;
const cache = new Map<string, HTMLCanvasElement>();
function source(kind: 'equipment' | 'terrain') {
  if (typeof Image === 'undefined') return undefined;
  let image = kind === 'equipment' ? equipment : terrain;
  if (!image) {
    image = new Image(); image.decoding = 'async';
    image.onload = () => window.dispatchEvent(new Event('stranded-art-ready'));
    image.src = kind === 'equipment' ? equipmentUrl : terrainUrl;
    if (kind === 'equipment') equipment = image; else terrain = image;
  }
  return image.complete && image.naturalWidth > 0 ? image : undefined;
}
/** Bounded decoded tile cache. The original art is never used as scientific
 * image data or a height map: all geometry remains in the simulation. */
function tile(kind: 'equipment' | 'terrain', index: number, shade: number, light: number, pixels: number) {
  const image = source(kind); if (!image) return null;
  const darkness = Math.round(Math.max(0, Math.min(.95, shade)) * 16) / 16;
  const size = pixels > 256 ? 512 : 256;
  const key = `${kind}:${index}:${darkness}:${Math.sign(light)}:${size}`;
  const prior = cache.get(key); if (prior) return prior;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const sw = image.naturalWidth / 2, sh = image.naturalHeight / 2;
  c.drawImage(image, index % 2 * sw, Math.floor(index / 2) * sh, sw, sh, 0, 0, size, size);
  if (kind === 'equipment') {
    c.globalCompositeOperation = 'source-atop';
    const lighting = c.createLinearGradient(light < 0 ? size : 0, 0, light < 0 ? 0 : size, 0);
    lighting.addColorStop(0, `rgba(5,10,18,${darkness * .85})`);
    lighting.addColorStop(1, `rgba(5,10,18,${.12 + darkness * .8})`);
    c.fillStyle = lighting; c.fillRect(0,0,size,size);
  }
  cache.set(key, canvas); if (cache.size > 16) cache.delete(cache.keys().next().value!);
  return canvas;
}
export function drawEquipment(ctx: CanvasRenderingContext2D, kind: Equipment, x: number, y: number, width: number, height: number, shade = 0, light = 1) {
  const image = tile('equipment', equipmentTiles[kind], shade, light, Math.max(width,height));
  if (!image) return false;
  ctx.drawImage(image, x, y, width, height); return true;
}
/** Draw only inside the caller's existing geometry clip. UV origin/scale are
 * tied to world position by each caller, so dirt does not swim with the camera. */
export function surfaceTexture(ctx: CanvasRenderingContext2D, material: SurfaceMaterial, bounds: {x:number;y:number;width:number;height:number}, repeat: number, originX: number, originY: number, strength = .5, vertical = 1) {
  const image = tile('terrain', terrainTiles[material], 0, 1, 512); if (!image) return;
  const pattern = ctx.createPattern(image, 'repeat'); if (!pattern) return;
  pattern.setTransform(new DOMMatrix([repeat / image.width,0,0,repeat * vertical / image.height,originX,originY]));
  ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = strength;
  ctx.fillStyle = pattern; ctx.fillRect(bounds.x,bounds.y,bounds.width,bounds.height); ctx.restore();
}
