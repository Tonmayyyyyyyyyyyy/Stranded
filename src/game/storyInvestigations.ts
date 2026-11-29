import { localFrame } from '../engine/sky';
import { add, sub, scale, dot, unit, angleBetween, type Vec3 } from '../engine/vec';
// Small, inspectable models for optional artifact work. Archive values are
// fictional instrument records, never substitutes for the expedition sheet.
import { DAY, DEG, G, TAU } from '../engine/constants';
import { keplerState, planetPos } from '../engine/ephemeris';
import { deriveAll } from '../engine/chain';
import { modelFromPrimaries } from '../engine/planner';
import type { StarSystem } from '../engine/types';
import type { GameState } from './store';
import { flareEvidence, flareRisk, glowSamples } from './flareObservation';

export function debrisAge(initial: [number,number], now: [number,number], meanLoss: [number,number], dated: [number,number]) {
  if (![...initial,...now,...meanLoss,...dated].every(Number.isFinite) || meanLoss[0] <= 0 || meanLoss[1] < meanLoss[0] || initial[1] < initial[0] || now[1] < now[0] || dated[1] < dated[0]) return null;
  const lo = Math.max(0, (initial[0] - now[1]) / meanLoss[1] / 365.25, dated[0]);
  const hi = Math.min((initial[1] - now[0]) / meanLoss[0] / 365.25, dated[1]);
  return hi >= lo ? { lower:lo, upper:hi } : null;
}
export const DEBRIS = { deployment:[835,885] as [number,number], observed:[675,705] as [number,number], loss:[.010,.016] as [number,number], dated:[38,44] as [number,number] };
/** arcseconds/year in the registered plate's tangent plane; shifts in arcseconds.
 * The two reference stars anchor the plate translation, rather than its age. */
export const PLATE = [
 { name:'Reference A', x:70,y:55, mux:0,muy:0, dx:1.2,dy:-.8,sigma:.4 },
 { name:'Reference B', x:320,y:190,mux:0,muy:0,dx:1.0,dy:-1.0,sigma:.4 },
 { name:'Fast A',x:105,y:180,mux:1.10,muy:.25,dx:46.0,dy:9.7,sigma:1.0 },
 { name:'Fast B',x:275,y:70,mux:-.65,muy:.7,dx:-25.1,dy:27.2,sigma:1.1 },
 { name:'Fast C',x:200,y:120,mux:.35,muy:-.95,dx:15.6,dy:-39.5,sigma:.9 },
];
export function fitPlate() {
  const refs=PLATE.filter(p => !p.mux && !p.muy);
  const x=refs.reduce((v,p)=>v+p.dx,0)/refs.length, y=refs.reduce((v,p)=>v+p.dy,0)/refs.length;
  let top=0, bottom=0;
  for(const p of PLATE.filter(p=>p.mux||p.muy)) {
    const variance=p.sigma**2 + .4**2 / refs.length;
    top+=(p.mux*(p.dx-x)+p.muy*(p.dy-y))/variance;
    bottom+=(p.mux**2+p.muy**2)/variance;
  }
  // Frame registration is correlated between stars. A conservative extra
  // registration term is retained instead of pretending every point is independent.
  return { years:top/bottom, sigma:Math.hypot(1/Math.sqrt(bottom),.5), x,y };
}
export const BEACON_EDGES = [.45,6.66,12.84,25.26,31.43];
export function beaconResidual(period:number) {
  if (!Number.isFinite(period)||period<=0) return Infinity;
  return Math.sqrt(BEACON_EDGES.reduce((sum,t)=>{const dt=t-BEACON_EDGES[0];return sum+(dt-Math.round(dt/period)*period)**2;},0)/(BEACON_EDGES.length-1));
}
export function flareComparison(s:GameState, sys:StarSystem, at:number) {
  const records=s.flareSessions.map(session=>glowSamples(sys,session,at));
  const e=flareEvidence(records), ours=flareRisk(e,DAY);
  const mira=flareRisk({onsetCount:18,quietSeconds:48*DAY,observedSeconds:48*DAY},DAY)!;
  return { evidence:e, ours,mira, overlap:!!ours&&ours.lower<=mira.upper&&mira.lower<=ours.upper };
}
const angle=(v:number)=>((v%TAU)+TAU)%TAU;
export const angleGap=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
/** Reference orbit supplied by Halcyon's maneuver record. Two-body coast is
 * an explicit approximation; encounters and archive uncertainty widen a search. */
