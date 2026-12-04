import { useMemo } from 'react';
import { planetPos } from '../../engine/ephemeris';
import { heading, rotatePlanar } from '../../engine/cruiseNavigation';
import type { CruiseBurn } from '../../engine/launch';
import { mulberry32 } from '../../engine/rng';
import type { StarSystem } from '../../engine/types';
import { norm, type Vec3 } from '../../engine/vec';
import { AU, DAY, DEG } from '../../engine/constants';
import { fmt } from '../../game/format';
import type { Outcome } from '../../game/store';
import { transferMap } from '../../game/transferMap';
import { CanvasView } from '../common/CanvasView';
import './flightVisual.css';

export function TransferMap({ outcome, sys, at, flown = false, fullscreen = false, preview }: {
  outcome: Outcome; sys: StarSystem; at: number; flown?: boolean; fullscreen?: boolean; preview?: CruiseBurn;
}) {
  const data = useMemo(() => transferMap(outcome, sys, preview), [outcome, sys, preview]);
  const actual = useMemo(() => {
    if (!flown) return [];
    const t = outcome.navigation?.coast.at ?? outcome.plan.departTime;
    const angle = heading(planetPos(sys.home, t));
    return (outcome.result.path ?? []).filter(p => p?.every(Number.isFinite)).map(p => rotatePlanar(p, -angle));
  }, [outcome, sys, flown]);
  return <CanvasView className={fullscreen ? 'fill-canvas' : 'transfer-map'} role="img"
    aria-label={flown ? 'Transfer comparison with worksheet courses and the flown path' : 'Estimated transfer map based on the worksheet and available optical evidence'}
    draw={({ ctx, w, h, dpr }) => {
      ctx.fillStyle = '#080e19'; ctx.fillRect(0, 0, w, h);
      const rnd = mulberry32(622);
      for (let i = 0; i < 55; i++) { const x = rnd(), y = rnd(); ctx.fillStyle = `rgba(215,233,255,${0.06 + rnd() * .16})`; ctx.fillRect(x * w, y * h, dpr, dpr); }
      const paths = [...data.orbits.map(o => o.path), data.planned, data.revised, actual];
      const extent = Math.max(1, ...paths.flat().filter(p => p.every(Number.isFinite)).map(norm));
      const top=fullscreen?Math.min(h*.25,100*dpr):28*dpr,bottom=fullscreen?Math.min(h*.35,220*dpr):32*dpr;
      const scale = Math.max(1,Math.min(w*.84,h-top-bottom)*.46)/extent;
      const x = (p: Vec3) => w / 2 + p[0] * scale;
      const y = (p: Vec3) => (top+h-bottom)/2-p[1]*scale;
      ctx.fillStyle='#b3c8d7';ctx.font=`${11*dpr}px Inter,sans-serif`;ctx.textAlign='left';
      if(!fullscreen)ctx.fillText('Estimated · star-centred orbital plane · bodies enlarged',10*dpr,17*dpr);
      function draw(points: Vec3[], color: string, dash: number[], width: number) {
        const good = points.filter(p => p.every(Number.isFinite));
        if (!good.length) return;
        ctx.strokeStyle = color; ctx.lineWidth = width * dpr; ctx.setLineDash(dash.map(v => v * dpr));
        ctx.beginPath();
        good.forEach((p, i) => i ? ctx.lineTo(x(p), y(p)) : ctx.moveTo(x(p), y(p)));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      function dot(p: Vec3, color: string, radius: number) {
        if (!p.every(Number.isFinite)) return;
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x(p), y(p), radius * dpr, 0, 2 * Math.PI); ctx.fill();
      }
      data.orbits.forEach((orbit,index) => { draw(orbit.path, orbit.color + '55', [], 1); dot(orbit.at(at), orbit.color, 3);
        const p=orbit.at(at);ctx.fillStyle=orbit.color;ctx.font=`${10*dpr}px Inter,sans-serif`;ctx.fillText(['Departure','Destination','Giant'][index]??'Body',Math.min(w-85*dpr,Math.max(8*dpr,x(p)+7*dpr)),Math.max(top+12*dpr,y(p)-7*dpr)); });
      dot([0, 0, 0], '#fff3bc', 4);
      draw(data.planned, '#bc9ef2', [6, 4], 1.6);
      draw(data.revised, '#79c4ff', [2, 3], 2);
      draw(actual, '#ffc46b', [], 2);
      if (data.fix) dot(data.fix, '#c7e8ff', 2.5);
      if (!flown && data.shipAt) {
        const cursor = data.shipAt(Math.min(at, outcome.plan.departTime + outcome.plan.tof));
        if (cursor.every(Number.isFinite)) {
          const xo = x(cursor), yo = y(cursor);
          const halo = ctx.createRadialGradient(xo, yo, 0, xo, yo, 15 * dpr);
          halo.addColorStop(0, 'rgba(167,221,255,.69)');
          halo.addColorStop(1, 'rgba(167,221,255,0)');
          ctx.fillStyle = halo;
          ctx.fillRect(xo - 15 * dpr, yo - 15 * dpr, 30 * dpr, 30 * dpr);
          dot(cursor, '#ecf8ff', 3);
        }
      }
      const maxBar=Math.min(100*dpr,w*.22), maxMeters=maxBar/scale, power=10**Math.floor(Math.log10(Math.max(1,maxMeters)));
      const meters=[5,2,1].map(v=>v*power).find(v=>v<=maxMeters)??power/2;
      ctx.strokeStyle='#8cabc2';ctx.lineWidth=dpr;ctx.beginPath();ctx.moveTo(12*dpr,h-17*dpr);ctx.lineTo(12*dpr+meters*scale,h-17*dpr);ctx.stroke();
      ctx.fillStyle='#bfd1df';ctx.font=`${10*dpr}px Inter,sans-serif`;ctx.fillText(meters>=AU*.01?`${fmt(meters/AU,2)} AU`:`${fmt(meters/1000,0)} km`,12*dpr,h-23*dpr);
    }} />;
}

