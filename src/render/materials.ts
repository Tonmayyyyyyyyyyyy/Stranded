import equipmentUrl from '../assets/equipment-atlas.webp';
import terrainUrl from '../assets/terrain-atlas.webp';
import type { SurfaceLighting } from './lighting';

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
function tile(kind: 'equipment' | 'terrain', index: number, shade: number, light: number, pixels: number, lighting?: SurfaceLighting) {
  const image = source(kind); if (!image) return null;
  const darkness = Math.round(Math.max(0, Math.min(.95, shade)) * 16) / 16;
  const size = pixels > 256 ? 512 : 256;
  const tint = lighting?.keyColor.map(v => Math.round(v / 32) * 32);
  const key = `${kind}:${index}:${darkness}:${Math.sign(light)}:${size}:${tint?.join(',') ?? ''}`;
  const prior = cache.get(key); if (prior) { cache.delete(key); cache.set(key, prior); return prior; }
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const sw = image.naturalWidth / 2, sh = image.naturalHeight / 2;
  c.drawImage(image, index % 2 * sw, Math.floor(index / 2) * sh, sw, sh, 0, 0, size, size);
  if (kind === 'equipment') {
    c.globalCompositeOperation = 'source-atop';
    if (tint && lighting) {
      c.fillStyle = `rgba(${tint.join(',')},${Math.min(.18, lighting.direct * .18)})`; c.fillRect(0, 0, size, size);
    }
    const gradient = c.createLinearGradient(light < 0 ? size : 0, 0, light < 0 ? 0 : size, 0);
    gradient.addColorStop(0, `rgba(5,10,18,${darkness * .85})`);
    gradient.addColorStop(1, `rgba(5,10,18,${.12 + darkness * .8})`);
    c.fillStyle = gradient; c.fillRect(0,0,size,size);
  }
  cache.set(key, canvas); if (cache.size > 16) cache.delete(cache.keys().next().value!);
  return canvas;
}
export function drawEquipment(ctx: CanvasRenderingContext2D, kind: Equipment, x: number, y: number, width: number, height: number, shade = 0, light = 1, lighting?: SurfaceLighting) {
  const image = tile('equipment', equipmentTiles[kind], shade, light, Math.max(width,height), lighting);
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


/** Decorative micro/meso relief only, never a terrain height/occlusion map.
 * The scalar field is smooth and repeated in world coordinates; light changes
 * its normals rather than shifting the geology. Bounded with the atlas LRU. */
export function surfaceRelief(ctx: CanvasRenderingContext2D, bounds: {x:number;y:number;width:number;height:number}, repeat: number, originX: number, originY: number, lighting?: SurfaceLighting, strength = .25) {
  const lightX = Math.round((lighting?.screenX ?? -.5) * 4) / 4;
  const lightY = Math.round((lighting?.screenY ?? .6) * 4) / 4;
  const key = `relief:${lightX}:${lightY}`;
  let tile = cache.get(key);
  if (tile) { cache.delete(key); cache.set(key, tile); }
  if (!tile) {
    const size = 128;
    tile = document.createElement('canvas'); tile.width = tile.height = size;
    const c = tile.getContext('2d')!, image = c.createImageData(size,size);
    // Periodic multi-scale smooth field, with broad fractures over smaller
    // weathering. No random draw-time regeneration or new landscape boundary.
    const tau=Math.PI*2;
    const height = (x:number,y:number) => {
      const u=x+.055*Math.sin((x+y)*tau+1.1),v=y+.04*Math.cos((x*2-y)*tau+.3);
      return Math.sin((u*2+v)*tau+.7)*.35 + Math.sin((u*3-v*2)*tau+2.1)*.24 + Math.cos((u*5+v*3)*tau+1.3)*.15 + Math.sin((u*7-v*4)*tau+.4)*.08 + Math.cos((u*11+v*8)*tau+2.8)*.04 + Math.sin((u*17-v*13)*tau+.9)*.02;
    };
    for (let y=0;y<size;y++) for(let x=0;x<size;x++) {
      const u=x/size,v=y/size,step=1/size;
      const nx=(height(u-step,v)-height(u+step,v))*18,ny=(height(u,v-step)-height(u,v+step))*18;
      const illumination=(nx*lightX-ny*lightY+.65)/Math.sqrt(nx*nx+ny*ny+1);
      const grey=Math.max(35,Math.min(220,127+(illumination-.4)*230));
      const i=(y*size+x)*4;image.data[i]=image.data[i+1]=image.data[i+2]=grey;image.data[i+3]=255;
    }
    c.putImageData(image,0,0);cache.set(key,tile);if(cache.size>16)cache.delete(cache.keys().next().value!);
  }
  const pattern = ctx.createPattern(tile,'repeat'); if(!pattern)return;
  pattern.setTransform(new DOMMatrix([repeat/128,0,0,repeat/128,originX,originY]));
  ctx.save();ctx.globalCompositeOperation='soft-light';ctx.globalAlpha=strength*(lighting ? .2+.8*lighting.direct : 1);
  ctx.fillStyle=pattern;ctx.fillRect(bounds.x,bounds.y,bounds.width,bounds.height);ctx.restore();
}
