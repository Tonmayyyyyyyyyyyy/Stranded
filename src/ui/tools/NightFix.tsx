import { useMemo, useState } from 'react';
import { DEG } from '../../engine/constants';
import { celestialPoleAltitude } from '../../engine/flightSites';
import { coordinateAt } from '../../engine/surfaceRegion';
import { starAltitude, type CatalogStar } from '../../engine/sky';
import type { StarSystem } from '../../engine/types';
import { fmt } from '../../game/format';
import { buildScene } from '../../render/scene';
import { drawSky } from '../../render/skyDraw';
import { dirFromAltAz } from '../../render/projection';
import { starRGB } from '../../render/paint';
import { CanvasView } from '../common/CanvasView';

export function NightFix({ sys, catalog, at, camp, x, onKeep }: {
  sys: StarSystem; catalog: CatalogStar[]; at: number; camp: number; x: number;
  onKeep: (latitude: number) => void;
}) {
  const site = useMemo(() => coordinateAt(sys, camp, x), [sys, camp, x]);
  const north = site.lat >= 0;
  const pole = Math.abs(celestialPoleAltitude(sys, at, site));
  const [reading, setReading] = useState(18);
  const [marked, setMarked] = useState(false);
  const [kept, setKept] = useState(false);
  const dark = starAltitude(sys, at, site) < -6 * DEG;
  const heading = north ? 0 : Math.PI;
  return <section className="panel panel-pad stack surface-card" aria-label="Night navigation">
    <h3>Fix by starlight</h3>
    <p>The finder matches the sky to its star catalogue and locates the celestial pole. Mark its height above the horizon to estimate latitude.</p>
    <CanvasView className="night-fix-sky" role="img" aria-label="Sky with the catalogue direction and a movable altitude reticle"
      draw={({ctx,w,h,dpr}) => {
        const scene = buildScene(sys,catalog,at,site);
        const p = drawSky(ctx,{az:heading,alt:28*DEG,fov:100*DEG,w,h},scene,catalog,null,
          {realTime:0,dpr,starColor:starRGB(sys),starAngularRadius:Math.asin(sys.star.radius/scene.sunDist),reduceFlicker:true});
        const h0 = p.project(dirFromAltAz(0,heading));
        if (h0) {
          ctx.fillStyle = '#101a20'; ctx.fillRect(0,h0.y,w,h-h0.y);
          ctx.strokeStyle = '#95adbf';ctx.beginPath();ctx.moveTo(0,h0.y);ctx.lineTo(w,h0.y);ctx.stroke();
        }
        for (const [angle,color] of [[pole,'#79c4ff'],[reading*DEG,'#ffc46b']] as const) {
          const q = p.project(dirFromAltAz(angle,heading));
          if (!q || !dark) continue;
          ctx.lineWidth = 1.5*dpr;ctx.strokeStyle = color;
          ctx.beginPath();ctx.moveTo(q.x-20*dpr,q.y);ctx.lineTo(q.x+20*dpr,q.y);ctx.stroke();
          ctx.beginPath();ctx.arc(q.x,q.y,7*dpr,0,Math.PI*2);ctx.stroke();
        }
      }} />
    {dark ? <>
      <label className="field">Reticle altitude · {reading.toFixed(1)}°<input type="range" min="0" max="90" step=".5" value={reading}
        onChange={e => { setReading(e.target.valueAsNumber);setMarked(true);setKept(false); }} /></label>
      <div className="row surface-wrap">
        <button className="btn small" disabled={!marked} onClick={() => { onKeep(north ? reading : -reading); setKept(true); }}>Keep my star fix</button>
        <button className="btn small" onClick={() => { setReading(Math.round(pole / DEG * 2) / 2);setMarked(true);setKept(false); }}>Read catalogue altitude</button>
      </div>
      {kept && <p role="status">Saved {fmt(reading,1)}° {north ? 'north' : 'south'}. The rover follows the north–south transect.</p>}
    </> : <p role="status">The sky is still too bright for the finder. Current survey waypoint is {fmt(Math.abs(x - camp) / 1000, 1)} km {x > camp ? 'north of' : 'south of or at'} camp. The coordinate readout remains available.</p>}
  </section>;
}
