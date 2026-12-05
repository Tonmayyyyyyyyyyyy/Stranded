import { describe, expect, it } from 'vitest';
import { ascentParameters, autopilotDv } from '../src/engine/ascent';
import { truthValues } from '../src/engine/chain';
import { DAY, G } from '../src/engine/constants';
import { commandedBurn, estimatedApproach, estimatedSeparation } from '../src/engine/cruiseCorrection';
import { fitNavigation } from '../src/engine/cruiseNavigation';
import { launchCoastStart } from '../src/engine/launch';
import { bestDirectTransfer, modelFromPrimaries } from '../src/engine/planner';
import { PROBE_COST } from '../src/engine/probe';
import { generateSystem } from '../src/engine/system';
import { arrivalProgress } from '../src/game/arrivalFlight';
import { cruiseModel } from '../src/game/cruiseNavigation';
import { guidedLaunchBudget } from '../src/game/launchFuel';
import { recentMoonBand, analyzeMoon } from '../src/game/moonObservations';
import { probeLaunchBlock } from '../src/game/probeState';
import { useGame } from '../src/game/store';
import { dayNumber, localSolarHours } from '../src/game/time';
import { flyTransfer, settleCruise } from '../src/game/travelSupplies';
import { add } from '../src/engine/vec';

const sys=generateSystem(316,'navigator',1);
const sheet=Object.fromEntries(Object.entries(truthValues(sys)).map(([k,value])=>[k,{value,sigma:0}]));
const plan=bestDirectTransfer(modelFromPrimaries(sheet)!,sys.windows[0])!.plan;
function flight() {
  useGame.getState().newGame(316,{difficulty:'navigator',survival:false,sound:false,formulas:true},1);
  const s={...useGame.getState(),sheet};
  return {s,outcome:flyTransfer(s,sys,30000,plan)};
}

describe('reported external flight inconsistencies',()=>{
  it('records an intentional coast as zero commanded/delivered fuel, even with an old proposal in the report',()=>{
    const {outcome}=flight();
    const result=settleCruise(outcome,sys,{requested:commandedBurn(1,5153),delivered:commandedBurn(0,0),pilot:'none',predictedSeparation:64.7e9});
    expect(result.result.outcome).toBe('success');
    expect(result.result.correctionCost).toBe(0);
    expect(result.navigation?.burn?.requested.spent).toBe(0);
    expect(result.result.totalCost+result.result.fuelLeft).toBeCloseTo(30000,8);
    expect(settleCruise(result,sys,{requested:commandedBurn(0,9),delivered:commandedBurn(0,9),pilot:'echo',predictedSeparation:0})).toBe(result);
  });

  it('does not rescue a genuinely bad coast with an unrequested automatic correction',()=>{
    const {s}=flight(),coast=launchCoastStart(sys,plan);
    const escape={...coast,velocity:add(coast.velocity,[550,10,0]),spent:10000};
    const outcome=flyTransfer(s,sys,30000,plan,escape);
    const settled=settleCruise(outcome,sys,{requested:commandedBurn(0,0),delivered:commandedBurn(0,0),pilot:'none',predictedSeparation:0});
    expect(settled.result.outcome).toBe('lost');
    expect(settled.result.correctionCost).toBe(0);
    expect(settled.result.fuelLeft).toBe(20000);
  });

  it('distinguishes fixed-time separation from closest approach using independently shifted arrival time',()=>{
    const {outcome}=flight(),model=cruiseModel(outcome,sys)!;
    const shifted={...model,arrivalAt:model.arrivalAt+DAY};
    const fix=fitNavigation(shifted,[],(model.departure.at+model.arrivalAt)/2);
    const approach=estimatedApproach(shifted,fix,[0,0,0]);
    expect(estimatedSeparation(shifted,fix,[0,0,0])).toBeGreaterThan(1e7);
    expect(approach.distance).toBeLessThan(1000);
    expect(Math.abs(approach.at-model.arrivalAt)).toBeLessThan(1);
  });

  it('reconciles the launch allowance after prior use and the same physical wind profile used for guided ascent',()=>{
    const {s}=flight();
    const params=ascentParameters({mu:G*sys.home.mass,R:sys.home.radius},false),wind=-23;
    const expected=sys.fuelDv-2*PROBE_COST-autopilotDv({...params,wind})+autopilotDv(params);
    const budget=guidedLaunchBudget(sys,2*PROBE_COST,wind);
    expect(budget).toBeCloseTo(expected,8);
    const outcome=flyTransfer(s,sys,budget,plan);
    expect(outcome.cruise?.budget).toBe(budget);
    expect(outcome.result.totalCost+outcome.result.fuelLeft).toBeCloseTo(budget,8);
  });

  it('retains only time actually flown when entry is interrupted, without inventing a touchdown or changing fuel accounting',()=>{
    const {outcome}=flight();
    const next=arrivalProgress(outcome,137.5);
    expect(next.cruise!.elapsed-outcome.cruise!.elapsed).toBeCloseTo(137.5);
    expect(outcome.cruise!.airLeft!-next.cruise!.airLeft!).toBeCloseTo(137.5/DAY);
    expect(next.result).toBe(outcome.result);
  });

  it('provides distinct missing-radius, transit, stock and fuel requirements for the probe',()=>{
    const {s}=flight();
    expect(probeLaunchBlock(sys,s,0)?.kind).toBe('radius');
    expect(probeLaunchBlock(sys,s,0,6e6)).toBeNull();
    expect(probeLaunchBlock(sys,{...s,probesLaunched:2},0,6e6)?.kind).toBe('stock');
    expect(probeLaunchBlock(sys,{...s,penaltyDv:sys.fuelDv},0,6e6)?.kind).toBe('fuel');
    expect(probeLaunchBlock(sys,{...s,probe:{aim:1,launchedAt:0,arriveAt:DAY,vInf:1,rPeri:1,vPeak:1,crashed:false}},0,6e6)?.kind).toBe('flight');
  });

  it('keeps a long moon log intact and offers a bounded recent fitting interval without bypassing the model guard',()=>{
    const observations=Array.from({length:401},(_,i)=>({at:i*DAY/4,v:Math.sin(i)}));
    expect(recentMoonBand(observations)).toEqual([80,100]);
    const a=analyzeMoon(observations,[],recentMoonBand(observations));
    expect(a.points).toHaveLength(401);expect(a.used).toHaveLength(81);expect(a.span).toBe(20);
    expect(analyzeMoon(observations,[],[0,100]).status).toMatch(/50-day/);
    expect(recentMoonBand(observations.slice(0,81))).toBeNull();
  });

  it('rolls mission days at elapsed 24 hours, independently of the local solar clock',()=>{
    expect(dayNumber(DAY-.01)).toBe(1);expect(dayNumber(DAY)).toBe(2);
    const hour=localSolarHours(sys,DAY);
    expect(Math.min(hour,24-hour)).toBeGreaterThan(1);
  });
});
