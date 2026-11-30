import { expect, it } from 'vitest';
import { discoveryProgress } from '../src/game/engagement';
import type { GameState, Reading } from '../src/game/store';
const reading:Reading={id:'r',key:'g',value:8.3,at:30,kept:true,note:'',pendulum:{length:1.5,period:2.7,swings:10,technique:{source:'manual',releaseId:'release',angle:5,turns:20}}};
it('advances only from kept manual evidence and actual field comparisons',()=>{
 const s={readings:[],predictions:[]} as Pick<GameState,'readings'|'predictions'>;
 expect(discoveryProgress(s).stage).toBe('measure');
 expect(discoveryProgress({...s,readings:[{...reading,kept:false}]}).stage).toBe('measure');
 expect(discoveryProgress({...s,readings:[{...reading,pendulum:{...reading.pendulum!,technique:{...reading.pendulum!.technique!,source:'echo'}}}]}).stage).toBe('measure');
 const measured={...s,readings:[reading]};expect(discoveryProgress(measured).stage).toBe('predict');
 const trial={id:'p',kind:'pendulum' as const,made:30,due:30,value:3,sigma:.2,fieldTrial:true as const};
 expect(discoveryProgress({...measured,predictions:[trial]}).stage).toBe('test');
 expect(discoveryProgress({...measured,predictions:[{...trial,result:{truth:3.4,points:0,z:2}}]}).stage).toBe('reflect');
 expect(reading.value).toBe(8.3);
});
