import { DEG } from '../engine/constants';
import { unit, add, scale, type Vec3 } from '../engine/vec';
import { eclipseOffset, ghostPosition, iceGates, isCamera, isLander, isOrbital, recorderPosition, starAltitude, stations, type AdventureState } from '../game/adventures';
import { makeProjector, dirFromAltAz, type Projector } from './projection';
import { drawEquipment, surfaceTexture } from './materials';
import { drawStarship } from './ship';

export const ADVENTURE_FIELD = 14 * DEG;
export const TRAINING_STAR_RADIUS = .25 * DEG;
export const TRAINING_MOON_RADIUS = .27 * DEG;
export function adventureLandmarks(s:AdventureState) {
  if(isLander(s))return [{name:'Landing pad',x:300,y:0}];
  const points=[{name:isOrbital(s)?'Origin port':'Camp',x:60,y:300}];
  if(isOrbital(s)){if(s.stage===0){const p=recorderPosition(s.t);points.push({name:'Recorder',x:p.x,y:p.y});}return points;}
  if((s.id==='last-light'||s.id==='glass-garden')&&s.stage===0)points.push({name:s.id==='last-light'?'Stranded rover':'Greenhouse',x:500,y:170});
  if(s.id==='last-light')points.push({name:'Ridge charger',x:270,y:65});
  if(isCamera(s))points.push({name:'Observation ridge',x:390,y:105});
  if(s.id==='ghost-signal'){points.push(...stations.map((p,i)=>({name:`Station ${i+1}`,...p})));if(s.stage>=3)points.push({name:'Decoded source beacon',...ghostPosition(s)});}
  if(s.id==='quiet-grid'){if(s.stage===0)points.push({name:'Connector',x:190,y:290});points.push({name:'Solar array',x:440,y:100});}
  if(s.id==='blue-crossing')points.push(...iceGates.map((p,i)=>({name:`Gate ${i+1}`,...p})),{name:'Shelter',x:550,y:90});
  return points;
}
/** One angular projection governs aim, disks and the horizon. In particular,
 * the eclipse's 0.25°/0.27° radii do not use a different pixels/degree scale. */
