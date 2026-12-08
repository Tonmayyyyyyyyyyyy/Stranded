/** Optional crew simulations. Distances/metres, time/seconds, velocities/m/s.
 * Surface vehicles use a bounded low-speed traction model. Orbital recovery uses
 * planar Hill equations about a circular reference orbit; the camera scenarios
 * use angular geometry. No worksheet truth, campaign resources or score enter. */
export type AdventureId='last-light'|'ghost-signal'|'dawn-vale'|'glass-garden'|'night-landing'|'quiet-grid'|'eclipse-chase'|'drift-recorder'|'blue-crossing';
export interface Adventure {id:AdventureId;title:string;crew:'vale'|'ada'|'tomas'|'june';tag:string;intro:string;goal:string;science:string;epilogue:string;}
export const ADVENTURES:Adventure[]=[
 {id:'last-light',title:'Last Light',crew:'tomas',tag:'Recovery · route finding',intro:'“That rover has our oldest soil cores. We have daylight enough for a careful rescue. Find the charging ridge if the battery runs low.”',goal:'Drive to the stranded rover, couple below 0.7 m/s, then tow it home. The shadow advances from the east; the ridge charger stays sunlit longer.',science:'A moving terrain shadow removes solar charging, not battery power. Towing raises traction work; slow docking protects the coupling. Drive reserve and ridge charging are normalized exercise values, not a battery specification. The local shadow speed is prescribed for this exercise.',epilogue:'Saquibus opens the first core sleeve. “A whole valley in a little tube. I was hoping we would get this one back.”'},
 {id:'ghost-signal',title:'The Ghost Signal',crew:'june',tag:'Listening · triangulation',intro:'“It repeats every few seconds. I don’t think it is calling us. I think it is waiting for somebody to listen from the right place.”',goal:'Stop and aim the dish from three stations. Hold a strong signal for two seconds at each. Compare the timed bearings, then home on the decoded position beacon and retrieve the recorder.',science:'Directional reception measures bearing, not distance. Three spatially separated, dated bearings constrain the moving source’s region; they are not a simultaneous position fix. The third station unlocks its transmitted position beacon. A small surveying drone carries the recorder.',epilogue:'Freyr plays the recovered message: a field team laughing as rain hits their shelter. “An ordinary afternoon. That is what they chose to keep.”'},
 {id:'dawn-vale',title:'A Dawn for Tabakova',crew:'vale',tag:'Scouting · photography',intro:'“I have navigation reports enough for a lifetime. Bring me a horizon I can remember when the pod closes.”',goal:'Scout the marked eastern ridge. Stop, aim the camera at the rising star and take a steady frame while its altitude is between 1° and 5°.',science:'The exercise shows a local linear approximation to sunrise: altitude changes with time. This is a fictional sky study, not a photograph of the campaign system. Camera azimuth and altitude must both fit the frame.',epilogue:'Tabakova leaves the image beside her watch roster. “Now the next watch has somewhere to begin.”'},
 {id:'glass-garden',title:'The Glass Garden',crew:'ada',tag:'Delicate transport · geology',intro:'“These culture tubes are the start of a greenhouse. The short route crosses broken ground. I would prefer to receive the plants alive.”',goal:'Collect the tray at the greenhouse marker. Carry it home, keep vibration low over rough ground, and brake gently before docking.',science:'Surface roughness and speed increase vibration; longitudinal acceleration also loads the tray. Smooth detours trade distance for lower handling stress. Tube integrity is an illustrative engineering limit.',epilogue:'Akeem seats the tray under a warm lamp. “Not a forest yet. But it is a very good beginning.”'},
 {id:'night-landing',title:'The Lantern Landing',crew:'vale',tag:'Landing · engine control',intro:'“The pad lights are all you have down there. Cancel your sideways drift first. I will keep the descent callouts short.”',goal:'Fly the descent with lateral thrust and a variable main engine. Touch down within 12 m of the lit pad, below 2 m/s vertically and 1 m/s sideways.',science:'Vacuum descent under constant 1.62 m/s² gravity with bounded thrust acceleration. Horizontal and vertical momentum are independent. The remaining thrust Δv is a budget in m/s, equal to integrated thrust acceleration; it is not propellant mass or impulse in N·s.',epilogue:'The hatch opens onto silent ground. Tabakova taps the pad outline on the display. “Exactly where we can find you.”'},
 {id:'quiet-grid',title:'The Quiet Grid',crew:'tomas',tag:'Repair · power management',intro:'“The lamps are dimming. The battery is healthy; the panel is pointing at yesterday’s sky. Get the spare connector and meet me at the mast.”',goal:'Collect the connector, reach the array, align it with the moving sun and reduce the optional load until generation exceeds demand. Hold a stable supply for ten seconds.',science:'Solar output follows P = P₀ max(0, cos θ). Battery energy integrates generation minus demand in Wh. The 600 W pump is essential; the optional 0–900 W load is adjustable. Repair needs a physical visit.',epilogue:'The cabin windows brighten. Saquibus leaves the spare connector in a labelled drawer. “Tomorrow’s emergency just got a little less interesting.”'},
 {id:'eclipse-chase',title:'Under the Moving Shadow',crew:'june',tag:'Field astronomy · photography',intro:'“We can predict where the shadow goes. We still have to get there. Bring back the geometry, not just a dark photograph.”',goal:'Reach the observation ridge and photograph ingress (70–125 s), near maximum (140–160 s), and egress (175–230 s). Centre the filtered star and stop for each exposure.',science:'A synthetic, central eclipse uses angular discs: a moon of radius 0.27° crosses a star of radius 0.25°. Three timed frames record changing overlap. The instrument is a filtered camera; never look directly at a real Sun.',epilogue:'Freyr aligns the three frames. “There. You can see the orbit moving through them.”'},
 {id:'drift-recorder',title:'The Drifting Recorder',crew:'ada',tag:'Orbital rendezvous · relative motion',intro:'“The recorder is still transmitting. Approach gently; its memory is worth more than a dramatic intercept.”',goal:'Use small thruster pulses to match the recorder’s motion within 10 m and 0.6 m/s. Collect it, then return to the origin port below 0.8 m/s.',science:'Planar Hill equations in a local orbit frame: x″ = 3n²x + 2ny′ + ax; y″ = −2nx′ + ay, n = 0.0011 rad/s. There is no friction or brake in orbit. This short-range model assumes a circular reference orbit.',epilogue:'Akeem checks the recovered environmental log. “The missing hours are back. Now we can learn what happened.”'},
 {id:'blue-crossing',title:'The Blue Crossing',crew:'june',tag:'Ice driving · momentum',intro:'“Follow the blue poles across the shelf. Small changes before the turn. The ice does not care how hard you ask it to stop.”',goal:'Drive through the three survey gates in order, stop within 22 m of the far shelter below 0.7 m/s, then press E or Check in at shelter to finish. Ice offers much less traction than rock; enter the turns slowly.',science:'The ice zone reduces both acceleration and braking. Momentum cannot be cancelled instantly; stopping distance is approximately v²/(2a). Marked routes avoid the fragile edge.',epilogue:'Freyr plants the final route flag. “The next crossing will be easier. Because somebody came first.”'},
];
export const ADVENTURE_VERSION=1;
export interface AdventureState {id:AdventureId;version:number;seed:number;t:number;x:number;y:number;vx:number;vy:number;energy:number;impulse:number;integrity:number;stage:number;hold:number;travel:number;handled:number;aim:number;elevation:number;load:number;assisted:boolean;done:boolean;failed:string;note:string;trace:[number,number][];frames:{at:number;aim:number;elevation:number}[];bearings:{x:number;y:number;angle:number;at?:number}[];}
export interface AdventureControls {x:number;y:number;brake:boolean;throttle:number;action:boolean;aim:number;elevation:number;load:number;}
export interface AdventureResult {id:AdventureId;seed:number;version:number;stars:number;assisted:boolean;elapsed:number;energy:number;integrity:number;travel:number;frames:AdventureState['frames'];trace:[number,number][];}
export interface AdventureProfile {saves:Partial<Record<AdventureId,AdventureState>>;results:AdventureResult[];}
export const freshAdventures=():AdventureProfile=>({saves:{},results:[]});
export const isLander=(s:AdventureState)=>s.id==='night-landing';
export const isOrbital=(s:AdventureState)=>s.id==='drift-recorder';
export const isCamera=(s:AdventureState)=>s.id==='dawn-vale'||s.id==='eclipse-chase';
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export const angleDifference=(a:number,b:number)=>Math.atan2(Math.sin((a-b)*Math.PI/180),Math.cos((a-b)*Math.PI/180))*180/Math.PI;
export const speed=(s:AdventureState)=>Math.hypot(s.vx,s.vy);
export const ghostPosition=(s:AdventureState)=>({x:420+20*Math.sin(s.t/30+s.seed),y:180+15*Math.cos(s.t/30+s.seed)});
export const stations=[{x:155,y:130},{x:300,y:300},{x:430,y:90}];
export const iceGates=[{x:210,y:280},{x:325,y:150},{x:440,y:280}];
export const sunAngle=(s:AdventureState)=>90+12*Math.sin(s.t/100);
export const starAltitude=(s:AdventureState)=>s.id==='dawn-vale'?-4+s.t*.045:22;
export const eclipseOffset=(s:AdventureState)=>(s.t-150)*.0065;
export const iceAt=(x:number,y:number)=>x>160&&x<480&&y>75&&y<330;
export const roughAt=(x:number,y:number)=>x>200&&x<410&&y>140&&y<265;
export const near=(s:AdventureState,x:number,y:number,r=16)=>Math.hypot(s.x-x,s.y-y)<r;
export function newAdventure(id:AdventureId,seed=1):AdventureState {
 return {id,seed:seed>>>0,version:ADVENTURE_VERSION,t:0,x:id==='night-landing'?245:60,y:id==='night-landing'?140:300,vx:id==='night-landing'?1.8:0,vy:id==='night-landing'?-1:0,energy:id==='last-light'?50:100,impulse:id==='night-landing'?140:110,integrity:100,stage:0,hold:0,travel:0,handled:0,aim:90,elevation:id==='eclipse-chase'?22:2,load:900,assisted:false,done:false,failed:'',note:'Ready when you are. Start the clock when your route is clear.',trace:[],frames:[],bearings:[]};
}
/** Stable, deterministic fixed maximum substeps; one press cannot repeat an action. */
export function advanceAdventure(old:AdventureState,input:AdventureControls,seconds:number):AdventureState {
 if(old.done||old.failed||!Number.isFinite(seconds)||seconds<=0)return old;
 let s={...old,trace:[...old.trace],frames:[...old.frames],bearings:[...old.bearings]};
 const duration=Math.min(seconds,1),steps=Math.ceil(duration/.025),dt=duration/steps;
 for(let k=0;k<steps&&!s.done&&!s.failed;k++)s=step(s,{...input,action:input.action&&k===0},dt);
 return s;
}
function step(s:AdventureState,u:AdventureControls,dt:number):AdventureState {
 const wasT=s.t,oldX=s.x,oldY=s.y,oldV=speed(s),wasNote=s.note;s.t+=dt;s.aim=Number.isFinite(u.aim)?u.aim:s.aim;s.elevation=clamp(u.elevation,-10,60);s.load=clamp(u.load,0,900);
 const ux=clamp(u.x,-1,1),uy=clamp(u.y,-1,1),norm=Math.max(1,Math.hypot(ux,uy));
 if(isLander(s)){
   const thrust=s.impulse>0?clamp(u.throttle,0,1)*3.8:0,side=s.impulse>0?ux*.8:0;
   s.vx+=side*dt;s.vy+=(thrust-1.62)*dt;s.impulse=Math.max(0,s.impulse-(Math.abs(side)+thrust)*dt);
 }else if(isOrbital(s)){
   const n=.0011,ax=s.impulse>0?ux/norm*.35:0,ay=s.impulse>0?uy/norm*.35:0;
   const vx=s.vx,vy=s.vy;s.vx+=(3*n*n*(s.x-60)+2*n*vy+ax)*dt;s.vy+=(-2*n*vx+ay)*dt;s.impulse=Math.max(0,s.impulse-Math.hypot(ax,ay)*dt);
 }else{
   const ice=s.id==='blue-crossing'&&iceAt(s.x,s.y),rough=roughAt(s.x,s.y),load=s.stage>0&&(s.id==='last-light'||s.id==='glass-garden');
   const traction=ice?.14:rough?.45:.85;
   if(s.energy>0){s.vx+=ux/norm*traction*(load?.72:1)*dt;s.vy+=uy/norm*traction*(load?.72:1)*dt;}
   const drag=(u.brake?traction:ice?.012:.07)*dt,vel=speed(s),scale=vel?Math.max(0,vel-drag)/vel:0;s.vx*=scale;s.vy*=scale;
   const v=speed(s);if(v>5){s.vx*=5/v;s.vy*=5/v;}
   s.energy=Math.max(0,s.energy-(.009+Math.hypot(ux,uy)*.015+speed(s)*(load?.042:.025))*dt);
   if(s.id==='glass-garden'&&s.stage>0)s.integrity=Math.max(0,s.integrity-((rough?Math.max(0,speed(s)-1.3)**2*.55:0)+Math.max(0,Math.abs(speed(s)-oldV)/dt-.55)*.8)*dt);
   if(s.id==='last-light'){
     const lit=s.x<610-s.t*1.3;
     if(lit)s.energy=Math.min(100,s.energy+.025*dt);
     if(near(s,270,65,24)&&s.t<360&&speed(s)<.3)s.energy=Math.min(100,s.energy+.85*dt);
   }
 }
 s.x+=s.vx*dt;s.y+=s.vy*dt;s.travel+=Math.hypot(s.x-oldX,s.y-oldY);
 if(!isLander(s)){
   // Visible mapped operating area. Crossing the marked edge stops the vehicle;
   // no hidden wall and no damage penalty for accessibility.
   if(s.x<15||s.x>585||s.y<15||s.y>365){if(isOrbital(s)){s.failed='Left the marked rendezvous exercise area. Your drift is preserved; use counter-thrust earlier on the next attempt.';return s;}s.x=clamp(s.x,15,585);s.y=clamp(s.y,15,365);s.vx=0;s.vy=0;s.note='Marked survey boundary reached. Turn back into the mapped area.';}
 }
 if(Math.floor(s.t/2)!==Math.floor(wasT/2))s.trace=[...s.trace,[s.x,s.y] as [number,number]].slice(-360);
 const stopped=speed(s)<.7;
 if(s.id==='last-light'||s.id==='glass-garden'){
   if(u.action&&s.stage===0&&near(s,500,170)&&stopped){s.stage=1;s.handled++;s.note=s.id==='last-light'?'Coupling secured. Take the rover home; the ridge can recharge you.':'Tray secured. The smooth northern or southern detour protects the cultures.';}
   if(u.action&&s.stage===1&&near(s,60,300)&&stopped){s.done=true;s.note='Payload safely delivered.';}
 }else if(s.id==='ghost-signal'){
   const target=ghostPosition(s),bearing=Math.atan2(target.x-s.x,s.y-target.y)*180/Math.PI;
   if(s.stage<3){const p=stations[s.stage];const lock=near(s,p.x,p.y,20)&&speed(s)<.25&&Math.abs(angleDifference(s.aim,bearing))<6;
     s.hold=lock?s.hold+dt:0;if(s.hold>=2){s.bearings.push({x:s.x,y:s.y,angle:s.aim,at:s.t});s.stage++;s.hold=0;s.handled++;s.note=s.stage<3?'Bearing stored. Move to the next station.':'Three timed bearings acquired; the drone’s position beacon is decoded. Follow it and recover the recorder slowly.';}
   }else if(u.action&&near(s,target.x,target.y,24)&&stopped){s.done=true;s.note='Signal recorder recovered.';}
 }else if(isCamera(s)){
   const inPosition=near(s,390,105,24),steady=speed(s)<.25,aimed=Math.abs(angleDifference(s.aim,90))<4&&Math.abs(s.elevation-starAltitude(s))<3;
   if(u.action){
     let good=inPosition&&steady&&aimed;
     if(s.id==='dawn-vale')good=good&&starAltitude(s)>=1&&starAltitude(s)<=5;
     else good=good&&(s.stage===0?s.t>=70&&s.t<125:s.stage===1?s.t>=140&&s.t<=160:s.t>175&&s.t<=230);
     if(good){s.frames.push({at:s.t,aim:s.aim,elevation:s.elevation});s.stage++;s.handled++;s.done=s.id==='dawn-vale'||s.stage===3;s.note=s.done?'Observation sequence safely recorded.':'Frame stored. Watch the changing angular overlap for the next exposure.';}
     else s.note=!inPosition?'Scout the marked ridge for a clear horizon.':!steady?'Brake and settle before exposing.':!aimed?'Centre the star in azimuth and altitude.':'The requested observing window is not open. Pause to review the schedule.';
   }
   if(!s.done&&(s.id==='dawn-vale'?starAltitude(s)>5:s.t>230))s.failed='The observing window has passed. Your route and frames are kept here; retry the same conditions when ready.';
 }else if(isLander(s)){
   if(s.y<=0){s.y=0;const pad=Math.abs(s.x-300);s.done=pad<=12&&Math.abs(s.vx)<1&&Math.abs(s.vy)<2;
     s.integrity=clamp(100-Math.abs(s.vy)*10-Math.abs(s.vx)*12-pad,0,100);s.handled=1;
     s.note=`Touchdown: vertical ${Math.abs(s.vy).toFixed(2)} m/s, sideways ${Math.abs(s.vx).toFixed(2)} m/s, pad error ${pad.toFixed(1)} m.`;
     if(!s.done)s.failed='Landing outside the safe envelope. Review the touchdown measurements and retry; no campaign resources were lost.';
   }
 }else if(s.id==='quiet-grid'){
   const output=s.stage>=2?1800*Math.max(0,Math.cos(angleDifference(s.aim,sunAngle(s))*Math.PI/180)):0;
   s.energy=clamp(s.energy+(output-600-s.load)*dt/3600,0,100);
   if(u.action&&s.stage===0&&near(s,190,290)&&stopped){s.stage=1;s.handled++;s.note='Connector stowed. Drive to the array.';}
   else if(u.action&&s.stage===1&&near(s,440,100)&&stopped){s.stage=2;s.handled++;s.note='Connector fitted. Align the array and balance the optional load.';}
   const balanced=s.stage===2&&near(s,440,100,28)&&speed(s)<.3&&output>600+s.load+80;
   s.hold=balanced?s.hold+dt:0;if(s.hold>=10){s.done=true;s.note='A stable surplus is feeding the battery.';}
 }else if(isOrbital(s)){
   // Recorder exact free Hill solution from x0=240m,y0=-110m,vx0=0,vy0=.12m/s.
   const p=recorderPosition(s.t),relative=Math.hypot(s.vx-p.vx,s.vy-p.vy);
   if(u.action&&s.stage===0&&near(s,p.x,p.y,10)&&relative<.6){s.stage=1;s.handled++;s.note='Recorder secured. Return to the origin port and match its velocity.';}
   else if(u.action&&s.stage===1&&near(s,60,300,12)&&speed(s)<.8){s.done=true;s.note='Recorder and crew safely docked.';}
   else if(u.action)s.note=`Docking requires position AND velocity agreement. Relative speed ${relative.toFixed(2)} m/s.`;
 }else if(s.id==='blue-crossing'){
   const p=iceGates[s.stage];if(p&&near(s,p.x,p.y,23)){s.stage++;s.handled++;s.note='Survey gate crossed. Plan your braking before the next turn.';}
   if(s.stage===3&&u.action&&near(s,550,90,22)&&stopped){s.done=true;s.note='Crossing surveyed; shelter reached.';}
 }
 if(u.action&&!s.done&&!s.failed&&s.note===wasNote) s.note=s.id==='ghost-signal'&&s.stage<3?'Stop at the active station, sweep the receiver and hold the strongest signal for two seconds.':s.id==='blue-crossing'&&s.stage<3?'Pass all three survey gates in order before checking in at the shelter.':!stopped?'Brake below 0.7 m/s before collecting or docking.':'Move inside the marked collection, connector or docking circle, then press E again.';
 if(s.integrity<=0&&!s.done)s.failed='The cultures exceeded their vibration limit. Try a smoother route or a lower speed across broken ground.';
 // Recovery remains optional, with a preserved attempt and a free retry.
 if(s.energy<=0&&!isOrbital(s)&&!isLander(s)&&s.id!=='quiet-grid'&&speed(s)<.02)s.failed='Vehicle battery depleted. Review the route and retry with the same conditions.';
 return s;
}
export function recorderPosition(t:number){const n=.0011,x0=240,y0=-110,vy0=.12,c=Math.cos(n*t),sn=Math.sin(n*t);return {x:60+(4-3*c)*x0+2*(1-c)*vy0/n,y:300+y0+6*(sn-n*t)*x0+(4*sn-3*n*t)*vy0/n,vx:3*n*sn*x0+2*sn*vy0,vy:6*n*(c-1)*x0+(4*c-3)*vy0};}
export function adventureResult(s:AdventureState):AdventureResult|null {
 if(!s.done||!s.handled)return null;
 const quality=s.id==='glass-garden'?s.integrity:s.id==='night-landing'?s.integrity:s.id==='drift-recorder'?s.impulse/110*100:s.energy;
 return {id:s.id,seed:s.seed,version:s.version,stars:quality>=80?3:quality>=50?2:1,assisted:s.assisted,elapsed:s.t,energy:s.energy,integrity:s.integrity,travel:s.travel,frames:s.frames,trace:s.trace};
}
export function keepAdventure(profile:AdventureProfile,s:AdventureState):AdventureProfile {
 const result=adventureResult(s),results=[...profile.results];
 if(result){const i=results.findIndex(r=>r.id===s.id&&r.seed===s.seed&&r.version===s.version&&r.assisted===s.assisted);if(i<0)results.push(result);else if(result.stars>results[i].stars||result.stars===results[i].stars&&result.energy>results[i].energy)results[i]=result;}
 return {saves:{...profile.saves,[s.id]:s},results};
}
