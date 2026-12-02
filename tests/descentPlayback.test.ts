import { expect,it } from 'vitest';
import { fullThrustBrakingHeight,quietDescentRate,type QuietDescent } from '../src/game/descentPlayback';
const stable:QuietDescent={requested:true,stage:'descent',height:1500,vx:0,vy:-15,tilt:0,spin:0,thrust:26,gravity:10,fuel:1500,chute:'open',throttle:0,steering:false,autonomous:false};
it('leaves generous real-time braking notice and immediately respects manual input',()=>{
 expect(fullThrustBrakingHeight(-15,26,10)).toBeCloseTo(7.03125,10);
 expect(quietDescentRate(stable)).toBe(4);
 for(const patch of [{requested:false},{height:350},{steering:true},{throttle:.01},{tilt:.2},{spin:.1},{vx:13},{vy:1},{chute:'stowed'},{fuel:0},{autonomous:true},{height:NaN},{thrust:9},{stage:'landed'}])expect(quietDescentRate({...stable,...patch})).toBe(1);
 expect(quietDescentRate({...stable,height:900,vy:-100})).toBe(1);
});
