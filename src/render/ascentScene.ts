import type { StarSystem } from '../engine/types';
import { terrainFor } from '../game/surface';
import { drawEquipment, surfaceTexture } from './materials';
import { contactShadow, type SurfaceLighting } from './lighting';
import { makeLandscape } from './terrain';
import type { FlightSceneRect } from '../game/flightViewport';

const scenery = new Map<number,ReturnType<typeof makeLandscape>>();
/** Same seeded camp profile/materials at launch; only the camera changes.
 * This external guidance scene is not an optical measuring instrument. */
export function ascentSurface(ctx:CanvasRenderingContext2D,w:number,h:number,dpr:number,sys:StarSystem,scene:FlightSceneRect,
  altitude:number,alongTrack:number,campX:number,lighting:SurfaceLighting,now:number,thrust:number) {
  const terrain=terrainFor(sys), origin=terrain.height(campX);
  let landscape=scenery.get(sys.seed);
  if(!landscape){landscape=makeLandscape(sys.seed,sys.hillHeight);scenery.set(sys.seed,landscape);if(scenery.size>8)scenery.delete(scenery.keys().next().value!);}
  const day=Math.max(0,Math.min(1,(lighting.sunAltitude+.14)/.45)), mars=!!sys.features.real;
  const mpp=Math.max(.08/dpr,(altitude+35)/(scene.height*.4));
  const x=scene.x+scene.width/2, y=scene.y+scene.height*.4;
  const size=Math.min(scene.height*.3,Math.max(50*dpr,7/mpp));
  const groundAtLaunch=y+size*.42+altitude/mpp;
  const groundY=(wx:number)=>groundAtLaunch-(terrain.height(wx)-origin)/mpp;
  const X=(wx:number)=>x+(wx-campX-alongTrack)/mpp;
  const mix=(a:number[],b:number[])=>`rgb(${a.map((v,i)=>Math.round(v+(b[i]-v)*day)).join(',')})`;
  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,mix([3,8,17],mars?[65,49,53]:[47,91,132]));sky.addColorStop(1,mix([18,26,38],mars?[194,139,101]:[190,205,210]));ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const sunX=w*.5+lighting.screenX*w*.6, sunY=groundAtLaunch-Math.sin(lighting.sunAltitude)*scene.height*1.8;
  if(lighting.sunAltitude>0){const glow=ctx.createRadialGradient(sunX,sunY,0,sunX,sunY,70*dpr);glow.addColorStop(0,'rgba(255,244,217,.95)');glow.addColorStop(.1,'rgba(249,231,192,.65)');glow.addColorStop(1,'rgba(239,210,172,0)');ctx.fillStyle=glow;ctx.fillRect(sunX-70*dpr,sunY-70*dpr,140*dpr,140*dpr);}
  for(const ridge of landscape.ridges){
    ctx.fillStyle=mix([24,34,46],mars?[114+ridge.haze*30,81+ridge.haze*28,67+ridge.haze*25]:[71+ridge.haze*40,91+ridge.haze*35,100+ridge.haze*30]);
    ctx.beginPath();ctx.moveTo(0,h);
    for(let px=0;px<=w+8*dpr;px+=8*dpr){const az=Math.PI/2+(px/w-.5)*1.2;ctx.lineTo(px,Math.min(h,groundAtLaunch-Math.tan(ridge.alt(az))*scene.height*4));}
    ctx.lineTo(w,h);ctx.closePath();ctx.fill();
  }
  ctx.beginPath();ctx.moveTo(0,h);
  for(let px=0;px<=w+5*dpr;px+=5*dpr){const wx=campX+alongTrack+(px-x)*mpp;ctx.lineTo(px,groundY(wx));}
  ctx.lineTo(w,h);ctx.closePath();
  const soil=ctx.createLinearGradient(0,groundAtLaunch,0,h);soil.addColorStop(0,mix([36,33,32],mars?[151,96,65]:[111,101,77]));soil.addColorStop(1,mix([10,15,20],mars?[68,44,32]:[43,48,42]));
  ctx.fillStyle=soil;ctx.fill();ctx.save();ctx.clip();
  surfaceTexture(ctx,'regolith',{x:0,y:0,width:w,height:h},36/mpp,X(0),groundAtLaunch,.45,.7);
  // Seeded bedding follows the same ground profile rather than a screen-fixed stripe.
  ctx.strokeStyle=day>.2?'rgba(31,29,25,.2)':'rgba(8,13,19,.25)';ctx.lineWidth=dpr;
  for(let layer=1;layer<7;layer++){ctx.beginPath();for(let px=0;px<w+8*dpr;px+=8*dpr){const wx=campX+alongTrack+(px-x)*mpp,py=groundY(wx)+(layer*6+(2*Math.sin(wx/17+layer)))/mpp;px?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.stroke();}
  ctx.restore();
  // Physical camp equipment is only visible while its real projected size permits it.
  if(altitude<350&&mpp<3/dpr){
    const hx=X(campX+32),hy=groundY(campX+32),hw=15/mpp;
    contactShadow(ctx,hx,hy,hw*.5,lighting);drawEquipment(ctx,'habitat',hx-hw*.5,hy-hw*.72,hw,hw,lighting.shade,-Math.sign(lighting.screenX||1),lighting);
    const ox=X(campX-26),oy=groundY(campX-26),ow=10/mpp;
    contactShadow(ctx,ox,oy,ow*.5,lighting);drawEquipment(ctx,'observatory',ox-ow*.5,oy-ow*.75,ow,ow,lighting.shade,-Math.sign(lighting.screenX||1),lighting);
  }
  if(altitude<70){contactShadow(ctx,x,groundY(campX+alongTrack),Math.max(7/mpp,size*.4),lighting);}
  if(thrust>0&&altitude<35){
    const strength=thrust*(1-altitude/35),time=now/1000;
    for(let i=0;i<18;i++){const life=(time*.7+i*.137)%1,side=i%2?1:-1,dx=side*(3+life*30)/mpp,dy=(Math.sin(life*Math.PI)*3)/mpp;
      ctx.fillStyle=`rgba(${mars?'169,117,77':'143,133,109'},${(1-life)*strength*.15})`;ctx.beginPath();ctx.ellipse(x+dx,groundY(campX+alongTrack)-dy,Math.max(2*dpr,life*8/mpp),Math.max(dpr,life*2/mpp),0,0,Math.PI*2);ctx.fill();}
  }
  return {x,y,size,mpp};
}
