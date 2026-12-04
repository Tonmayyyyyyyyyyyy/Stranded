import { DEG } from '../engine/constants';
import { unit, add, scale, type Vec3 } from '../engine/vec';
import { eclipseOffset, ghostPosition, iceGates, isCamera, isLander, isOrbital, recorderPosition, starAltitude, sunAngle, stations, type AdventureState } from '../game/adventures';
import { makeProjector, dirFromAltAz, type Projector } from './projection';
import { surfaceTexture } from './materials';
import { drawStarship } from './ship';

/** Enlarged survey symbols share the camp hardware's construction language.
 * These are plan symbols, not extra simulated bodies or measured dimensions. */
function planRover(ctx:CanvasRenderingContext2D,x:number,y:number,heading=0,scale=1) {
  ctx.save();ctx.translate(x,y);ctx.rotate(heading);ctx.scale(scale,scale);
  ctx.fillStyle='#151b1e';ctx.strokeStyle='#869899';ctx.lineWidth=.75;
  for(const axle of [-6,0,6])for(const side of [-1,1]){ctx.fillRect(axle-2,side*6-2,4,4);ctx.strokeRect(axle-2,side*6-2,4,4);}
  ctx.fillStyle='#8d948b';ctx.fillRect(-9,-5,18,10);ctx.strokeStyle='#bec5b8';ctx.strokeRect(-9,-5,18,10);
  ctx.fillStyle='#254758';ctx.fillRect(-5,-4,10,8);ctx.strokeStyle='#7396a3';
  for(const xx of [-2,2]){ctx.beginPath();ctx.moveTo(xx,-4);ctx.lineTo(xx,4);ctx.stroke();}
  ctx.fillStyle='#d2d5c8';ctx.fillRect(6,-2,5,4);ctx.fillStyle='#1c282d';ctx.fillRect(9,-1,2,2);ctx.restore();
}
function habitat(ctx:CanvasRenderingContext2D,x:number,y:number) {
  ctx.fillStyle='#777f7b';ctx.strokeStyle='#b8c5c1';ctx.lineWidth=1;
  ctx.beginPath();ctx.roundRect(x-17,y-10,34,20,7);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#414f54';for(const dx of [-9,0,9]){ctx.beginPath();ctx.moveTo(x+dx,y-9);ctx.lineTo(x+dx,y+9);ctx.stroke();}
  ctx.fillStyle='#233d4e';ctx.fillRect(x-8,y-6,16,12);ctx.fillStyle='#b7c0b6';ctx.fillRect(x+14,y-4,6,8);
}
function recorder(ctx:CanvasRenderingContext2D,x:number,y:number) {
  ctx.fillStyle='#909f9e';ctx.strokeStyle='#c0ccca';ctx.lineWidth=1;ctx.fillRect(x-6,y-4,12,8);ctx.strokeRect(x-6,y-4,12,8);
  ctx.fillStyle='#243c49';ctx.fillRect(x-3,y-2,6,3);ctx.strokeStyle='#9badae';ctx.beginPath();ctx.moveTo(x+5,y-4);ctx.lineTo(x+9,y-10);ctx.stroke();
}
function receiver(ctx:CanvasRenderingContext2D,x:number,y:number,bearing=90) {
  ctx.save();ctx.translate(x,y);ctx.rotate((bearing-90)*DEG);ctx.strokeStyle='#b2c2c1';ctx.lineWidth=1.4;
  ctx.beginPath();ctx.moveTo(-5,0);ctx.lineTo(10,0);ctx.moveTo(7,-7);ctx.quadraticCurveTo(-3,0,7,7);ctx.stroke();
  ctx.beginPath();ctx.arc(-5,0,3,0,Math.PI*2);ctx.fillStyle='#748a91';ctx.fill();ctx.restore();
}
function coreTray(ctx:CanvasRenderingContext2D,x:number,y:number,integrity:number) {
  ctx.fillStyle='#4e6366';ctx.strokeStyle='#bac8bd';ctx.lineWidth=1;ctx.fillRect(x-8,y-5,16,10);ctx.strokeRect(x-8,y-5,16,10);
  // Integrity is the actual exercise limit; no invented plant growth.
  ctx.fillStyle=integrity>0?'#a9c4b4':'#766f65';for(const xx of [-4,0,4])ctx.fillRect(x+xx-1,y-3,2,6);
}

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
  const p=P.project(star),alt=starAltitude(s),dpr=w/(ctx.canvas.clientWidth||w);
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
      c.save();c.clip();
      surfaceTexture(c,layer===2?'regolith':'rock',{x:0,y:0,width:w,height:h},w*(.3+layer*.15),-s.aim*P.scale*DEG,yH,.38+layer*.09,.7);
      // Broad geological structure follows the same seeded angular landscape.
      // It adds no ridge or sky body and cannot move eclipse contacts.
      c.strokeStyle=layer===0?'#d0c1a20f':'#141b1a26';c.lineWidth=Math.max(1,dpr*(1+layer));
      for(let band=0;band<7;band++){
        c.beginPath();
        for(let i=0;i<=80;i++){
          const az=(s.aim-10+i*.25)*DEG;
          const altitude=(-.1-band*.045+.025*Math.sin(az*42+s.seed+band)) * DEG;
          const q=P.project(dirFromAltAz(altitude,az));if(q)i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y);
        }
        c.stroke();
      }
      c.restore();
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
  const cssWidth=ctx.canvas.clientWidth||w,labelScale=Math.max(1,600/cssWidth),compact=cssWidth<520;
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
    ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,16,0,Math.PI*2);ctx.stroke();ctx.fillStyle=color;ctx.font=`${12*labelScale}px sans-serif`;ctx.textAlign='center';if(labels)ctx.fillText(text,x,y-22);
  };
  if(s.id==='last-light'){
    const edge=Math.max(15,Math.min(585,610-s.t*1.3));ctx.fillStyle='#02070bd1';ctx.fillRect(edge,15,585-edge,350);marker(270,65,'Ridge charger','#abc7b4');
  }
  ctx.strokeStyle='#a5bcba80';ctx.lineWidth=.7;ctx.beginPath();s.trace.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
  if(!land){
    marker(60,300,orbital?'Origin port':'Camp');
    if(orbital){ctx.strokeStyle='#a4bfc4';ctx.lineWidth=3;ctx.strokeRect(43,291,23,18);ctx.fillStyle='#344b57';ctx.fillRect(44,292,18,16);ctx.strokeStyle='#ccd5ce';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(67,295);ctx.lineTo(76,295);ctx.moveTo(67,305);ctx.lineTo(76,305);ctx.stroke();}
    else habitat(ctx,60,300);
  }
  if(s.id==='last-light'){
    // The charger is a mapped apparatus, not an invented sunlight source.
    ctx.fillStyle='#294653';ctx.strokeStyle='#a2b8ba';ctx.lineWidth=1;ctx.fillRect(255,59,30,12);ctx.strokeRect(255,59,30,12);
    ctx.beginPath();ctx.moveTo(270,59);ctx.lineTo(270,71);ctx.stroke();
    if(s.stage===0){marker(500,170,'Stranded rover');planRover(ctx,500,170);}
  }
  if(s.id==='glass-garden'){
    marker(500,170,'Greenhouse');habitat(ctx,500,170);if(s.stage===0)coreTray(ctx,500,170,s.integrity);
  }
  if(s.id==='ghost-signal'){
    stations.forEach((p,i)=>{marker(p.x,p.y,`${i<s.stage?'✓ ':''}Station ${i+1}`,i===s.stage?'#e4c598':'#9caaa9');ctx.fillStyle='#7f9294';ctx.fillRect(p.x-3,p.y-3,6,6);});
    ctx.strokeStyle='#9dbfb5';ctx.setLineDash([4,5]);s.bearings.forEach(b=>{ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x+600*Math.sin(b.angle*DEG),b.y-600*Math.cos(b.angle*DEG));ctx.stroke()});ctx.setLineDash([]);
    if(s.stage>=3&&!s.done){const p=ghostPosition(s);marker(p.x,p.y,'Decoded beacon');recorder(ctx,p.x,p.y);}
  }
  if(isCamera(s)){marker(390,105,'Observation ridge');ctx.strokeStyle='#a7b8b3';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(383,113);ctx.lineTo(390,101);ctx.lineTo(397,113);ctx.stroke();}
  if(s.id==='blue-crossing'){
    iceGates.forEach((p,i)=>{marker(p.x,p.y,`${i<s.stage?'✓ ':''}Gate ${i+1}`,i===s.stage?'#e4c598':'#9caaa9');ctx.fillStyle='#81b5cc';ctx.fillRect(p.x-17,p.y-4,3,8);ctx.fillRect(p.x+14,p.y-4,3,8);});
    marker(550,90,'Shelter');habitat(ctx,550,90);
  }
  if(s.id==='quiet-grid'){
    if(s.stage===0){marker(190,290,'Connector');recorder(ctx,190,290);}
    marker(440,100,'Solar array');ctx.save();ctx.translate(440,100);ctx.rotate((s.aim-90)*DEG);ctx.fillStyle='#243f50';ctx.fillRect(-12,-22,24,44);ctx.strokeStyle='#9aaab0';ctx.strokeRect(-12,-22,24,44);
    for(const yy of [-11,0,11]){ctx.beginPath();ctx.moveTo(-12,yy);ctx.lineTo(12,yy);ctx.stroke();}
    ctx.strokeStyle='#a9d3d1';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(30,0);ctx.stroke();ctx.restore();
    const sun=(sunAngle(s)-90)*DEG;ctx.strokeStyle='#d0c09b';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(440+Math.cos(sun)*44,100+Math.sin(sun)*44);ctx.lineTo(440+Math.cos(sun)*31,100+Math.sin(sun)*31);ctx.stroke();
    ctx.fillStyle=s.stage>=2?'#b3d4c8':'#5d6968';ctx.fillRect(435,125,10,7);
  }
  if(orbital&&s.stage===0){const p=recorderPosition(s.t);marker(p.x,p.y,'Recorder');recorder(ctx,p.x,p.y);}
  if(land){
    ctx.beginPath();ctx.moveTo(0,365);ctx.lineTo(600,365);ctx.lineTo(600,400);ctx.lineTo(0,400);ctx.closePath();ctx.fillStyle='#474b4a';ctx.fill();ctx.save();ctx.clip();surfaceTexture(ctx,'rock',{x:0,y:365,width:600,height:35},180,0,365,.8);ctx.restore();
    ctx.strokeStyle='#a8cbbf';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(288,363);ctx.lineTo(312,363);ctx.stroke();
    ctx.fillStyle='#d4dbbf';for(const xx of [285,315])ctx.fillRect(xx-1,359,2,5);
    drawStarship(ctx,s.x,365-s.y*1.8,0,22,{now:s.t*1000,legs:1,shield:false,thrust:s.impulse>0?thrust:0,lights:true,shade:.35});
  }else{
    const heading=Math.atan2(s.vy,s.vx);
    ctx.save();ctx.translate(s.x,s.y);ctx.rotate(heading);
    if(orbital)drawStarship(ctx,0,0,Math.PI/2,16,{now:s.t*1000,shield:false,shade:.15});
    else planRover(ctx,0,0);
    // Payload symbols disclose only the actual pickup stage. Their offset is
    // illustrative: this exercise has no independently integrated trailer.
    if(s.stage>0){
      if(s.id==='last-light'){ctx.strokeStyle='#c1c7bf';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-9,0);ctx.lineTo(-17,0);ctx.stroke();planRover(ctx,-25,0,0,.75);}
      if(s.id==='glass-garden')coreTray(ctx,-1,0,s.integrity);
      if(s.id==='drift-recorder'||s.id==='quiet-grid'&&s.stage===1)recorder(ctx,-8,-9);
    }
    ctx.restore();
    if(s.id==='ghost-signal'){receiver(ctx,s.x,s.y,s.aim);}
    if(isCamera(s)){
      const aim=(s.aim-90)*DEG;ctx.strokeStyle='#b6c9c6';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.x+Math.cos(aim)*23,s.y+Math.sin(aim)*23);ctx.stroke();
    }
    ctx.strokeStyle='#e1c194';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.x+s.vx*6,s.y+s.vy*6);ctx.stroke();
  }
  if(labels){ctx.fillStyle='#c0cbc8';ctx.font=`${10*labelScale}px sans-serif`;ctx.textAlign='left';ctx.fillText(land?(compact?'Side · height ×1.8 · marker enlarged':'Side view · vertical exaggeration ×1.8 · vehicle enlarged'):orbital?'Orbit frame · 50 m grid · markers enlarged':compact?'Plan · 50 m grid · markers enlarged':'Plan view · 50 m grid · north ↑ east → · vehicle markers enlarged',15,390);}
  ctx.restore();
}