export function adventureCamera(s: Pick<AdventureState,'id'|'t'|'aim'|'elevation'>, w:number, h:number) {
  const P=makeProjector({az:s.aim*DEG,alt:s.elevation*DEG,fov:ADVENTURE_FIELD,w,h});
  const star=dirFromAltAz(starAltitude(s as AdventureState)*DEG,90*DEG);
  const right:Vec3=[Math.cos(90*DEG),-Math.sin(90*DEG),0];
  const offset=eclipseOffset(s as AdventureState)*DEG;
  const moon=unit(add(scale(star,Math.cos(offset)),scale(right,Math.sin(offset))));
  return {P,star,moon};
}
function disk(ctx:CanvasRenderingContext2D,P:Projector,d:Vec3,r:number,fill:string) {
  const right=unit([d[1],-d[0],0]);
  const up:Vec3=[right[1]*d[2],-right[0]*d[2],right[0]*d[1]-right[1]*d[0]];
  ctx.beginPath();
  for(let i=0;i<=64;i++){
    const a=i*Math.PI/32,ray=add(scale(d,Math.cos(r)),scale(add(scale(right,Math.cos(a)),scale(up,Math.sin(a))),Math.sin(r)));
    const p=P.project(ray);if(!p)continue;i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);
  }
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
}
const cameraBuffers=new WeakMap<HTMLCanvasElement,HTMLCanvasElement>();
export function drawAdventureCamera(ctx:CanvasRenderingContext2D,w:number,h:number,s:AdventureState,reticle=true) {
  let buffer=cameraBuffers.get(ctx.canvas);
  if(!buffer){buffer=document.createElement('canvas');cameraBuffers.set(ctx.canvas,buffer);}
  if(buffer.width!==w||buffer.height!==h){buffer.width=w;buffer.height=h;}
  const c=buffer.getContext('2d')!,{P,star,moon}=adventureCamera(s,w,h),eclipse=s.id==='eclipse-chase';
  const p=P.project(star),alt=starAltitude(s),dpr=w/600;
  if(eclipse){
    c.fillStyle='#030507';c.fillRect(0,0,w,h);
    disk(c,P,star,TRAINING_STAR_RADIUS,'#e3e0ce');
    disk(c,P,moon,TRAINING_MOON_RADIUS,'#030507');
  }else{
    const yH=P.project(dirFromAltAz(0,s.aim*DEG))?.y??h;
    const sky=c.createLinearGradient(0,0,0,Math.max(1,yH));
    sky.addColorStop(0,alt<0?'#172433':'#38576c');sky.addColorStop(.62,alt<0?'#5d4c50':'#9b9290');sky.addColorStop(1,'#d3b593');
    c.fillStyle=sky;c.fillRect(0,0,w,h);
    if(p){const glow=c.createRadialGradient(p.x,p.y,0,p.x,p.y,w*.2);glow.addColorStop(0,'rgba(255,225,173,.45)');glow.addColorStop(.2,'rgba(240,179,124,.14)');glow.addColorStop(1,'rgba(240,179,124,0)');c.fillStyle=glow;c.fillRect(0,0,w,h);}
    disk(c,P,star,TRAINING_STAR_RADIUS,'#f7e5bb');
    for(let layer=0;layer<3;layer++){
      c.beginPath();c.moveTo(0,h);
      for(let i=0;i<=100;i++){
        const az=(s.aim-10+i*.2)*DEG;
        const ridge=(.08+(.08+.025*layer)*Math.sin(az*27+s.seed)+.035*Math.sin(az*113+s.seed*3)-layer*.08)*DEG;
        const q=P.project(dirFromAltAz(ridge,az));if(q)c.lineTo(q.x,q.y);
      }
      c.lineTo(w,h);c.closePath();
      const soil=c.createLinearGradient(0,yH,0,h);soil.addColorStop(0,['#706c66','#55534e','#42433f'][layer]);soil.addColorStop(1,'#202925');c.fillStyle=soil;c.fill();
      c.save();c.clip();surfaceTexture(c,layer===2?'regolith':'rock',{x:0,y:0,width:w,height:h},w*(.3+layer*.15),-s.aim*P.scale*DEG,yH,.45+layer*.13,.7);c.restore();
    }
    // Stable angular terrain/pointing; no extra planets, invented stars or
    // altered contact geometry are painted in to manufacture a reward.
    const haze=c.createLinearGradient(0,yH-8*dpr,0,yH+30*dpr);haze.addColorStop(0,'rgba(207,180,153,0)');haze.addColorStop(.35,'rgba(207,180,153,.12)');haze.addColorStop(1,'rgba(207,180,153,0)');c.fillStyle=haze;c.fillRect(0,yH-8*dpr,w,38*dpr);
  }
  ctx.drawImage(buffer,0,0);
  if(eclipse&&p&&p.x>0&&p.x<w&&p.y>0&&p.y<h){
    // A real pixel crop of the same exposure, not a second idealized telescope.
    const crop=P.scale*(1.6*DEG),side=Math.min(w*.32,h*.72),x=w-side-10*dpr,y=10*dpr;
    ctx.fillStyle='#030507';ctx.fillRect(x-2*dpr,y-2*dpr,side+4*dpr,side+4*dpr);
    ctx.drawImage(buffer,p.x-crop/2,p.y-crop/2,crop,crop,x,y,side,side);
    ctx.strokeStyle='#56636a';ctx.lineWidth=dpr;ctx.strokeRect(x,y,side,side);
    ctx.fillStyle='#bdc8cb';ctx.font=`${10*dpr}px sans-serif`;ctx.textAlign='right';ctx.fillText('1.6° digital crop',x+side,y+side+14*dpr);
  }
  if(reticle){
    ctx.strokeStyle='#a9bfc5';ctx.lineWidth=dpr;ctx.beginPath();
    const x=w/2,y=h/2;ctx.moveTo(x-18*dpr,y);ctx.lineTo(x-7*dpr,y);ctx.moveTo(x+7*dpr,y);ctx.lineTo(x+18*dpr,y);ctx.moveTo(x,y-18*dpr);ctx.lineTo(x,y-7*dpr);ctx.moveTo(x,y+7*dpr);ctx.lineTo(x,y+18*dpr);ctx.stroke();
  }
  ctx.fillStyle='#c8d1d0';ctx.font=`${11*dpr}px sans-serif`;ctx.textAlign='left';ctx.fillText(`14° field · ${eclipse?'solar filter':'landscape camera'}`,10*dpr,h-10*dpr);
}

/** The field is a surveyed technical plan/side view, not a sky observation.
 * Positions, gates, shadow edge and path use the actual scenario coordinates. */
