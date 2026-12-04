import { presentation } from '../game/accessibility';
import { contactShadow, type SurfaceLighting } from './lighting';
import { drawEquipment, surfaceTexture } from './materials';
import { personalColors } from './personalColors';
// Hand-drawn vector props for the camp: the crashed ship, observatory, pendulum
// rig, rover and the survey flag on the hill.

import { DEG } from '../engine/constants';
import { css, mix, type RGB } from './color';
import { dirFromAltAz, type Projector } from './projection';
import { drawStarship } from './ship';
import { drawRover } from './rover';

export type StationKind = 'ship' | 'observatory' | 'pendulum' | 'rover' | 'hill' | 'workshop' | 'solar' | 'probe' | 'gnomon';

export interface Station {
  kind: StationKind;
  az: number;
  alt: number; // base altitude angle on the ground
  size: number; // angular height (rad)
  panelAngle?: number;
  dust?: number;
}

export function drawStation(ctx: CanvasRenderingContext2D, P: Projector, st: Station, ground: RGB, sunAlt: number, now: number, lighting?: SurfaceLighting) {
  const base = P.project(dirFromAltAz(st.alt, st.az));
  if (!base || base.z < 0.2) return null;
  const s = st.size * P.scale; // pixel height
  const night = sunAlt < -6;
  const body = css(mix(ground, [8, 10, 16], 0.55));
  const edge = css(mix(ground, [255, 255, 255], night ? 0.06 : 0.18));
  const x = base.x;
  const y = base.y;
  if (st.kind !== 'gnomon' && st.kind !== 'hill') contactShadow(ctx, x, y, s * (st.kind === 'ship' ? .55 : .38), lighting);
  ctx.save();
  ctx.lineWidth = Math.max(1, s * 0.012);
  ctx.strokeStyle = edge;
  ctx.fillStyle = body;
  const blink = presentation.reducedMotion || presentation.reducedFlicker ? .7 : 0.5 + 0.5 * Math.sin(now / 400);

  switch (st.kind) {
    case 'ship': {
      // The same ship you flew down, standing on its legs and leaning a little on uneven ground.
      const k = Math.max(0, Math.min(1, (6 - sunAlt) / 18));
      drawStarship(ctx, x, y - 0.47 * s, -6 * DEG, s * 1.05, { now, legs: 1, shield: false, lights: sunAlt < 3, shade: lighting?.shade ?? 0.15 + 0.7 * k, light: -Math.sign(lighting?.screenX || -1) });
      break;
    }
    case 'observatory': {
      const k = Math.max(0, Math.min(.85, (6-sunAlt)/24));
      if (drawEquipment(ctx, 'observatory', x-.55*s, y-1.02*s, 1.1*s, 1.05*s, lighting?.shade ?? k, -Math.sign(lighting?.screenX || -1), lighting)) break;
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.rect(-0.38 * s, -0.42 * s, 0.76 * s, 0.42 * s);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -0.42 * s, 0.38 * s, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      // open slit
      ctx.fillStyle = night ? 'rgba(255,190,120,0.55)' : 'rgba(0,0,0,0.5)';
      ctx.fillRect(-0.06 * s, -0.79 * s, 0.12 * s, 0.32 * s);
      glow(ctx, 0.25 * s, -0.15 * s, Math.max(1.5, s * 0.015), [120, 255, 170], 0.6 + 0.4 * blink);
      break;
    }
    case 'pendulum': {
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(-0.35 * s, 0);
      ctx.lineTo(0, -s);
      ctx.lineTo(0.35 * s, 0);
      ctx.moveTo(0, -s);
      ctx.lineTo(0.05 * s, 0);
      ctx.stroke();
      // Steel feet, cross brace and a real pivot give the apparatus a shared
      // construction language without adding decorative measurement markings.
      ctx.strokeStyle=css(mix(ground,[185,191,190],night?.08:.35));ctx.lineWidth=Math.max(1,s*.018);
      ctx.beginPath();ctx.moveTo(-.22*s,-.36*s);ctx.lineTo(.22*s,-.36*s);ctx.stroke();
      ctx.fillStyle=css(mix(ground,[118,127,128],night?.06:.28));
      for(const fx of [-.35,.05,.35]){ctx.fillRect((fx-.055)*s,-.014*s,.11*s,.028*s);}
      ctx.beginPath();ctx.arc(0,-s,.035*s,0,Math.PI*2);ctx.fill();
      // The unattended camp rig is at rest; measurement motion belongs to
      // the actual pendulum instrument, not an unrelated presentation loop.
      const ang = 0;
      const bx = Math.sin(ang) * 0.8 * s;
      const by = -s + Math.cos(ang) * 0.8 * s;
      ctx.strokeStyle = css(mix(ground, [255, 255, 255], 0.35));
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(bx, by);
      ctx.stroke();
      const bobLight = 1 - .86 * (lighting?.shade ?? (night ? .85 : .2));
      ctx.fillStyle = `rgb(${[176,151,107].map(v=>Math.round(v*bobLight)).join(',')})`;
      ctx.beginPath();
      ctx.arc(bx, by, 0.06 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'rover': {
      const k = Math.max(0, Math.min(1, (6 - sunAlt) / 18));
      drawRover(ctx, x, y, s * 0.95, { now, lights: sunAlt < 0, shade: lighting?.shade ?? 0.12 + 0.7 * k, wheel: 0, lighting });
      break;
    }
    case 'solar': {
      ctx.translate(x, y);
      for (const offset of [-.33, .33]) {
        ctx.beginPath();
        ctx.moveTo(offset * s, 0);
        ctx.lineTo(offset * s, -.45 * s);
        ctx.stroke();
        ctx.save();
        ctx.translate(offset * s, -.45 * s);
        const angle = st.panelAngle ?? Math.max(0, sunAlt) * DEG;
        // Project the panel normal (elevation control) into this camera's image.
        const normalX = Math.cos(angle) * (lighting?.screenX ?? 1);
        ctx.rotate(Math.atan2(normalX, Math.sin(angle)));
        ctx.fillStyle = css(mix(night ? [15, 27, 43] : [45, 83, 124], ground, (st.dust ?? 0) * .7));
        ctx.fillRect(-.29 * s, -.16 * s, .58 * s, .32 * s);
        ctx.strokeRect(-.29 * s, -.16 * s, .58 * s, .32 * s);
        ctx.beginPath();
        ctx.moveTo(0, -.16 * s); ctx.lineTo(0, .16 * s);
        ctx.moveTo(-.29 * s, 0); ctx.lineTo(.29 * s, 0);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'workshop': {
      if (drawEquipment(ctx,'habitat',x-.6*s,y-1.02*s,1.2*s,1.05*s,lighting?.shade??(night?.85:.2),-Math.sign(lighting?.screenX||-1),lighting)) break;
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(-0.5 * s, 0);
      ctx.lineTo(-0.5 * s, -0.45 * s);
      ctx.lineTo(0, -0.7 * s);
      ctx.lineTo(0.5 * s, -0.45 * s);
      ctx.lineTo(0.5 * s, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = night ? 'rgba(255,200,120,0.7)' : 'rgba(0,0,0,0.4)';
      ctx.fillRect(-0.12 * s, -0.3 * s, 0.24 * s, 0.3 * s);
      break;
    }
    case 'probe': {
      ctx.translate(x,y);
      const shade=1-.78*(lighting?.shade??(night?.85:.15));
      const metal=(r:number,g:number,b:number)=>`rgb(${Math.round(r*shade)},${Math.round(g*shade)},${Math.round(b*shade)})`;
      // Bolted service cradle, braced launch rail and a restrained metallic
      // probe body; no decorative nozzle or fin implies another control.
      ctx.strokeStyle=metal(118,131,136);ctx.lineWidth=Math.max(1,s*.028);
      ctx.beginPath();ctx.moveTo(-.36*s,0);ctx.lineTo(.06*s,-.84*s);ctx.moveTo(-.18*s,0);ctx.lineTo(.2*s,-.84*s);ctx.stroke();
      ctx.strokeStyle=metal(92,105,112);ctx.lineWidth=Math.max(1,s*.014);
      for(let k=0;k<5;k++){const fy=-k*.16*s;ctx.beginPath();ctx.moveTo((-.36+k*.08)*s,fy);ctx.lineTo((-.18+k*.08)*s,fy);ctx.stroke();}
      ctx.beginPath();ctx.moveTo(.1*s,-.68*s);ctx.lineTo(.36*s,0);ctx.lineTo(-.36*s,0);ctx.stroke();
      const baseMetal=ctx.createLinearGradient(0,-.14*s,0,0);baseMetal.addColorStop(0,metal(139,146,145));baseMetal.addColorStop(1,metal(56,68,75));
      ctx.fillStyle=baseMetal;ctx.fillRect(-.43*s,-.12*s,.93*s,.12*s);
      ctx.strokeStyle=metal(166,172,166);ctx.lineWidth=Math.max(.7,s*.01);ctx.strokeRect(-.43*s,-.12*s,.93*s,.12*s);
      for(const bx of [-.35,.36]){ctx.fillStyle=metal(185,188,174);ctx.beginPath();ctx.arc(bx*s,-.06*s,Math.max(.7,s*.014),0,Math.PI*2);ctx.fill();}
      ctx.save();ctx.translate(.02*s,-.48*s);ctx.rotate(27*DEG);
      const hull=ctx.createLinearGradient(-.11*s,0,.11*s,0);hull.addColorStop(0,metal(62,72,79));hull.addColorStop(.32,metal(173,180,175));hull.addColorStop(.63,metal(130,142,143));hull.addColorStop(1,metal(57,68,76));
      ctx.fillStyle=hull;ctx.beginPath();ctx.moveTo(-.105*s,.25*s);ctx.lineTo(.105*s,.25*s);ctx.lineTo(.105*s,-.25*s);ctx.quadraticCurveTo(.07*s,-.39*s,0,-.43*s);ctx.quadraticCurveTo(-.07*s,-.39*s,-.105*s,-.25*s);ctx.closePath();ctx.fill();
      ctx.strokeStyle=metal(56,68,76);ctx.lineWidth=Math.max(.6,s*.008);
      for(const yy of [-.24,-.06,.17]){ctx.beginPath();ctx.moveTo(-.10*s,yy*s);ctx.lineTo(.10*s,yy*s);ctx.stroke();}
      ctx.fillStyle=metal(36,51,61);ctx.fillRect(-.06*s,-.18*s,.12*s,.10*s);ctx.fillStyle=metal(90,112,122);ctx.fillRect(-.035*s,-.16*s,.07*s,.045*s);
      ctx.restore();
      glow(ctx,.36*s,-.13*s,Math.max(1,s*.014),[137,177,178],.25+.3*blink);
      break;
    }
    case 'gnomon': {
      // Scenic stick and its shadow share one explicit local flat plane.
      // The dedicated shadow instrument still owns its calibrated geometry.
      const height=1,range=height/Math.max(.001,st.size),ray=dirFromAltAz(st.alt,st.az);
      const point:[number,number,number]=[ray[0]*range,ray[1]*range,ray[2]*range];
      const project=(a:number,b:number,c:number)=>{const length=Math.hypot(a,b,c);return P.project([a/length,b/length,c/length]);};
      const tip=project(point[0],point[1],point[2]+height);
      if(sunAlt>0&&lighting&&lighting.sun[2]>.001){
        const shade=project(point[0]-lighting.sun[0]/lighting.sun[2]*height,point[1]-lighting.sun[1]/lighting.sun[2]*height,point[2]);
        if(shade){ctx.strokeStyle='rgba(0,0,0,.4)';ctx.lineWidth=Math.max(1,s*.025);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(shade.x,shade.y);ctx.stroke();}
      }
      if(tip){ctx.strokeStyle=edge;ctx.lineWidth=Math.max(1,s*.035);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tip.x,tip.y);ctx.stroke();}
      break;
    }
    case 'hill': {
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -s);
      ctx.stroke();
      ctx.fillStyle = personalColors.accent;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(0.45 * s, -0.85 * s);
      ctx.lineTo(0, -0.7 * s);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
  return { x, y: y - s * (st.kind === 'rover' ? 0.9 : 1.02) };
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
  g.addColorStop(0, css(c, a));
  g.addColorStop(1, css(c, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css([255, 255, 255], a);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
  ctx.fill();
}

/** Warm floodlight pooled on the ground around camp at night. */
export function drawCampLight(ctx: CanvasRenderingContext2D, P: Projector, az: number, sunAlt: number) {
  if (sunAlt > -3) return;
  const c = P.project(dirFromAltAz(-7 * DEG, az));
  if (!c) return;
  const k = Math.min(1, (-3 - sunAlt) / 6);
  const rx = 28 * DEG * P.scale;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(1, 0.22);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(255,190,120,${0.22 * k})`);
  g.addColorStop(0.5, `rgba(255,170,100,${0.08 * k})`);
  g.addColorStop(1, 'rgba(255,170,100,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Foreground boulders for depth. */
export function drawRocks(ctx: CanvasRenderingContext2D, P: Projector, seed: number, ground: RGB, sunAlt: number, lighting?: SurfaceLighting) {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const col = css(mix(ground, [0, 0, 0], 0.45));
  const rim = css(mix(ground, [255, 220, 180], sunAlt > -6 ? 0.25 : 0.06));
  for (let i = 0; i < 26; i++) {
    const az = rnd() * Math.PI * 2;
    const alt = -(6 + rnd() * 26) * DEG;
    const size = (0.6 + rnd() * 2.4) * DEG * (1 + (-alt / DEG - 6) / 12);
    const p = P.project(dirFromAltAz(alt, az));
    if (!p || p.z < 0.2) continue;
    const r = size * P.scale;
    contactShadow(ctx,p.x,p.y,r*.96,lighting);
    ctx.save(); ctx.translate(p.x,p.y);
    const vertices: {x:number;y:number}[] = [];
    const shoulders = 5 + Math.floor(rnd()*4), spread = .64+rnd()*.5;
    for(let j=0;j<=shoulders;j++){
      const theta=Math.PI+j/shoulders*Math.PI;
      const rough=.76+rnd()*.28;
      vertices.push({x:Math.cos(theta)*r*spread*rough,y:Math.sin(theta)*r*(.38+rnd()*.38)});
    }
    const shape=new Path2D(); vertices.forEach((v,j)=>j?shape.lineTo(v.x,v.y):shape.moveTo(v.x,v.y)); shape.closePath();
    const key = lighting?.screenX ?? -1;
    const face=ctx.createLinearGradient(-r*key,-r*.7,r*key,r*.1);face.addColorStop(0,rim);face.addColorStop(.42,col);face.addColorStop(1,css(mix(ground,[0,0,0],.72)));ctx.fillStyle=face;ctx.fill(shape);
    ctx.save();ctx.clip(shape);
    surfaceTexture(ctx,'rock',{x:-r,y:-r,width:2*r,height:r*1.2},r*(1.4+rnd()),seed%13+i*7,0,.5);
    // Broken facets and geological seams vary per stable rock, never stamps.
    const peak=vertices[1+Math.floor(rnd()*Math.max(1,vertices.length-2))];
    ctx.strokeStyle=css(mix(ground,[9,13,17],.65),.6);ctx.lineWidth=Math.max(.6,r*.013);
    ctx.beginPath();ctx.moveTo(peak.x,peak.y);ctx.lineTo((rnd()-.5)*r*.5,-r*.15);ctx.lineTo((rnd()-.5)*r,0);ctx.stroke();
    ctx.strokeStyle=css(mix(ground,[173,161,137],.2),sunAlt>0?.26:.06);
    ctx.beginPath();ctx.moveTo(-r,-r*.16);ctx.lineTo(r,-r*(.2+rnd()*.16));ctx.stroke();
    ctx.restore();ctx.restore();
  }
}
