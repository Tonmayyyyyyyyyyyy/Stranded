import { describe,expect,it } from 'vitest';
import { ADVENTURES,advanceAdventure,newAdventure,adventureResult,freshAdventures,keepAdventure,recorderPosition,ghostPosition,stations, type AdventureState, type AdventureControls } from '../src/game/adventures';
const input:AdventureControls={x:0,y:0,brake:false,throttle:0,action:false,aim:90,elevation:2,load:900};
const seconds=(s:AdventureState,n:number,u:Partial<AdventureControls>={})=>{for(let i=0;i<n*10;i++)s=advanceAdventure(s,{...input,...u},.1);return s;};
describe('nine hands-on crew adventures',()=>{
 it('requires meaningful actions, never idle completion',()=>{
   expect(new Set(ADVENTURES.map(a=>a.id)).size).toBe(9);
   for(const a of ADVENTURES){const s=seconds(newAdventure(a.id),300);expect(s.done,a.id).toBe(false);expect(adventureResult(s)).toBeNull();}
 });
 it('restores the same physical state and never advances while unloaded',()=>{
   const a=seconds(newAdventure('last-light'),20,{x:1}),restored=JSON.parse(JSON.stringify(a));
   expect(seconds(a,5,{brake:true})).toEqual(seconds(restored,5,{brake:true}));expect(advanceAdventure(a,input,0)).toBe(a);
 });
 it('needs pickup and a slow return to finish the rescue; charging obeys the lit window',()=>{
   let s={...newAdventure('last-light'),x:60,y:300};s=advanceAdventure(s,{...input,action:true},.1);expect(s.done).toBe(false);
   s=advanceAdventure({...s,x:500,y:170},{...input,action:true},.1);expect(s.stage).toBe(1);
   expect(advanceAdventure({...s,x:60,y:300,vx:2},{...input,action:true},.1).done).toBe(false);
   s=advanceAdventure({...s,x:60,y:300,vx:0},{...input,action:true},.1);expect(s.done).toBe(true);
   const before={...newAdventure('last-light'),x:270,y:65,energy:20};expect(seconds(before,10).energy).toBeGreaterThan(28);expect(seconds({...before,t:370},10).energy).toBeLessThan(20);
 });
 it('uses traction for braking and vibration for fragile transport',()=>{
   const ice=seconds({...newAdventure('blue-crossing'),x:220,y:90,vx:3},3,{brake:true}),rock=seconds({...newAdventure('blue-crossing'),x:40,y:90,vx:3},3,{brake:true});expect(ice.vx).toBeGreaterThan(rock.vx+1);
   const rough=seconds({...newAdventure('glass-garden'),stage:1,x:230,y:170,vx:4},5),smooth=seconds({...newAdventure('glass-garden'),stage:1,x:230,y:80,vx:4},5);expect(rough.integrity).toBeLessThan(smooth.integrity);
 });
 it('retains acquisition times and entered bearings for a moving source without inventing legacy dates',()=>{
   let s={...newAdventure('ghost-signal'),t:30};
   for(const p of stations){
     s={...s,x:p.x,y:p.y,vx:0,vy:0};
     for(let i=0;i<21;i++){
       const target=ghostPosition(s),aim=Math.atan2(target.x-s.x,s.y-target.y)*180/Math.PI;
       s=advanceAdventure(s,{...input,aim},.1);
     }
     s={...s,t:s.t+20};
   }
   expect(s.bearings).toHaveLength(3);
   s.bearings.forEach((b,i)=>{expect(b.at!).toBeGreaterThanOrEqual(32+i*22.1-1e-9);expect(b.at!).toBeLessThan(32.05+i*22.1);});
   const saved=JSON.parse(JSON.stringify(keepAdventure(freshAdventures(),s))).saves['ghost-signal'];
   expect(saved.bearings).toEqual(s.bearings);
   const legacy={...s,bearings:[{x:155,y:130,angle:-45}]};
   expect(keepAdventure(freshAdventures(),legacy).saves['ghost-signal']!.bearings[0].at).toBeUndefined();
 });
 it('gates photographs on site, steady aim and observing phase',()=>{
   const s={...newAdventure('dawn-vale'),t:145};expect(advanceAdventure(s,{...input,action:true},.1).done).toBe(false);
   const at={...s,x:390,y:105};expect(advanceAdventure(at,{...input,action:true,aim:20},.1).done).toBe(false);
   const frame=advanceAdventure(at,{...input,action:true,elevation:2.5},.1);expect(frame.done).toBe(true);expect(frame.frames).toHaveLength(1);
   let e={...newAdventure('eclipse-chase'),x:390,y:105,t:100};for(const t of [100,150,200])e=advanceAdventure({...e,t},{...input,action:true,elevation:22},.1);expect(e.done).toBe(true);expect(e.frames).toHaveLength(3);
 });
 it('requires a repaired, aligned array with a positive power margin',()=>{
   const s={...newAdventure('quiet-grid'),stage:2,x:440,y:100,t:100,energy:50};
   expect(seconds(s,11,{aim:0,load:900}).done).toBe(false);const done=seconds(s,11,{aim:100,load:500});expect(done.done).toBe(true);expect(done.energy).toBeGreaterThan(50);
 });
 it('models gravity, impulse expenditure and a safe landing envelope',()=>{
   const coast=seconds(newAdventure('night-landing'),2);expect(coast.vy).toBeCloseTo(-1-1.62*2,8);
   const hover=seconds({...newAdventure('night-landing'),vx:0,vy:0},2,{throttle:1.62/3.8});expect(hover.y).toBeCloseTo(140,8);expect(hover.impulse).toBeCloseTo(140-3.24,8);
   const landed=advanceAdventure({...newAdventure('night-landing'),x:300,y:.02,vx:0,vy:-.5},input,.1);expect(landed.done).toBe(true);
 });
 it('matches the analytic Hill solution without thrust and requires relative velocity to dock',()=>{
   const p=recorderPosition(0),s={...newAdventure('drift-recorder'),...p};const next=seconds(s,40),expected=recorderPosition(40);
   expect(next.x).toBeCloseTo(expected.x,1);expect(next.y).toBeCloseTo(expected.y,1);
   expect(advanceAdventure({...s,vx:5},{...input,action:true},.1).stage).toBe(0);expect(advanceAdventure(s,{...input,action:true},.1).stage).toBe(1);
 });
 it('requires all ice gates and saves bounded separate assistance results',()=>{
   let s={...newAdventure('blue-crossing'),x:550,y:90};expect(advanceAdventure(s,{...input,action:true},.1).done).toBe(false);
   s=advanceAdventure({...s,stage:3,handled:3},{...input,action:true},.1);expect(s.done).toBe(true);const p=keepAdventure(keepAdventure(freshAdventures(),s),s);expect(p.results).toHaveLength(1);expect(keepAdventure(p,{...s,assisted:true}).results).toHaveLength(2);
 });
});