export function drawAdventureField(ctx:CanvasRenderingContext2D,w:number,h:number,s:AdventureState,labels=true,thrust=0) {
  ctx.save();ctx.scale(w/600,h/400);
  const land=isLander(s),orbital=isOrbital(s);
  ctx.fillStyle=land||orbital?'#080e17':'#434944';ctx.fillRect(0,0,600,400);
  if(!land&&!orbital){
    surfaceTexture(ctx,s.id==='blue-crossing'?'rock':'regolith',{x:0,y:0,width:600,height:400},300,s.seed%53,0,.9);
    ctx.fillStyle='#10181b80';ctx.fillRect(0,0,600,45);
    if(s.id==='blue-crossing'){
      ctx.save();ctx.beginPath();ctx.rect(160,75,320,255);ctx.clip();ctx.fillStyle='#758b91';ctx.fillRect(160,75,320,255);surfaceTexture(ctx,'ice',{x:160,y:75,width:320,height:255},220,0,0,.9);ctx.restore();
    }else{
      ctx.save();ctx.beginPath();ctx.rect(200,140,210,125);ctx.clip();surfaceTexture(ctx,'rock',{x:200,y:140,width:210,height:125},150,0,0,.9);ctx.restore();
    }
  }
  ctx.strokeStyle='#acbfc422';ctx.lineWidth=.65;ctx.beginPath();for(let x=50;x<600;x+=50){ctx.moveTo(x,15);ctx.lineTo(x,365)}for(let y=50;y<365;y+=50){ctx.moveTo(15,y);ctx.lineTo(585,y)}ctx.stroke();
  ctx.setLineDash([5,7]);ctx.strokeStyle='#acb7b480';ctx.strokeRect(15,15,570,350);ctx.setLineDash([]);
  const marker=(x:number,y:number,text:string,color='#e4c598')=>{
    ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,16,0,Math.PI*2);ctx.stroke();ctx.fillStyle=color;ctx.font='12px sans-serif';ctx.textAlign='center';if(labels)ctx.fillText(text,x,y-22);
  };
  if(s.id==='last-light'){
    const edge=Math.max(15,Math.min(585,610-s.t*1.3));ctx.fillStyle='#02070bd1';ctx.fillRect(edge,15,585-edge,350);marker(270,65,'Ridge charger','#abc7b4');
  }
  ctx.strokeStyle='#a5bcba80';ctx.lineWidth=.7;ctx.beginPath();s.trace.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
  if(!land)marker(60,300,orbital?'Origin port':'Camp');
  if((s.id==='last-light'||s.id==='glass-garden')&&s.stage===0){marker(500,170,s.id==='last-light'?'Rover':'Greenhouse');drawEquipment(ctx,s.id==='last-light'?'rover':'habitat',482,148,36,36);}
  if(s.id==='ghost-signal'){
    stations.forEach((p,i)=>marker(p.x,p.y,`${i<s.stage?'✓ ':''}Station ${i+1}`,i===s.stage?'#e4c598':'#9caaa9'));
    ctx.strokeStyle='#9dbfb5';ctx.setLineDash([4,5]);s.bearings.forEach(b=>{ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x+600*Math.sin(b.angle*DEG),b.y-600*Math.cos(b.angle*DEG));ctx.stroke()});ctx.setLineDash([]);
    if(s.stage>=3){const p=ghostPosition(s);marker(p.x,p.y,'Source');}
  }
  if(isCamera(s))marker(390,105,'Observation ridge');
  if(s.id==='blue-crossing'){iceGates.forEach((p,i)=>marker(p.x,p.y,`${i<s.stage?'✓ ':''}Gate ${i+1}`,i===s.stage?'#e4c598':'#9caaa9'));marker(550,90,'Shelter');}
  if(s.id==='quiet-grid'){
    if(s.stage===0)marker(190,290,'Connector');marker(440,100,'Solar array');ctx.save();ctx.translate(440,100);ctx.rotate(s.aim*DEG);ctx.fillStyle='#243f50';ctx.fillRect(-22,-12,44,24);ctx.strokeStyle='#9aaab0';ctx.strokeRect(-22,-12,44,24);ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(0,12);ctx.stroke();ctx.restore();
  }
  if(orbital&&s.stage===0){const p=recorderPosition(s.t);marker(p.x,p.y,'Recorder');ctx.fillStyle='#9eacae';ctx.fillRect(p.x-5,p.y-4,10,8);}
  if(land){
    ctx.beginPath();ctx.moveTo(0,365);ctx.lineTo(600,365);ctx.lineTo(600,400);ctx.lineTo(0,400);ctx.closePath();ctx.fillStyle='#474b4a';ctx.fill();ctx.save();ctx.clip();surfaceTexture(ctx,'rock',{x:0,y:365,width:600,height:35},180,0,365,.8);ctx.restore();
    ctx.strokeStyle='#a8cbbf';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(288,363);ctx.lineTo(312,363);ctx.stroke();
    drawStarship(ctx,s.x,365-s.y*1.8,0,22,{now:s.t*1000,legs:1,shield:false,thrust:s.impulse>0?thrust:0,lights:true,shade:.35});
  }else{
    ctx.save();ctx.translate(s.x,s.y);ctx.rotate(Math.atan2(s.vy,s.vx));
    if(orbital)drawStarship(ctx,0,0,Math.PI/2,16,{now:s.t*1000,shield:false,shade:.15});
    else {ctx.fillStyle='#172024';ctx.strokeStyle='#afc1c3';ctx.lineWidth=1;ctx.fillRect(-8,-5,16,10);ctx.strokeRect(-8,-5,16,10);ctx.fillStyle='#344e58';ctx.fillRect(2,-3,4,6);}
    ctx.restore();ctx.strokeStyle='#e1c194';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.x+s.vx*6,s.y+s.vy*6);ctx.stroke();
  }
  if(labels){ctx.fillStyle='#c0cbc8';ctx.font='10px sans-serif';ctx.textAlign='left';ctx.fillText(land?'Side view · 1.8 px/m height · vehicle enlarged':orbital?'Orbit frame · 50 m grid · vehicle markers enlarged':'Plan view · 50 m grid · north ↑ east → · vehicle markers enlarged',15,390);}
  ctx.restore();
}
