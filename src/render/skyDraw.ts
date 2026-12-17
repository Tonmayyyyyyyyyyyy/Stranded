// Draws the wide-angle sky: atmosphere, stars, the star, the blue planet and
// the landscape. Designed to stay cheap enough for phones at 60 fps.

import type { AuroraRibbon } from '../engine/aurora';
import { drawAurora } from './aurora';
import type { MeteorTrail } from '../engine/meteors';
import { drawMeteorTrails } from './meteorTrails';
import { DEG } from '../engine/constants';
import type { CatalogStar } from '../engine/sky';
import { css, limitingMag, mix, worldSkyColors, type RGB } from './color';
import { dirFromAltAz, makeProjector, type Camera, type Projector } from './projection';
import type { Scene } from './scene';
import type { Landscape } from './terrain';
import { surfaceRelief, surfaceTexture } from './materials';
import type { SurfaceLighting } from './lighting';

export interface SkyOptions {
  realTime: number; // ms, drives twinkle (atmospheric, not game time)
  lighting?: SurfaceLighting;
  starColor: RGB; // colour of the system's star
  starAngularRadius: number;
  showGround?: boolean;
  /** Draws the air itself (the desert sky); returning false falls back to the plain gradient. */
  drawAir?: (P: Projector, sunAltDeg: number) => { sun: RGB } | false;
  /** Draws the land itself (camp); returning false falls back to the plain ridges. */
  drawGround?: (P: Projector, look: { ground: RGB; horizon: RGB; zenith: RGB }, sunAltDeg: number, lighting?: SurfaceLighting) => boolean;
  showEcliptic?: boolean;
  eclipticDirs?: [number, number, number][];
  highlightTarget?: boolean;
  targetColor?: RGB;
  targetMagnitude?: number;
  /** Martian sky colours (chapter 9). */
  mars?: boolean;
  dpr: number;
  reduceFlicker?: boolean;
  meteors?: readonly MeteorTrail[];
  aurora?: readonly AuroraRibbon[];
}

