import { drawEquipment } from './materials';
import kestrelUrl from '../assets/kestrel-sprites.webp';
import { personalColors } from './personalColors';
import type { SurfaceLighting } from './lighting';
// The ship: a lander-starship drawn in vector, shared by the prologue, the
// landings and the camp. Nose up at angle 0; `size` is roughly its height.

export interface ShipLook {
  /** Local scene light; does not change flight dynamics. */
  lighting?: SurfaceLighting;
  /** Local modeled gas density; used as a pressure proxy for plume expansion. */
  ambientDensity?: number;
  /** Main engine, 0..1. */
  thrust?: number;
  /** Attitude thrusters: −1 turning left, +1 turning right. */
  rcs?: number;
  /** Heat-shield temperature 0..1 (entry). */
  heat?: number;
  /** Heat shield still attached. */
  shield?: boolean;
  /** Landing legs deployed, 0..1. */
  legs?: number;
  /** Light from the left (+1) or the right (−1). */
  light?: number;
  /** Cabin and nav lights on. */
  lights?: boolean;
  /** Darkening for dim light (dusk, night), 0..1. */
  shade?: number;
  now: number;
}

// The Kestrel, rendered from the same 3D model the prologue flies (scripts/kestrel/bakeSprites.ts).
// Atlas: 3 × 2 cells of 384 × 576 px: landed, flight, shield; top row lit from the left.
const CELL_W = 384, CELL_H = 576;
const SPRITE = { nose: 11.1, feet: 564.9, bell: 545.1, shield: 496.8, navX: 145.1, navY: 442.5, band: 255 };
// Same proportions as the old drawing: nose at −0.66 s, landing feet at 0.525 s.
const K = (0.525 + 0.66) / (SPRITE.feet - SPRITE.nose);
const localY = (px: number) => -0.66 + (px - SPRITE.nose) * K;
let kestrel: HTMLImageElement | undefined;
const spriteCache = new Map<string, HTMLCanvasElement>();
function kestrelSprite(variant: 0 | 1 | 2, light: number, shade: number, tint?: number[], direct = 0) {
  if (typeof Image === 'undefined') return null;
  if (!kestrel) {
    kestrel = new Image(); kestrel.decoding = 'async';
    kestrel.onload = () => window.dispatchEvent(new Event('stranded-art-ready'));
    kestrel.src = kestrelUrl;
  }
  if (!kestrel.complete || !kestrel.naturalWidth) return null;
  const dark = Math.round(Math.max(0, Math.min(.95, shade)) * 16) / 16;
  const tq = tint?.map(v => Math.round(v / 32) * 32);
  const key = `${variant}:${light < 0 ? 'R' : 'L'}:${dark}:${tq?.join(',') ?? ''}`;
  const prior = spriteCache.get(key); if (prior) { spriteCache.delete(key); spriteCache.set(key, prior); return prior; }
  const canvas = document.createElement('canvas'); canvas.width = CELL_W; canvas.height = CELL_H;
  const c = canvas.getContext('2d')!;
  c.drawImage(kestrel, variant * CELL_W, (light < 0 ? 1 : 0) * CELL_H, CELL_W, CELL_H, 0, 0, CELL_W, CELL_H);
  c.globalCompositeOperation = 'source-atop';
  if (tq) { c.fillStyle = `rgba(${tq.join(',')},${Math.min(.18, direct * .18)})`; c.fillRect(0, 0, CELL_W, CELL_H); }
  // Dim light darkens the hull, a little more on the side away from the light.
  const g = c.createLinearGradient(light < 0 ? CELL_W : 0, 0, light < 0 ? 0 : CELL_W, 0);
  g.addColorStop(0, `rgba(5,10,18,${dark * .8})`); g.addColorStop(1, `rgba(5,10,18,${.08 + dark * .85})`);
  c.fillStyle = g; c.fillRect(0, 0, CELL_W, CELL_H);
  spriteCache.set(key, canvas); if (spriteCache.size > 12) spriteCache.delete(spriteCache.keys().next().value!);
  return canvas;
}

