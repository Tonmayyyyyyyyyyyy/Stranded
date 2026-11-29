import { DEG } from './constants';
import type { Terrain } from './descent';
import { unitHash } from './rng';
import type { StarSystem } from './types';

export const REGION_LIMIT = 500_000;
export const STARTER_ICE_PURITY = .78;
export const LOCAL_LIMIT = 40_000;
export const REGION_WIDTH = 2 * REGION_LIMIT;

export type Ground = 'plain' | 'scree' | 'sand' | 'ledge' | 'ice';
export const GROUND: Record<Ground, { name: string; grip: number; rolling: number; speed: number; color: string }> = {
  plain: { name: 'Packed plain', grip: .82, rolling: 1, speed: 1, color: '#827358' },
  scree: { name: 'Boulder field', grip: .65, rolling: 1.28, speed: .65, color: '#665f62' },
  sand: { name: 'Loose sand', grip: .39, rolling: 1.63, speed: .65, color: '#ad8158' },
  ledge: { name: 'Rock shelves', grip: .66, rolling: 1.39, speed: .54, color: '#936f62' },
  ice: { name: 'Surface ice', grip: .22, rolling: 1.13, speed: .62, color: '#799fb6' },
};

export interface SurfaceLocation {
  id: string;
  label: string;
  x: number;
  kind: 'relay' | 'ridge' | 'ice' | 'survey' | 'salvage' | 'edge';
  description: string;
}
export const REGIONAL_SITES: readonly SurfaceLocation[] = [
  { id: 'west-scarp', label: 'Basalt Escarpment', x: -REGION_LIMIT, kind: 'edge', description: 'A sheer basalt face closes the surveyed route.' },
  { id: 'halcyon-remains', label: 'Halcyon Debris Field', x: -383_000, kind: 'salvage', description: 'Intermittent metal returns near a distant Halcyon survey marker.' },
  { id: 'west-relay', label: 'West Basin Relay', x: -198_000, kind: 'relay', description: 'A mapped solar charging point on level ground.' },
  { id: 'blue-dusk', label: 'Blue Dusk Ridge', x: -27_000, kind: 'ridge', description: 'An open observing platform above the basin haze.' },
  { id: 'east-relay', label: 'Terminator Relay', x: 46_000, kind: 'relay', description: 'A solar charging point beyond the landing basin.' },
  { id: 'sweep', label: 'Meridian Survey Cairn', x: 94_000, kind: 'survey', description: 'Compare the local horizon and celestial pole with the camp sky.' },
  { id: 'high-plateau', label: 'Glass Plateau', x: 187_000, kind: 'ridge', description: 'A high platform with a clear horizon and a solar charging point.' },
  { id: 'outer-ice', label: 'White Basin', x: 326_000, kind: 'ice', description: 'Buried ice signatures in a broad, sheltered basin.' },
  { id: 'east-rift', label: 'East Rift', x: REGION_LIMIT, kind: 'edge', description: 'The surveyed ground ends at a wide, fractured rift.' },
];
export const SURFACE_EDGE_BUFFER = 120;
export const minSurfaceX = -REGION_LIMIT + SURFACE_EDGE_BUFFER;
export const maxSurfaceX = REGION_LIMIT - SURFACE_EDGE_BUFFER;
export const clampSurface = (x: number) => Math.max(minSurfaceX, Math.min(maxSurfaceX, x));

