import { useEffect, useState } from 'react';
import { fmt } from '../../game/format';
import { currentWorld } from '../../game/sim';
import { useGame } from '../../game/store';
import { finishSurfaceHop } from '../../game/surfaceHop';
import { CanvasView } from '../common/CanvasView';
import { drawStarship } from '../../render/ship';

export function RegionalHop() {
  const hop = useGame(s => s.hop);
  const { system } = currentWorld();
  const route = hop?.regional;
  const [progress, setProgress] = useState(hop?.settlement ? 1 : 0);
  const flying = !!hop?.regionalStarted;
  useEffect(() => {
    if (!flying || progress >= 1) return;
    const id = window.setTimeout(() => setProgress(Math.min(1,progress+.025)), 130);
    return () => clearTimeout(id);
  }, [flying,progress]);
  if (!hop || !route) return null;
  const length = route.points.at(-1)!.x;
  function cancel() {
    if (!hop || hop.regionalStarted) return;
    useGame.setState({ ...hop.trackers, phase:'play',screen:'map',hop:null });
  }
  function settle() {
    if (!hop || !hop.regionalStarted) return;
    finishSurfaceHop(system, { end:hop.toX, spent:hop.cost, seconds:route!.coast+75, clean:true, manual:false });
  }
  return <main className="screen cruise-workspace">
    <div className="cruise-console stack">
      <section className="panel panel-pad stack">
        <div className="row between surface-wrap"><h2>Regional hop</h2><span className="chip">{flying ? progress >= 1 ? 'At the selected pad' : 'ECHO flying' : 'Ready at camp'}</span></div>
        <p>The ship lifts into a ballistic coast, then brakes to the selected pad. ECHO flies the regional leg using the allotted propellant.</p>
        <dl className="kv"><dt>Distance along the surface</dt><dd>{fmt(Math.abs(length)/1000,1)} km</dd>
          <dt>Highest point</dt><dd>{fmt(route.apex/1000,1)} km</dd><dt>Flight time with pad maneuvers</dt><dd>{fmt((route.coast+75)/60,1)} min</dd>
          <dt>Propellant allowance</dt><dd>{fmt(hop.cost,0)} m/s</dd></dl>
        <div className="row surface-wrap">
          {!flying ? <><button className="btn primary" onClick={()=>useGame.setState({hop:{...hop,regionalStarted:true}})}>Let ECHO fly regional hop</button>
            <button className="btn" onClick={cancel}>Back to camp</button></> :
            <><button className="btn small" disabled={progress>=1} onClick={()=>setProgress(1)}>Fast-forward coast</button>
              <button className="btn primary" disabled={progress<1} onClick={settle}>Redeploy at destination</button></>}
        </div>
      </section>
      <CanvasView className="regional-hop-profile" role="img" aria-label="Calculated ballistic altitude along the route and estimated ship position"
        draw={({ctx,w,h,dpr,now})=>{
          ctx.fillStyle='#07111e';ctx.fillRect(0,0,w,h);
          for(let i=0;i<84;i++){ctx.fillStyle=i%6?'#7287a18a':'#e7f2ff';ctx.fillRect(w*((i*.618034)%1),h*((i*.25487)%1),dpr,dpr);}
          const x=(v:number)=>w*.07+w*.86*(v/length), y=(v:number)=>h*.83-h*.67*v/Math.max(1,route.apex);
          const skyline=ctx.createLinearGradient(0,h*.8,0,h);
          skyline.addColorStop(0,'#42617a');skyline.addColorStop(1,'#151d29');
          ctx.fillStyle=skyline;ctx.fillRect(0,h*.83,w,h*.18);
          ctx.strokeStyle='#93ddff';ctx.setLineDash([5*dpr,3*dpr]);ctx.lineWidth=2*dpr;ctx.beginPath();
          route.points.forEach((p,i)=>i?ctx.lineTo(x(p.x),y(p.y)):ctx.moveTo(x(p.x),y(p.y)));
          ctx.stroke();ctx.setLineDash([]);
          const q=route.points[Math.min(route.points.length-1,Math.round(progress*(route.points.length-1)))];
          drawStarship(ctx,x(q.x),y(q.y)-10*dpr,Math.PI/2,23*dpr,{now,shield:false,light:1});
        }}/>
      <p className="muted">Altitude above a reference surface. The coast follows central gravity. Pad maneuvers and atmospheric losses are approximated in the preview.</p>
    </div>
  </main>;
}