function stageBearing(a:number,mass:number,home:number[],at:number) {
  const period=TAU*Math.sqrt(a**3/(G*mass));
  const [p]=keplerState(a,period,.24,.4, .6+TAU*(at+41*365.25*DAY)/period);
  return angle(Math.atan2(p[1]-home[1],p[0]-home[0]));
}
export function stagePrediction(s:GameState,at:number) {
  const m=modelFromPrimaries(s.sheet,'slingshot');
  const reference=s.starObs.filter(o=>Number.isFinite(o.v)&&Number.isFinite(o.at)).at(-1);
  if(!m?.giant || m.giant.a<=0 || m.Mstar<=0 || !reference) return null;
  const d=deriveAll(s.sheet,'slingshot');
  const a=m.giant.a*1.27, period=TAU*Math.sqrt(a**3/(G*m.Mstar));
  const phaseError=TAU*(at+41*365.25*DAY)/period * (1.5*Math.hypot((d.aG?.sigma??0)/m.giant.a,.003) + .5*(d.Mstar?.sigma??0)/m.Mstar);
  const longitude=reference.v-Math.PI + TAU*(at-reference.at)/m.P1;
  const observer=[m.a1*Math.cos(longitude),m.a1*Math.sin(longitude),0];
  const epochError=TAU*.02*365.25*DAY/period;
  return { bearing:stageBearing(a,m.Mstar,observer,at), halfWidth:Math.min(Math.PI, .07+Math.abs(phaseError)+epochError), at };
}
/** A scope exposure, separate from prediction. Never write this into the sheet. */
export function exposeStage(sys:StarSystem,at:number,aim:number,halfWidth:number) {
  if(!sys.giant||![at,aim,halfWidth].every(Number.isFinite)||halfWidth<=0||halfWidth>Math.PI) return null;
  const bearing=stageBearing(sys.giant.a*1.27,sys.star.mass,planetPos(sys.home,at),at);
  return angleGap(aim,bearing)<=halfWidth ? { bearing, sigma:.003, at } : null;
}
export function investigationReady(s:GameState,ch=s.chapter) {
  if (s.phase === 'results' && (s.outcome?.result.outcome==='success'||s.foldJump)) return true;
  switch(ch) {
    case 1:return !!s.relayTag;
    case 2:return s.readings.some(r=>r.kept&&r.key==='vPeak');
    case 3:return s.shadows.some(a=>a.capture&&s.shadows.some(b=>b.capture===a.capture&&b.site!==a.site));
    case 4:return s.track.length>=4;
    case 5:return s.sunLog.length>=2;
    case 6:return s.flareSessions.length>0;
    case 7:return !!modelFromPrimaries(s.sheet,'slingshot');
    case 8:return !!s.navFix;
    case 9:return true;
    default:return false;
  }
}

/** A testable circular-orbit hypothesis from sight lines. The mount's calibrated
 * zenith supplies orientation only; gravity and radius come from the sheet. */
export function relayHypothesis(s:GameState,sys:StarSystem,radiusRatio:number) {
  const points=s.skySightings.filter(p=>p.key==='relay'&&p.instrument==='scope').sort((a,b)=>a.at-b.at);
  const radius=s.sheet.R1?.value, gravity=s.sheet.g?.value;
  if(!radius||!gravity||radius<=0||gravity<=0||!Number.isFinite(radiusRatio)||radiusRatio<=1||points.length<3) return null;
  const first=points[0], second=points.find(p=>p.at-first.at>=25&&p.at-first.at<=900);
  if(!second) return null;
  const r=radius*radiusRatio, omega=Math.sqrt(gravity*radius**2/r**3);
  const observer=(p:typeof first)=>scale(localFrame(sys,p.at,p.observer??sys.site).up,radius+(p.observer?.height??0));
  const ray=(p:typeof first):Vec3=>[Math.cos(p.lat*DEG)*Math.cos(p.lon*DEG),Math.cos(p.lat*DEG)*Math.sin(p.lon*DEG),Math.sin(p.lat*DEG)];
  const intersection=(p:typeof first)=>{
    const origin=observer(p), direction=ray(p), along=dot(origin,direction);
    const rho=-along+Math.sqrt(along**2+r**2-dot(origin,origin));
    return add(origin,scale(direction,rho));
  };
  const u=unit(intersection(first)), p1=unit(intersection(second));
  const v=unit(sub(p1,scale(u,dot(u,p1))));
  const residual=(p:typeof first)=>{
    const phase=omega*(p.at-first.at);
    const predicted=sub(scale(add(scale(u,Math.cos(phase)),scale(v,Math.sin(phase))),r),observer(p));
    return angleBetween(predicted,ray(p))/DEG;
  };
  const early=points.filter(p=>p.at-first.at<=900),later=points.filter(p=>p.at-first.at>1800);
  const rms=(group:typeof points)=>Math.sqrt(group.reduce((sum,p)=>sum+residual(p)**2,0)/group.length);
  return { period:TAU/omega, early:rms(early),later:later.length?rms(later):null, laterCount:later.length,
    allowance:Math.max(.005,...points.map(p=>p.relayPrecision??p.step)), points:points.length };
}