function smooth(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function starterTrack(terrain: Terrain) {
  const plain = terrain.features.find(feature => feature.kind === 'flat');
  const ice = terrain.features.find(feature => feature.kind === 'ice');
  if (!plain || !ice) return null;
  const [from, to] = [(plain.x0 + plain.x1) / 2, (ice.x0 + ice.x1) / 2].sort((a, b) => a - b);
  return { from, to };
}

/** Preserve the landing basin, then blend out into broad geology at regional scale. */
export function regionalTerrain(original: Terrain, seed: number): Terrain {
  const phase = unitHash(seed, 0x349) * Math.PI * 2;
  const track = starterTrack(original);
  const trackStart = track ? original.height(track.from) : 0;
  const trackEnd = track ? original.height(track.to) : 0;
  function height(x: number) {
    if (track) {
      const edge = Math.max(0, track.from - x, x - track.to);
      if (edge < 650) {
        const along = smooth((x - track.from) / (track.to - track.from));
        const grade = trackStart + (trackEnd - trackStart) * along;
        const shoulder = smooth(edge / 650);
        return grade + (original.height(x) - grade) * shoulder;
      }
    }
    if (Math.abs(x) < LOCAL_LIMIT - 3000 && Math.abs(x + 27_000) > 3700) return original.height(x);
    const ax = Math.abs(x);
    const westWall = x < 0 ? 0 : 1500;
    const wall = (Math.abs(x) < REGION_LIMIT - 150 ? 0 : smooth((ax - REGION_LIMIT + 150) / 450)) * (4000 - westWall);
    const rim = x < 0 ? wall : -wall;
    const ridge = 1380 * Math.exp(-(((x + 27_000) / 3300) ** 2)) + 2250 * Math.exp(-(((x - 187_000) / 23_000) ** 2));
    if (ax < LOCAL_LIMIT - 3000) return original.height(x) + ridge * smooth((3700 - Math.abs(x + 27_000)) / 1000);
    const outer = 350 * Math.sin(x / 36_000 + phase) + 90 * Math.sin(x / 7800 + phase) + ridge;
    const fine = 4 * Math.sin(x / 33 + phase) + 7 * Math.sin(x / 180);
    const stationDistance = REGIONAL_SITES.reduce((distance, site) =>
      site.kind === 'edge' ? distance : Math.min(distance, Math.abs(x - site.x)), Infinity);
    const regionalRoughness = smooth((stationDistance - 900) / 900);
    const w = smooth((ax - LOCAL_LIMIT + 3000) / 8000);
    return (1 - w) * original.height(x) + w * (outer + fine * regionalRoughness) + rim;
  }
  return { ...original, height, starterTrack: track ?? undefined };
}

export interface IceDeposit {
  id: string;
  x: number;
  width: number;
  depth: number;
  purity: number;
  loads: number;
  exposed: boolean;
}

const regionalIceCenters = [-17_500, 14_500, 67_500, -108_000, 211_000, 326_000, -359_000];
const exposedRegionalSeams = [2, 6];
const shiftedIceCenter = (seed: number, i: number) => regionalIceCenters[i - 1] + (unitHash(seed, i, 201) - .5) * 2200;
const iceWidth = (seed: number, i: number) => 900 + unitHash(seed, i, 202) * 1500;

export function iceDeposits(seed: number, originalIce: { x0: number; x1: number }): IceDeposit[] {
  const center = (originalIce.x0 + originalIce.x1) / 2;
  return Array.from({ length: regionalIceCenters.length + 1 }, (_, i) => ({
    id: i === 0 ? 'starter' : `ice-${i}`,
    x: i === 0 ? center : shiftedIceCenter(seed, i),
    width: i === 0 ? Math.max(1000, originalIce.x1 - originalIce.x0) : iceWidth(seed, i),
    depth: i === 0 ? .07 : exposedRegionalSeams.includes(i) ? 0 : .16 + unitHash(seed, i, 203) * 1.84,
    purity: i === 0 ? STARTER_ICE_PURITY : .20 + unitHash(seed, i, 204) * .70,
    loads: i === 0 ? 36 : 4 + Math.floor(unitHash(seed, i, 205) * 77),
    exposed: i === 0 || exposedRegionalSeams.includes(i),
  }));
}

export function groundAt(seed: number, x: number, terrain: Terrain): Ground {
  if (terrain.features.some(f => f.kind === 'ice' && x >= f.x0 && x <= f.x1)) return 'ice';
  if (exposedRegionalSeams.some(i => Math.abs(x - regionalIceCenters[i - 1]) < 2300 && Math.abs(x - shiftedIceCenter(seed, i)) <= iceWidth(seed, i) / 2)) return 'ice';
  if (terrain.starterTrack && x >= terrain.starterTrack.from && x <= terrain.starterTrack.to) return 'plain';
  if (terrain.features.some(f => f.kind === 'flat' && x >= f.x0 && x <= f.x1)) return 'plain';
  if (Math.abs(x) > REGION_LIMIT - 3600) return 'ledge';
  if (Math.abs(x) > LOCAL_LIMIT && REGIONAL_SITES.some(site => site.kind !== 'edge' && Math.abs(x - site.x) < 1000)) return 'plain';
  const segment = Math.floor((x + REGION_LIMIT) / 2800);
  const selector = unitHash(seed, segment, 0x73);
  return selector < .34 ? 'plain' : selector < .57 ? 'sand' : selector < .77 ? 'scree' : selector < .92 ? 'ledge' : 'plain';
}

export function groundGrade(terrain: Terrain, x: number) {
  return Math.atan((terrain.height(x + 1.5) - terrain.height(x - 1.5)) / 3);
}

/** The mapped transect follows the meridian through the landed region. */
export function coordinateAt(sys: StarSystem, campX: number, x: number) {
  return { ...sys.site, lat: Math.max(-89 * DEG, Math.min(89 * DEG, sys.site.lat + (x - campX) / sys.home.radius)) };
}
