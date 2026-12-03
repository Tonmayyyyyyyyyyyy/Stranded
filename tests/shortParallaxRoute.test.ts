import {expect,it,vi,afterEach} from 'vitest';
import {DAY} from '../src/engine/constants';
import {world} from '../src/game/world';
import {useGame} from '../src/game/store';
import {economyFor} from '../src/game/economy';
import {batteryRoundTripBaselineKm,FIELD_CHARGE_RESERVE,remoteRoverTrip,roverRange} from '../src/game/surfaceTravel';
afterEach(()=>vi.unstubAllGlobals());
function fixture(){
 vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{},removeItem:()=>{}});
 useGame.getState().newGame(189856906,{difficulty:'cadet',survival:false,sound:false,formulas:true,freeRoam:true},6);
 const s=useGame.getState(),base=world(s.seed,s.settings.difficulty,s.chapter).system;
 const sys={...base,site:{...base.site,lat:.23571686293151273}};
 return {s:{...s,surface:{...s.surface,economy:economyFor(s,15*DAY)}},sys};
}
it('supports an unlit locked-world survey and return without invented solar charge',()=>{
 const {s,sys}=fixture(),at=15*DAY;
 expect(remoteRoverTrip(s,0,500e3,{sys,at,heading:'parallax'}).reachable).toBe(false);
 const km=batteryRoundTripBaselineKm(s);expect(km).toBe(50);
 const out=remoteRoverTrip(s,0,km*1000,{sys,at,heading:'parallax'});
 expect(out.reachable).toBe(true);expect(out.chargeSeconds).toBe(0);
 const back=remoteRoverTrip({...s,surface:{...s.surface,roverBattery:out.finalCharge}},km*1000,0,{sys,at:at+out.driveSeconds,heading:'parallax'});
 expect(back.reachable).toBe(true);expect(back.chargeSeconds).toBe(0);
 expect(out.energy+back.energy).toBe(100e3);
 expect(back.finalCharge).toBeGreaterThanOrEqual(FIELD_CHARGE_RESERVE*roverRange(s));
});
it('keeps the return reserve across capacity modifiers and offers no battery plan when depleted',()=>{
 const {s,sys}=fixture();
 for(const survival of [false,true])for(const challenge of [false,true]){
  const base={...s,settings:{...s.settings,survival,challenges:challenge?['rover' as const]:[]},survival:{...s.survival,upgrades:['rover' as const]}};
  const equipped={...base,surface:{...base.surface,roverBattery:roverRange(base)}};
  const distance=batteryRoundTripBaselineKm(equipped)*1000;
  const out=remoteRoverTrip(equipped,0,distance,{sys,at:15*DAY,heading:'parallax'});
  const back=remoteRoverTrip({...equipped,surface:{...equipped.surface,roverBattery:out.finalCharge}},distance,0,{sys,at:15*DAY+out.driveSeconds,heading:'parallax'});
  expect(out.reachable).toBe(true);expect(back.reachable).toBe(true);
  expect(out.chargeSeconds+back.chargeSeconds).toBe(0);
  expect(back.finalCharge).toBeGreaterThanOrEqual(FIELD_CHARGE_RESERVE*roverRange(equipped));
  expect(batteryRoundTripBaselineKm({...equipped,surface:{...equipped.surface,roverBattery:0}})).toBe(0);
 }
});