/** Draws the rendered Kestrel; returns false (old vector drawing) until the art has loaded. */
function drawKestrel(ctx: CanvasRenderingContext2D, s: number, o: ShipLook, light: number, shade: number, lit: boolean): boolean {
  const legs = o.legs ?? 0, shield = o.shield ?? true;
  const variant = shield ? 2 : legs > 0.5 ? 0 : 1;
  const image = kestrelSprite(variant, light, shade, o.lighting?.keyColor, o.lighting?.direct ?? 0);
  if (!image) return false;
  const t = o.now, thr = o.thrust ?? 0;
  if (thr > 0 && !shield) { ctx.save(); ctx.translate(0, (localY(SPRITE.bell) - 0.38) * s); plume(ctx, s, thr, t, o.ambientDensity ?? 0); ctx.restore(); }
  ctx.drawImage(image, -CELL_W / 2 * K * s, localY(0) * s, CELL_W * K * s, CELL_H * K * s);
  // The navigator's paint: a thin band across the lower hull.
  ctx.fillStyle = personalColors.accent; ctx.globalAlpha = .55;
  ctx.fillRect(-0.15 * s, localY(SPRITE.band) * s, 0.3 * s, Math.max(1, 0.009 * s)); ctx.globalAlpha = 1;
  if (shield) {
    const heat = Math.max(0, Math.min(1, o.heat ?? 0));
    if (heat > 0.05) {
      const y = localY(SPRITE.shield) * s, g = ctx.createRadialGradient(0, y, 0, 0, y, 0.6 * s);
      g.addColorStop(0, `rgba(255,200,120,${0.6 * heat})`); g.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = g; ctx.fillRect(-0.6 * s, y - 0.3 * s, 1.2 * s, 0.7 * s);
    }
  }
  const rcs = o.rcs ?? 0;
  if (Math.abs(rcs) > 0.1) {
    const side = rcs > 0 ? -1 : 1;
    for (let i = 0; i < 3; i++) {
      const r = (0.04 + 0.03 * i + 0.01 * (1 + Math.sin(t / 71 + i * 2.3))) * s;
      ctx.fillStyle = `rgba(230,240,255,${0.5 - i * 0.14})`;
      ctx.beginPath(); ctx.arc(side * (0.2 + 0.08 * i) * s, -0.5 * s, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (lit) {
    const blink = Math.sin(t / 260) > 0.2 ? 1 : 0.25, nx = SPRITE.navX * K * s, ny = localY(SPRITE.navY) * s;
    glowDot(ctx, -nx, ny, Math.max(1.2, 0.022 * s), [255, 70, 80], blink);
    glowDot(ctx, nx, ny, Math.max(1.2, 0.022 * s), [80, 255, 140], blink);
    glowDot(ctx, 0, localY(SPRITE.nose) * s, Math.max(1.2, 0.02 * s), [255, 255, 255], Math.sin(t / 700) > 0.85 ? 1 : 0);
  }
  return true;
}

export function drawStarship(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, size: number, o: ShipLook) {
  const s = size;
  const t = o.now;
  const light = o.light ?? (o.lighting ? -Math.sign(o.lighting.screenX || 1) : 1);
  const shade = o.shade ?? o.lighting?.shade ?? 0;
  const lit = o.lights ?? true;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  if (drawKestrel(ctx, s, o, light, shade, lit)) { ctx.restore(); return; }

  // Engine plume (drawn first, behind the hull).
  const thr = o.thrust ?? 0;
  if (thr > 0) plume(ctx, s, thr, t, o.ambientDensity ?? 0);

  // Articulated outriggers share the hull's light: cylinders, pivots, foot plates.
  const legs = o.legs ?? 0;
  if (legs > 0) {
    for (const side of [-1, 1]) {
      const a = (0.15 + 0.5 * legs) * side;
      const hx = side * .26*s, hy = .1*s;
      const fx = hx + Math.sin(a)*.5*s, fy = hy + Math.cos(a)*.5*s*(.55+.45*legs);
      metalLink(ctx,hx,hy,fx,fy,.035*s,light,shade);
      metalLink(ctx,hx*.6,.3*s,(hx+fx)/2,(hy+fy)/2,.024*s,light,shade);
      // Exposed hydraulic piston and sealed collar.
      metalLink(ctx,hx+(fx-hx)*.1,hy+(fy-hy)*.1,hx+(fx-hx)*.42,hy+(fy-hy)*.42,.055*s,light,shade);
      for (const [px,py] of [[hx,hy],[(hx+fx)/2,(hy+fy)/2],[fx,fy]]) {
        const hub=ctx.createRadialGradient(px-.006*s*light,py-.006*s,.001*s,px,py,.026*s);
        hub.addColorStop(0,shadeHex('#d5d9dc',shade));hub.addColorStop(.6,shadeHex('#59636b',shade));hub.addColorStop(1,'#222a30');
        ctx.fillStyle=hub;ctx.beginPath();ctx.arc(px,py,.026*s,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#263039';ctx.beginPath();ctx.arc(px,py,.007*s,0,Math.PI*2);ctx.fill();
      }
      const pad=ctx.createLinearGradient(fx-.075*s,fy-.025*s,fx+.075*s,fy+.025*s);
      pad.addColorStop(0,shadeHex('#919b9d',shade));pad.addColorStop(.5,shadeHex('#566166',shade));pad.addColorStop(1,'#20282d');
      ctx.fillStyle=pad;ctx.strokeStyle='#263137';ctx.lineWidth=Math.max(.6,s*.006);
      ctx.beginPath();ctx.ellipse(fx,fy,.075*s,.025*s,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.strokeStyle=shadeHex('#b3babc',shade);ctx.beginPath();ctx.ellipse(fx,fy-.005*s,.058*s,.01*s,0,Math.PI,Math.PI*2);ctx.stroke();
    }
  }

  // Side fins.
  for (const side of [-1, 1]) {
    const fin=ctx.createLinearGradient(side*.24*s,-.02*s,side*.44*s,.34*s);
    fin.addColorStop(0,shadeHex(side*light>0?'#aeb7bf':'#5b6570',shade));
    fin.addColorStop(.48,shadeHex('#56616d',shade));fin.addColorStop(1,shadeHex('#29333f',shade));
    ctx.fillStyle=fin;
    ctx.beginPath();
    ctx.moveTo(side * 0.24 * s, -0.02 * s);
    ctx.lineTo(side * 0.43 * s, 0.22 * s);
    ctx.lineTo(side * 0.44 * s, 0.34 * s);
    ctx.lineTo(side * 0.27 * s, 0.24 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle=shadeHex('#8996a1',shade);ctx.lineWidth=Math.max(.6,s*.007);ctx.stroke();
    ctx.strokeStyle='rgba(14,20,28,.7)';ctx.beginPath();ctx.moveTo(side*.29*s,.07*s);ctx.lineTo(side*.4*s,.27*s);ctx.stroke();
  }

  const detailed = drawEquipment(ctx, 'ship', -.5 * s, -.66 * s, s, s, shade, light, o.lighting);
  if (!detailed) {
  // Hull: a tapered body with a rounded nose, lit from one side.
  const hull = new Path2D();
  hull.moveTo(0, -0.66 * s);
  hull.bezierCurveTo(0.13 * s, -0.64 * s, 0.2 * s, -0.48 * s, 0.24 * s, -0.24 * s);
  hull.lineTo(0.31 * s, 0.22 * s);
  hull.lineTo(0.33 * s, 0.3 * s);
  hull.lineTo(-0.33 * s, 0.3 * s);
  hull.lineTo(-0.31 * s, 0.22 * s);
  hull.lineTo(-0.24 * s, -0.24 * s);
  hull.bezierCurveTo(-0.2 * s, -0.48 * s, -0.13 * s, -0.64 * s, 0, -0.66 * s);
  hull.closePath();
  const hg = ctx.createLinearGradient(-0.33 * s * light, 0, 0.33 * s * light, 0);
  hg.addColorStop(0, '#f2f4f8');
  hg.addColorStop(0.45, '#c3c9d4');
  hg.addColorStop(1, '#5f6776');
  ctx.fillStyle = hg;
  ctx.fill(hull);
  ctx.strokeStyle = 'rgba(30,34,44,0.7)';
  ctx.lineWidth = Math.max(0.8, s * 0.012);
  ctx.stroke(hull);

  ctx.save();
  ctx.clip(hull);
  // Panel seams.
  ctx.strokeStyle = 'rgba(40,46,58,0.35)';
  ctx.lineWidth = Math.max(0.6, s * 0.008);
  ctx.beginPath();
  for (const yy of [-0.42, -0.08, 0.14]) {
    ctx.moveTo(-0.4 * s, yy * s);
    ctx.lineTo(0.4 * s, yy * s);
  }
  ctx.moveTo(0, -0.42 * s);
  ctx.lineTo(0, -0.08 * s);
  ctx.stroke();
  // Service band with hazard chevrons.
  ctx.fillStyle = '#272c36';
  ctx.fillRect(-0.4 * s, 0.02 * s, 0.8 * s, 0.07 * s);
  ctx.fillStyle = '#ffb547';
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 0.07 * s, 0.02 * s);
    ctx.lineTo(i * 0.07 * s + 0.03 * s, 0.02 * s);
    ctx.lineTo(i * 0.07 * s + 0.0 * s, 0.09 * s);
    ctx.lineTo(i * 0.07 * s - 0.03 * s, 0.09 * s);
    ctx.closePath();
    ctx.fill();
  }
  // Nose cap.
  ctx.fillStyle = 'rgba(40,46,58,0.55)';
  ctx.beginPath();
  ctx.ellipse(0, -0.62 * s, 0.1 * s, 0.06 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shading on the dark side.
  const sh = ctx.createLinearGradient(0, -0.66 * s, 0, 0.3 * s);
  sh.addColorStop(0, 'rgba(255,255,255,0.12)');
  sh.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = sh;
  ctx.fillRect(-0.4 * s, -0.7 * s, 0.8 * s, 1.0 * s);
  // Dim light: the whole hull darkens (the lights still shine).
  if (shade) {
    ctx.fillStyle = `rgba(8,10,18,${Math.min(0.92,shade)})`;
    ctx.fillRect(-0.4 * s, -0.7 * s, 0.8 * s, 1.1 * s);
  }
  ctx.restore();

  // Cabin windows.
  for (const wx of [-0.09, 0, 0.09]) {
    ctx.fillStyle = lit ? '#8fe0ff' : '#2b3a4a';
    ctx.beginPath();
    ctx.ellipse(wx * s, -0.3 * s, 0.032 * s, 0.022 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      const wg = ctx.createRadialGradient(wx * s, -0.3 * s, 0, wx * s, -0.3 * s, 0.09 * s);
      wg.addColorStop(0, 'rgba(140,220,255,0.35)');
      wg.addColorStop(1, 'rgba(140,220,255,0)');
      ctx.fillStyle = wg;
      ctx.fillRect(wx * s - 0.09 * s, -0.39 * s, 0.18 * s, 0.18 * s);
    }
  }
  // Registry stripe.
  ctx.fillStyle = personalColors.accent;
  ctx.fillRect(-0.2 * s, -0.17 * s, 0.4 * s, 0.018 * s);

  } else {
    // A small registry panel retains the navigator's chosen livery.
    ctx.fillStyle = personalColors.accent; ctx.globalAlpha = .65;
    ctx.fillRect(-.18*s, .2*s, .12*s, .008*s); ctx.globalAlpha = 1;
  }

  // Heat shield, glowing when hot.
  if (o.shield ?? true) {
    const heat = Math.max(0, Math.min(1, o.heat ?? 0));
    const sg = ctx.createLinearGradient(0, 0.29 * s, 0, 0.4 * s);
    sg.addColorStop(0, shadeHex(mixHex('#6b4a35', '#ffd9a0', heat), shade));
    sg.addColorStop(1, shadeHex(mixHex('#3d2a1f', '#ff7a3a', heat), shade));
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(-0.36 * s, 0.29 * s);
    ctx.lineTo(0.36 * s, 0.29 * s);
    ctx.quadraticCurveTo(0, 0.46 * s, -0.36 * s, 0.29 * s);
    ctx.fill();
    ctx.save();ctx.clip();
    ctx.strokeStyle=`rgba(26,20,17,${.55*(1-heat*.5)})`;ctx.lineWidth=Math.max(.5,s*.005);
    for(let row=0;row<4;row++)for(let col=-5;col<6;col++){
      const tx=(col+(row%2)*.5)*s*.075,ty=(.3+row*.04)*s;
      ctx.strokeRect(tx,ty,s*.075,s*.04);
    }
    ctx.restore();
    ctx.strokeStyle=shadeHex('#8b7762',shade);ctx.lineWidth=Math.max(.7,s*.009);ctx.beginPath();ctx.moveTo(-.35*s,.294*s);ctx.lineTo(.35*s,.294*s);ctx.stroke();
    if (heat > 0.05) {
      const hg2 = ctx.createRadialGradient(0, 0.4 * s, 0, 0, 0.4 * s, 0.6 * s);
      hg2.addColorStop(0, `rgba(255,200,120,${0.55 * heat})`);
      hg2.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = hg2;
      ctx.fillRect(-0.6 * s, 0.1 * s, 1.2 * s, 0.7 * s);
    }
  } else {
    // Engine bell under the hull.
    const bg = ctx.createLinearGradient(-0.12 * s, 0, 0.12 * s, 0);
    bg.addColorStop(0, '#5a606b');
    bg.addColorStop(0.5, '#2b2f37');
    bg.addColorStop(1, '#16191e');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-0.08 * s, 0.3 * s);
    ctx.lineTo(0.08 * s, 0.3 * s);
    ctx.lineTo(0.14 * s, 0.42 * s);
    ctx.lineTo(-0.14 * s, 0.42 * s);
    ctx.closePath();
    ctx.fill();
    if (thr > 0) {
      ctx.fillStyle = `rgba(255,190,110,${0.6 * thr})`;
      ctx.beginPath();
      ctx.ellipse(0, 0.42 * s, 0.13 * s, 0.03 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Attitude-thruster puffs at the nose.
  const rcs = o.rcs ?? 0;
  if (Math.abs(rcs) > 0.1) {
    const side = rcs > 0 ? -1 : 1;
    for (let i = 0; i < 3; i++) {
      const r = (0.04 + 0.03 * i + 0.01 * (1 + Math.sin(t / 71 + i * 2.3))) * s;
      ctx.fillStyle = `rgba(230,240,255,${0.5 - i * 0.14})`;
      ctx.beginPath();
      ctx.arc(side * (0.24 + 0.08 * i) * s, -0.44 * s, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Navigation lights.
  if (lit) {
    const blink = Math.sin(t / 260) > 0.2 ? 1 : 0.25;
    glowDot(ctx, -0.44 * s, 0.33 * s, Math.max(1.2, 0.025 * s), [255, 70, 80], blink);
    glowDot(ctx, 0.44 * s, 0.33 * s, Math.max(1.2, 0.025 * s), [80, 255, 140], blink);
    glowDot(ctx, 0, -0.66 * s, Math.max(1.2, 0.02 * s), [255, 255, 255], Math.sin(t / 700) > 0.85 ? 1 : 0);
  }
  ctx.restore();
}

function plume(ctx: CanvasRenderingContext2D, s: number, thr: number, t: number, density: number) {
  const confined = Math.max(0, Math.min(1, density / .5));
  const spread = 1 + (1-confined)*2.5;
  const len = s * (0.9 + 0.7 * thr) * (0.92 + 0.08 * Math.sin(t / 23) + 0.03 * Math.sin(t / 47 + .8));
  const y0 = 0.38 * s;
  const w0 = 0.13 * s;
  // Outer flame.
  const og = ctx.createLinearGradient(0, y0, 0, y0 + len);
  og.addColorStop(0, `rgba(255,170,80,${0.85 * thr})`);
  og.addColorStop(0.5, `rgba(255,110,50,${0.45 * thr})`);
  og.addColorStop(1, 'rgba(255,70,40,0)');
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.moveTo(-w0, y0);
  ctx.quadraticCurveTo(-w0 * 1.6 * spread, y0 + len * 0.45, 0, y0 + len);
  ctx.quadraticCurveTo(w0 * 1.6 * spread, y0 + len * 0.45, w0, y0);
  ctx.closePath();
  ctx.fill();
  // Hot core.
  const cg = ctx.createLinearGradient(0, y0, 0, y0 + len * 0.6);
  cg.addColorStop(0, `rgba(255,255,240,${thr})`);
  cg.addColorStop(1, 'rgba(180,220,255,0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(-w0 * 0.55, y0);
  ctx.quadraticCurveTo(-w0 * 0.7, y0 + len * 0.3, 0, y0 + len * 0.6);
  ctx.quadraticCurveTo(w0 * 0.7, y0 + len * 0.3, w0 * 0.55, y0);
  ctx.closePath();
  ctx.fill();
  // Shock diamonds.
  for (let i = 1; confined > .2 && i <= 3; i++) {
    const yy = y0 + len * 0.13 * i;
    ctx.fillStyle = `rgba(255,255,255,${(0.5 - i * 0.12) * thr * confined})`;
    ctx.beginPath();
    ctx.ellipse(0, yy, w0 * (0.45 - i * 0.08), len * 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function glowDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: [number, number, number], a: number) {
  if (a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
  g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${0.9 * a})`);
  g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
  ctx.fill();
}

function shadeHex(c: string, k: number) {
  if (!k) return c;
  const v = c.startsWith('rgb') ? c.slice(4, -1).split(',').map(Number) : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  return `rgb(${v.map((x) => Math.round(x * (1 - 0.9 * Math.min(1, k)))).join(',')})`;
}

function mixHex(a: string, b: string, f: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a);
  const B = p(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * f)).join(',')})`;
}

/** Light runs across a structural member rather than painting a flat stick. */
function metalLink(ctx:CanvasRenderingContext2D,x1:number,y1:number,x2:number,y2:number,width:number,light:number,shade:number){
  const length=Math.hypot(x2-x1,y2-y1)||1, nx=-(y2-y1)/length,ny=(x2-x1)/length;
  const g=ctx.createLinearGradient(x1+nx*width*light,y1+ny*width*light,x1-nx*width*light,y1-ny*width*light);
  g.addColorStop(0,shadeHex('#c2cbd0',shade));g.addColorStop(.38,shadeHex('#89949c',shade));g.addColorStop(.65,shadeHex('#59656e',shade));g.addColorStop(1,'#252e36');
  ctx.lineCap='round';ctx.strokeStyle='#202a32';ctx.lineWidth=Math.max(1,width+1);ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  ctx.strokeStyle=g;ctx.lineWidth=Math.max(.8,width);ctx.stroke();
}