export function TransferKey({ outcome, flown = false, preview = false }: { outcome: Outcome; flown?: boolean; preview?: boolean }) {
  return <div className="cruise-key">
    <span className="muted">Estimated · star-centred orbital plane · body icons enlarged</span>
    <span className="cruise-prior">Dashed · {outcome.plan.flyby ? 'two planned legs' : 'worksheet course'}</span>
    {(preview || !!outcome.navigation?.observations.length || outcome.navigation?.burn) && <span className="cruise-target">Dotted · {preview ? 'forecast after proposed burn' : 'revised estimate'}</span>}
    {flown ? <span className="cruise-fit-key">Solid · flown path</span> : <span className="muted">Bright dot · ship estimate</span>}
  </div>;
}

/** Inspectable velocity inset: it never substitutes a drawn curve for a flown encounter. */
export function GiantEncounter({ outcome, sys, at }: { outcome: Outcome; sys: StarSystem; at: number }) {
  const encounter = useMemo(() => transferMap(outcome, sys).encounter, [outcome, sys]);
  const flyby = outcome.plan.flyby;
  if (!flyby || !encounter) return null;
  const until = encounter.at - at;
  return <details className="giant-encounter">
    <summary>Planned giant encounter · {Math.abs(until) < DAY * .02 ? 'closest approach' : until > 0 ? 'approaching' : 'departing'}</summary>
    <p>Giant-relative velocity diagram · worksheet prediction. Arrows compare speeds and directions; they are not the ship’s local path. The giant icon is enlarged.</p>
    <CanvasView className="giant-encounter-view" role="img" aria-label="Incoming and outgoing planned velocity vectors in the giant rest frame, with a common speed scale"
      draw={({ctx,w,h,dpr}) => {
        ctx.fillStyle='#080e19';ctx.fillRect(0,0,w,h);
        const cx=w*.5,cy=h*.55,s=Math.min(w*.3,h*.32)/Math.max(1,norm(encounter.incoming),norm(encounter.outgoing));
        ctx.fillStyle='#655b48';ctx.beginPath();ctx.arc(cx,cy,12*dpr,0,Math.PI*2);ctx.fill();
        const arrow=(v:Vec3,color:string,label:string,row:number)=>{
          const x=cx+v[0]*s,y=cy-v[1]*s,a=Math.atan2(y-cy,x-cx);
          ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=2*dpr;
          ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x,y);ctx.stroke();
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-8*dpr*Math.cos(a-.4),y-8*dpr*Math.sin(a-.4));ctx.lineTo(x-8*dpr*Math.cos(a+.4),y-8*dpr*Math.sin(a+.4));ctx.closePath();ctx.fill();
          ctx.font=`${11*dpr}px Inter,sans-serif`;ctx.textAlign='left';ctx.fillText(`${label} · ${fmt(norm(v)/1000,2)} km/s`,10*dpr,(17+row*17)*dpr);
        };
        arrow(encounter.incoming,'#bc9ef2','Incoming v∞',0);arrow(encounter.outgoing,'#79c4ff','Outgoing v∞',1);
        ctx.fillStyle='#b3c8d7';ctx.font=`${10*dpr}px Inter,sans-serif`;ctx.fillText('Arrow length uses one common speed scale',10*dpr,h-10*dpr);
      }}/>
    <dl className="kv"><dt>{until>=0?'Until closest approach':'Since closest approach'}</dt><dd>{fmt(Math.abs(until)/DAY,2)} days</dd>
      <dt>Closest radius from giant centre</dt><dd>{fmt(flyby.rp/1000,0)} km</dd>
      <dt>Burn at closest approach</dt><dd>{fmt(flyby.dv,0)} m/s</dd>
      <dt>Additional commanded turn</dt><dd>{fmt(flyby.extraTurn/DEG,1)}° · {fmt(flyby.extraDv,0)} m/s</dd></dl>
  </details>;
}
