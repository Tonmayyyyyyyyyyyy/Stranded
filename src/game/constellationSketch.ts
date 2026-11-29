import type { ObservationSite } from '../engine/flightSites';
import type { SkyLight } from './skyObservation';

export interface SketchStar { catalogId?: number; x: number; y: number; tint: SkyLight['tint'] }
export type SketchLink = [number, number];
export interface SketchField { seed?: number; chapter?: number; observer?: ObservationSite; at: number; view: string; stars: SketchStar[] }
export interface ConstellationSketch extends SketchField {
  id: string;
  name: string;
  favorite?: boolean;
  links: SketchLink[];
}

export const SKETCH_LIMIT = 32;

export function sketchStars(lights: SkyLight[], width: number, height: number): SketchStar[] {
  return lights.filter(light => light.ref.kind === 'catalog' && light.x >= 0 && light.x <= width && light.y >= 0 && light.y <= height)
    .slice(0, 24).map(light => ({ catalogId: light.ref.kind==='catalog'?light.ref.i:undefined, x: light.x / width, y: light.y / height, tint: light.tint }));
}

export function connectStars(links: SketchLink[], first: number, second: number, count: number): SketchLink[] {
  if (![first, second].every(index => Number.isInteger(index) && index >= 0 && index < count) || first === second) return links;
  const a = Math.min(first, second), b = Math.max(first, second);
  return links.some(([x, y]) => x === a && y === b) ? links : [...links, [a, b]];
}

export const sketchTint=(tint:string)=>tint==='warm tint'?'#efd2a4':tint==='cool tint'?'#a9cee9':'#ece8d7';
/** A named pattern exists in the current field only if every linked catalog
 * star is visible in this system. Legacy images are never assigned fake IDs. */
export function observedSketch(sketch:ConstellationSketch,lights:SkyLight[],seed:number,chapter:number,width:number,height:number):SketchField|null {
 if(sketch.seed!==seed||sketch.chapter!==chapter||!sketch.links.length)return null;
 const byId=new Map(lights.filter(l=>l.ref.kind==='catalog').map(l=>[l.ref.kind==='catalog'?l.ref.i:-1,l]));
 const required=[...new Set(sketch.links.flat())];
 if(!required.every(i=>sketch.stars[i]?.catalogId!==undefined&&byId.has(sketch.stars[i].catalogId!)))return null;
 return {...sketch,stars:sketch.stars.map(star=>{const live=byId.get(star.catalogId??-1);return live?{...star,x:live.x/width,y:live.y/height}:{...star,x:-1,y:-1};})};
}
