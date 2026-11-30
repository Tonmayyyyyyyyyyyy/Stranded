/** Actual observing-policy audit. Availability is necessary, not proof of a whole playable route. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { DAY, HOUR } from '../src/engine/constants';
import { generateSolvableSystem } from '../src/engine/solver';
import { opticalStatus, type OpticalMethod } from '../src/game/observing';
import { remoteRoverTrip, roverRange } from '../src/game/surfaceTravel';
import { economyFor } from '../src/game/economy';
import { useGame } from '../src/game/store';
import type { Difficulty } from '../src/engine/types';
const count = Number(process.argv[2] ?? 1);
if (!Number.isInteger(count) || count < 1 || count > 100) throw Error('Use 1–100 seeds per mode/chapter.');
const rows = [];
for (const difficulty of ['stargazer','cadet','navigator','astronomer','legend'] as Difficulty[]) for (let chapter=1;chapter<=9;chapter++) for(let seed=1;seed<=count;seed++) {
 const {system:sys}=generateSolvableSystem(seed,difficulty,chapter);
 useGame.getState().newGame(sys.seed,{...useGame.getState().settings,difficulty,survival:difficulty==='legend',sound:false},chapter);
 const state=useGame.getState();
 state.surface={...state.surface,economy:economyFor(state,0),roverBattery:roverRange(state)};
 const methods:OpticalMethod[]=['target-track','parallax','diameter'];
 if(sys.giant)methods.push('giant-track');
 const windows=methods.map(method=>{
  let first:number|null=null,available=0;
  // Uniformly spaced policy checks; the report retains the sampling resolution.
  const step=Math.max(HOUR,sys.lifeSupport/4000);
  for(let at=0;at<sys.lifeSupport;at+=step)if(opticalStatus(sys,state,at,method).ok){first??=at;available++;}
  return {method,firstDay:first===null?null:first/DAY,available,samples:Math.ceil(sys.lifeSupport/step),stepSeconds:step};
 });
 const attempts=[3e6,500e3,50e3].flatMap(baseline=>[0,DAY,3*DAY].map(at=>{
  const outward=remoteRoverTrip(state,0,baseline,{sys,at,heading:'parallax'});
  const arrived=at+outward.driveSeconds+outward.chargeSeconds;
  const returningState={...state,surface:{...state.surface,roverBattery:outward.finalCharge}};
  const back=remoteRoverTrip(returningState,baseline,0,{sys,at:arrived+DAY,heading:'parallax'});
  return {baseline,at,arrived,returnAt:arrived+DAY+back.driveSeconds+back.chargeSeconds,outward:outward.reachable!==false,back:back.reachable!==false};
 }));
 rows.push({roverAttempts:attempts,reachableRoundTrip:attempts.some(a=>a.outward&&a.back&&a.returnAt<sys.lifeSupport),requestedSeed:seed,seed:sys.seed,difficulty,chapter,windows,missing:windows.filter(w=>!w.available).map(w=>w.method)});
}
mkdirSync('work',{recursive:true});writeFileSync('work/accessible-route-audit.json',JSON.stringify({rules:12,seedsPerModeChapter:count,scope:'Sampled observing-policy availability and solar-charged 3000/500/50 km parallax round trips at three start times; baseline feasibility does not certify angular precision; inference scheduling, challenge combinations and full browser routes require separate evidence.',rows},null,2));
console.log(JSON.stringify({systems:rows.length,withMissingChannels:rows.filter(r=>r.missing.length).length,withoutSampledRoverRoundTrip:rows.filter(r=>!r.reachableRoundTrip).length,report:'work/accessible-route-audit.json'}));
