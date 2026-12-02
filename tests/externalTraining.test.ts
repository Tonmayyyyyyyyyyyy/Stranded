import { expect,it,vi } from 'vitest';
import { clock,setWarp } from '../src/game/clock';
import { hasRecordedRetrogradeLoop } from '../src/game/observedMotion';
import { DAY,DEG } from '../src/engine/constants';
import { useGame } from '../src/game/store';
import { resumeRecap } from '../src/game/resumeRecap';
import { STEPS } from '../src/ui/tutorial/steps';
import { sendFromReadings } from '../src/game/tutorial';
import { finishSchoolExercise } from '../src/ui/tutorial/schoolPractice';
import { reviewEvidence } from '../src/game/evidenceReview';

it('keeps both paused and running states when the selected warp changes',()=>{
 const before={paused:clock.paused,warpIndex:clock.warpIndex};
 try{for(const paused of [true,false]){clock.paused=paused;setWarp(5);expect(clock.paused).toBe(paused);expect(clock.warpIndex).toBe(5);}}finally{Object.assign(clock,before);}
});
it('requires independent releases rather than three revisions to pass the repeat goal',()=>{
 const s=useGame.getState(),goal=STEPS.find(x=>x.id==='pend-repeat')!;
 const readings=Array.from({length:3},(_,i)=>({id:`g-${i}`,at:i,key:'g' as const,value:9.8,kept:true,note:'timing',pendulum:{length:1.5,period:2.46,technique:{source:'manual',releaseId:'one-release',angle:6,turns:30}}}));
 expect(goal.done!({...s,readings} as never)).toBe(false);
 expect(goal.done!({...s,readings:readings.map((r,i)=>({...r,pendulum:{...r.pendulum,technique:{...r.pendulum.technique,releaseId:`release-${i}`}}}))} as never)).toBe(true);
});
it('recognizes an observed loop rather than inferring missing sightings from time',()=>{
 const log=(v:number[])=>v.map((x,i)=>({at:i*DAY,v:x*DEG}));
 expect(hasRecordedRetrogradeLoop(log([1,2,3,4,5,6,7,8,9,10]))).toBe(false);
 expect(hasRecordedRetrogradeLoop(log([5,4,3,2,3,4]))).toBe(false);
 expect(hasRecordedRetrogradeLoop(log([1,2,3,2,1,2,3]))).toBe(true);
});
it('identifies a saved camera-rover drive and does not display inactive survival inventory as remaining supplies',()=>{
 const s=useGame.getState(),recap=resumeRecap({...s,settings:{...s.settings,freeRoam:false,survival:false},rover:{dist:0,target:3000e3,departAt:0,arriveAt:30*DAY}},10*DAY);
 expect(recap.rover).toContain('Camera rover driving to 3000 km');expect(recap.rover).toContain('20.0 days remaining');expect(recap.supplies).toContain('Fixed expedition deadline');
});
it('keeps dated angular observations separate in teaching helpers as well as the player sender',()=>{
 const s=useGame.getState();vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{},removeItem:()=>{}});
 try{useGame.setState({readings:[{id:'a',key:'alpha2',kept:true,value:28.3,at:100*DAY,note:''},{id:'b',key:'alpha2',kept:true,value:18,at:150*DAY,note:''}]});sendFromReadings('alpha2',.02);expect(useGame.getState().sheet.alpha2).toMatchObject({value:18,at:150*DAY});}finally{useGame.setState(s);vi.unstubAllGlobals();}
});
it('labels Basic Training assistance from automatic counting even when no teaching helper was pressed',()=>{
 const s=useGame.getState();vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{},removeItem:()=>{}});
 try{
  useGame.setState({practiceReturn:null,schoolSession:{id:'basic',start:0,end:STEPS.length-1,completedSteps:STEPS.map(step=>step.id),assisted:false},readings:[{id:'counted',key:'g',at:1,value:9.8,kept:true,note:'',pendulum:{length:1.5,period:2.46,technique:{source:'manual',releaseId:'one',angle:6,turns:20,counter:'automatic'}}}] as never});
  finishSchoolExercise();expect(useGame.getState().training['exercise:basic']?.assisted).toBe(true);expect(useGame.getState().schoolRewards.patches['exercise:basic'].assisted).toBe(true);
 }finally{useGame.setState(s);vi.unstubAllGlobals();}
});
it('does not recommend a fictitious cross-date angular mean in crew evidence review',()=>{
 const s=useGame.getState(),review=reviewEvidence({...s,sheet:{alpha2:{value:18*DEG/3600,sigma:DEG/3600,at:150*DAY}},readings:[{id:'a',key:'alpha2',kept:true,value:28.3*DEG/3600,at:100*DAY,note:''},{id:'b',key:'alpha2',kept:true,value:18*DEG/3600,at:150*DAY,note:''}]},'alpha2','standard')!;
 expect(review.facts.join(' ')).not.toContain('23.15');expect(review.facts.join(' ')).not.toContain('average');expect(review.next.join(' ')).toContain('one dated observation');
});
