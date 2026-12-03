import { expect, it } from 'vitest';
import { deriveAll, edgesFor, uncertaintyBudget, type ChainVariant, type Primaries } from '../src/engine/chain';
import { modelFromPrimaries } from '../src/engine/planner';

const pair: Primaries = { dPar: {value:100e9,sigma:1e9,at:0}, alpha2: {value:1e-4,sigma:1e-6,at:0} };
it('obtains physical radius from a dated range/diameter pair before orbital timing, without inventing a launch model',()=>{
  const radius=100e9*Math.tan(5e-5);
  const sigma=Math.hypot(1e9*Math.tan(5e-5),.5*100e9/(Math.cos(5e-5)**2)*1e-6);
  for(const variant of ['standard','probe','inner','ellipse','stars'] as ChainVariant[]){
    const result=deriveAll(pair,variant);
    expect(result.R2!.value).toBeCloseTo(radius,6);
    expect(result.R2!.sigma/sigma).toBeCloseTo(1,8);
    expect(result.a1).toBeUndefined();expect(result.Mstar).toBeUndefined();
    expect(modelFromPrimaries(pair,variant)).toBeNull();
    expect(edgesFor(variant,pair).R2).toEqual(['dPar','alpha2']);
    expect(uncertaintyBudget(pair,'R2',variant)!.contributions.map(c=>c.input)).toEqual(['dPar','alpha2']);
  }
});
it('requires matched known epochs and the same body, retaining the orbit model for other cases',()=>{
  for(const changed of [
    { ...pair,alpha2:{...pair.alpha2!,at:1} },
    { ...pair,alpha2:{...pair.alpha2!,at:undefined} },
    { ...pair,dPar:{...pair.dPar!,at:undefined},alpha2:{...pair.alpha2!,at:undefined} },
    { ...pair,dPar:{...pair.dPar!,at:NaN} },
    { ...pair,dPar:{...pair.dPar!,value:-100} },
  ])expect(deriveAll(changed,'probe').R2).toBeUndefined();
  // In Chapter7 parallax measures the giant, while alpha2 measures the target.
  expect(deriveAll(pair,'slingshot').R2).toBeUndefined();
  expect(edgesFor('slingshot',pair).R2).toEqual(['a1','alpha2']);
});
it('does not manufacture uncertainty from unrelated orbital inputs when the radius is local',()=>{
  const added: Primaries={...pair,P1:{value:1e7,sigma:1e6},S2:{value:2e7,sigma:1e6},tOpp:{value:100,sigma:10}};
  expect(deriveAll(added,'probe').R2).toEqual(deriveAll(pair,'probe').R2);
  expect(uncertaintyBudget(added,'R2','probe')!.invalid).toEqual([]);
});
