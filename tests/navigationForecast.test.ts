import { expect,it } from 'vitest';
import { ARCSEC,DAY } from '../src/engine/constants';
import { keysFor,truthValues,type Primaries } from '../src/engine/chain';
import { bestDirectTransfer,modelFromPrimaries,routeWindows,sampleModel,systemFromModel } from '../src/engine/planner';
import { simulateLaunch } from '../src/engine/launch';
import { makeRng } from '../src/engine/rng';
import { world } from '../src/game/world';
import { navigationForecast } from '../src/game/navigationForecast';
import { summarizeForecast } from '../src/game/forecast';

it('does not advertise ideal corrections as achievable optical-navigation captures for Claude’s reported seed',()=>{
 const sys=world(228849941,'cadet',1).system;
 // Reconstructed from the report, not the missing playable A04 backup.
 const sheet:Primaries={g:{value:8.7046,sigma:.06},R1:{value:7177e3,sigma:100e3},P1:{value:266.69*DAY,sigma:DAY},S2:{value:625.3*DAY,sigma:3*DAY},tOpp:{value:765.8*DAY,sigma:2*DAY},dPar:{value:158.403e9,sigma:8e9,at:257.4606*DAY},alpha2:{value:18*ARCSEC,sigma:.3*ARCSEC,at:257.4606*DAY},thetaM:{value:303.87*ARCSEC,sigma:6*ARCSEC,at:256.96*DAY},Pm:{value:12.796*DAY,sigma:.03*DAY}};
 const model=modelFromPrimaries(sheet)!,date=routeWindows(model,800*DAY,sys.lifeSupport,1)[0],route=bestDirectTransfer(model,date)!;
 expect(date/DAY+1).toBeCloseTo(1322.4,0);
 expect(simulateLaunch(sys,route.plan).outcome).toBe('success');
 const physical=navigationForecast(sys,route.plan,sheet)!;
 expect(physical.outcome).toBe('lost');expect(physical.fuelLeft).toBeGreaterThan(0);expect(physical.correctedMiss).toBeGreaterThan(1e9);
 const rng=makeRng(42),systems=Array.from({length:36},()=>systemFromModel(sampleModel(sheet,rng)!,sys));
 const ideal=summarizeForecast(systems.map(s=>simulateLaunch(s,route.plan))),observed=summarizeForecast(systems.map(s=>navigationForecast(s,route.plan,sheet)));
 expect(ideal.succeeded).toBe(36);expect(observed.succeeded).toBeLessThan(ideal.succeeded);expect(observed.unsuccessful).toBeGreaterThan(0);expect(observed.attempted).toBe(36);
});
it.each([316,228849941])('keeps a physically attainable accurate navigation route in seed %s',seed=>{
 const sys=world(seed,'cadet',1).system,truth=truthValues(sys),sheet=Object.fromEntries(keysFor('standard').map(k=>[k,{value:truth[k],sigma:0}])) as Primaries;
 const m=modelFromPrimaries(sheet)!,at=routeWindows(m,0,sys.lifeSupport,1)[0],route=bestDirectTransfer(m,at)!;
 const result=navigationForecast(sys,route.plan,sheet)!;
 expect(result.outcome).toBe('success');expect(result.fuelLeft).toBeGreaterThan(0);expect(result.encounter).toBeDefined();
});