export function drawSky(ctx: CanvasRenderingContext2D, cam: Camera, scene: Scene, catalog: CatalogStar[], land: Landscape | null, o: SkyOptions): Projector {
  const P = makeProjector(cam);
  const { w, h } = cam;
  const sunAlt = scene.sunAltDeg;
  const col = worldSkyColors(sunAlt, o.mars, o.lighting?.keyColor ?? o.starColor);

  const air = o.drawAir?.(P, sunAlt) || null;
  // Atmosphere: vertical gradient keyed to projected altitudes.
  if (!air) {
  const yH = P.project(dirFromAltAz(0, cam.az))?.y ?? h;
  const yZ = P.project(dirFromAltAz(Math.min(cam.alt + cam.fov * 0.6, 89 * DEG), cam.az))?.y ?? 0;
  const g = ctx.createLinearGradient(0, Math.min(yZ, yH - 1), 0, yH);
  g.addColorStop(0, css(col.zenith));
  g.addColorStop(0.75, css(mix(col.zenith, col.horizon, 0.55)));
  g.addColorStop(1, css(col.horizon));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  }

  // Glow around the star (also lights the horizon during twilight).
  const sp = P.project(scene.sun);
  if (!air && sp && sunAlt > -18) {
    const strength = Math.max(0, Math.min(1, (sunAlt + 18) / 24));
    const rad = P.scale * (sunAlt > 0 ? 0.6 : 0.9);
    const glow = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, rad);
    const warm: RGB = sunAlt > 8 ? [255, 250, 235] : [255, 190, 130];
    glow.addColorStop(0, css(warm, 0.55 * strength));
    glow.addColorStop(0.25, css(warm, 0.18 * strength));
    glow.addColorStop(1, css(warm, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }

  if (o.aurora?.length) drawAurora(ctx, P, cam, o.aurora, o.dpr);

  // Milky Way: faint, only under a properly dark sky.
  const lim = limitingMag(sunAlt);
  if (!air && lim > 4.5) {
    const a0 = Math.min(1, (lim - 4.5) / 1.9) * 0.16;
    const m = scene.milky;
    const sz = Math.max(1, o.dpr * Math.min(2.2, P.scale / 700));
    ctx.fillStyle = 'rgb(200,210,255)';
    const p = { x: 0, y: 0 };
    for (let i = 0; i < m.length; i += 4) {
      if (m[i + 2] < 0) continue;
      if (!P.projectXYZ(m[i], m[i + 1], m[i + 2], p) || p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
      ctx.globalAlpha = a0 * m[i + 3];
      ctx.fillRect(p.x, p.y, sz * 1.6, sz * 1.6);
    }
    ctx.globalAlpha = 1;
  }

  // Background stars.
  if (lim > -1) {
    const tw = o.realTime / 1000;
    const s = scene.stars;
    const p = { x: 0, y: 0 };
    const sizeK = o.dpr * Math.min(1.6, Math.max(0.7, P.scale / 900));
    for (let i = 0; i < catalog.length; i++) {
      const st = catalog[i];
      if (st.mag > lim) continue;
      const up = s[i * 3 + 2];
      if (up < -0.05) continue;
      if (!P.projectXYZ(s[i * 3], s[i * 3 + 1], up, p) || p.x < -4 || p.y < -4 || p.x > w + 4 || p.y > h + 4) continue;
      // Scintillation grows near the horizon where the air path is longer.
      const air = 1 / Math.max(0.12, up);
      const twinkle = o.reduceFlicker ? 1 : 1 + Math.min(0.6, 0.12 * air) * Math.sin(tw * (7 + (i % 5)) + st.twinklePhase) * Math.sin(tw * 2.3 + i);
      const a = Math.max(0, Math.min(1, (lim - st.mag) / 2.2)) * twinkle;
      const r = Math.max(0.55, 1.9 - 0.32 * st.mag) * sizeK;
      const c = st.color;
      ctx.fillStyle = `rgba(${(c[0] * 255) | 0},${(c[1] * 255) | 0},${(c[2] * 255) | 0},${Math.min(1, a)})`;
      if (r < 1.1) ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Ecliptic guide line.
  if (o.showEcliptic && o.eclipticDirs) {
    ctx.strokeStyle = 'rgba(255,214,140,0.6)';
    ctx.setLineDash([4 * o.dpr, 6 * o.dpr]);
    ctx.lineWidth = 1.5 * o.dpr;
    ctx.beginPath();
    let pen = false;
    for (const d of o.eclipticDirs) {
      const p = P.project(d);
      if (!p || p.z < 0) {
        pen = false;
        continue;
      }
      if (pen) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
      pen = true;
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The blue planet: a steady point that never twinkles.
  const tp = P.project(scene.target);
  const targetMagnitude = o.targetMagnitude ?? 0.5;
  if (tp && scene.target[2] > 0 && lim > targetMagnitude) {
    const a = Math.max(0, Math.min(1, (lim - targetMagnitude) / 2));
    const r = 2.1 * o.dpr;
    const halo = ctx.createRadialGradient(tp.x, tp.y, 0, tp.x, tp.y, r * 4);
    const tint: RGB = o.targetColor ?? [170, 215, 255];
    halo.addColorStop(0, css(tint, 0.9 * a));
    halo.addColorStop(0.3, css(tint, 0.25 * a));
    halo.addColorStop(1, css(tint, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(tp.x - r * 4, tp.y - r * 4, r * 8, r * 8);
    ctx.fillStyle = css(mix(tint, [255, 255, 255], 0.5), a);
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, r * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Chapter 7: the giant — the brightest steady light in the sky, creamy white.
  const gp = scene.giant ? P.project(scene.giant) : null;
  if (gp && lim > 0) {
    const a = Math.max(0, Math.min(1, (lim + 0.5) / 2));
    const r = 2.8 * o.dpr;
    const halo = ctx.createRadialGradient(gp.x, gp.y, 0, gp.x, gp.y, r * 5);
    halo.addColorStop(0, `rgba(255,236,200,${0.95 * a})`);
    halo.addColorStop(0.3, `rgba(255,220,170,${0.3 * a})`);
    halo.addColorStop(1, 'rgba(255,220,170,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(gp.x - r * 5, gp.y - r * 5, r * 10, r * 10);
    ctx.fillStyle = `rgba(255,244,222,${a})`;
    ctx.beginPath();
    ctx.arc(gp.x, gp.y, r * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // The star itself.
  if (sp) {
    const rDisk = Math.max(3 * o.dpr, o.starAngularRadius * P.scale);
    const bloom = ctx.createRadialGradient(sp.x, sp.y, rDisk * 0.5, sp.x, sp.y, rDisk * 6);
    const body = air?.sun ?? o.starColor;
    bloom.addColorStop(0, css(mix(body, [255, 255, 255], 0.6), 0.9)); if (air) bloom.addColorStop(0.25, css(body, 0.30));
    bloom.addColorStop(1, css(body, 0));
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, rDisk * 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = css(mix(body, [255, 255, 255], 0.8));
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, rDisk, 0, Math.PI * 2);
    ctx.fill();
  }

  if (o.meteors?.length) drawMeteorTrails(ctx, P, o.meteors, o.dpr);
  if (land && o.showGround !== false && !o.drawGround?.(P, col, sunAlt, o.lighting)) drawLandscape(ctx, P, cam, land, col.ground, col.horizon, sunAlt, o.lighting);
  return P;
}

function drawLandscape(ctx: CanvasRenderingContext2D, P: Projector, cam: Camera, land: Landscape, ground: RGB, horizon: RGB, sunAlt: number, lighting?: SurfaceLighting) {
  const span = cam.fov * 0.85 + 0.3;
  const steps = 160;
  for (const ridge of land.ridges) {
    const c = mix(ground, horizon, ridge.haze * 0.55 * (sunAlt > -8 ? 1 : 0.5));
    const profile: {x:number;y:number;az:number}[] = [];
    ctx.beginPath();
    let first = true;
    for (let i = 0; i <= steps; i++) {
      const az = cam.az - span + (2 * span * i) / steps;
      const p = P.project(dirFromAltAz(ridge.alt(az), az));
      if (!p) continue;
      profile.push({x:p.x,y:p.y,az});
      if (first) {
        ctx.moveTo(p.x, p.y);
        first = false;
      } else ctx.lineTo(p.x, p.y);
    }
    const bl = P.project(dirFromAltAz(-60 * DEG, cam.az + span));
    const br = P.project(dirFromAltAz(-60 * DEG, cam.az - span));
    ctx.lineTo(bl ? bl.x : cam.w * 2, cam.h * 3);
    ctx.lineTo(br ? br.x : -cam.w, cam.h * 3);
    ctx.closePath();
    const top = Math.min(...profile.map(p=>p.y), cam.h);
    const tone=ctx.createLinearGradient(0,top,0,cam.h);
    tone.addColorStop(0,css(mix(c,horizon,ridge.haze*.12)));
    tone.addColorStop(1,css(mix(c,[0,0,0],.35)));
    ctx.fillStyle=tone;
    ctx.fill();
    ctx.save();ctx.clip();
    // Material and relief stay within the exact astronomical skyline. No new
    // peak or decorative rock can change a horizon/dip measurement.
    const repeat=P.scale*(.10+.23*(1-ridge.haze));
    surfaceTexture(ctx,ridge.haze>.5?'rock':'regolith',{x:0,y:0,width:cam.w,height:cam.h},repeat,
      -cam.az*P.scale+(land.seed??0)%17*repeat/17,top,.23+.21*(1-ridge.haze),.65);
    // World-anchored material normals add broad, smooth relief without
    // polygon stamps, invented peaks or a screen-space noise layer.
    if (ridge.haze > .4) surfaceRelief(ctx, {x:0,y:top,width:cam.w,height:cam.h-top},
      P.scale * .7, -cam.az * P.scale + ((land.seed ?? 0) % 137) * P.scale * .01, top, lighting, .78 * (1-ridge.haze*.55));
    // Geological bands thin and fade with distance; no new silhouette pixels.
    for (const depth of [.022, .055, .115]) {
      ctx.beginPath(); let pen = false;
      for (const point of profile) {
        const p = P.project(dirFromAltAz(ridge.alt(point.az) - depth * (1 - ridge.haze * .65), point.az));
        if (!p) continue;
        if (pen) ctx.lineTo(p.x, p.y); else { ctx.moveTo(p.x, p.y); pen = true; }
      }
      ctx.strokeStyle = `rgba(9,12,16,${.035 + .045 * (1 - ridge.haze)})`;
      ctx.lineWidth = Math.max(.6, P.scale * .002 * (1-ridge.haze)); ctx.stroke();
    }
    ctx.restore();
  }
}

/** Ecliptic great circle as local directions (for the guide line). */
export function eclipticCircle(scene: Scene, n = 180): [number, number, number][] {
  const { east, north, up } = scene.frame;
  const out: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const d = [Math.cos(a), Math.sin(a), 0];
    out.push([
      d[0] * east[0] + d[1] * east[1],
      d[0] * north[0] + d[1] * north[1],
      d[0] * up[0] + d[1] * up[1],
    ]);
  }
  return out;
}
