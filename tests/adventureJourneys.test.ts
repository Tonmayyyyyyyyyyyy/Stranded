import { expect,it } from 'vitest';
import { ADVENTURES, advanceAdventure, newAdventure, stations, iceGates, ghostPosition, recorderPosition, starAltitude, sunAngle, speed, type AdventureControls } from '../src/game/adventures';
const clamp=(x:number)=>Math.max(-1,Math.min(1,x));
for(const a of ADVENTURES)it(`completes ${a.id} using a continuous physical route`,()=>{
 let s=newAdventure(a.id),checkpoint=0;
 for(let i=0;i<12000&&!s.done&&!s.failed;i++){
 let x=60,y=300,vmax=4.5,brake=false,action=true,aim=90,elevation=starAltitude(s),throttle=0,load=500;
 if(a.id==='last-light'){if(s.stage===0){x=500;y=170;} else if(s.energy<20&&s.t<320){x=270;y=65;} }
 if(a.id==='glass-garden'){const route=[[500,70],[500,170],[500,70],[60,70],[60,300]];if(s.stage===0){x=route[checkpoint][0];y=route[checkpoint][1];if(checkpoint===0&&Math.hypot(x-s.x,y-s.y)<10)checkpoint=1;}else{checkpoint=Math.max(2,checkpoint);[x,y]=route[checkpoint];if(checkpoint<4&&Math.hypot(x-s.x,y-s.y)<10)checkpoint++;}}
 if(a.id==='ghost-signal'){const target=ghostPosition(s);if(s.stage<3){x=stations[s.stage].x;y=stations[s.stage].y;}else{x=target.x;y=target.y;}aim=Math.atan2(target.x-s.x,s.y-target.y)*180/Math.PI;}
 if(a.id==='dawn-vale'||a.id==='eclipse-chase'){x=390;y=105;}
 if(a.id==='quiet-grid'){x=s.stage===0?190:440;y=s.stage===0?290:100;aim=sunAngle(s);}
 if(a.id==='blue-crossing'){const gate=iceGates[s.stage];x=gate?.x??550;y=gate?.y??90;vmax=2;}
 if(a.id==='drift-recorder'){const p=recorderPosition(s.t);x=s.stage===0?p.x:60;y=s.stage===0?p.y:300;vmax=2;}
 const dx=x-s.x,dy=y-s.y,d=Math.hypot(dx,dy),acc=a.id==='blue-crossing'?.14:a.id==='drift-recorder'?.3:.45;
 const desired=Math.min(vmax,Math.sqrt(Math.max(0,d-3)*2*acc));
 let ux=clamp((dx/(d||1)*desired-s.vx)*2),uy=clamp((dy/(d||1)*desired-s.vy)*2);
 if(d<8&&!['drift-recorder','blue-crossing'].includes(a.id)){ux=0;uy=0;brake=true;}
 if(a.id==='night-landing'){ux=clamp(((300-s.x)*.12-s.vx)*1.5);uy=0;const descent=-Math.min(3,Math.sqrt(Math.max(0,s.y)*1.2));throttle=Math.max(0,Math.min(1,(1.62+(descent-s.vy)*1.5)/3.8));}
 const u:AdventureControls={x:ux,y:uy,aim,elevation,throttle,load,brake,action};s=advanceAdventure(s,u,.1);
 }
 expect(s.failed).toBe('');expect(s.done).toBe(true);expect(s.handled).toBeGreaterThan(0);expect(s.t).toBeLessThan(400);expect(speed(s)).toBeLessThan(2);
});
