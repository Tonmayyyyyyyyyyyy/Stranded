/** Repeatable dimensional/conservation audit; engineering fixtures, not playtesting.
 * npx tsx scripts/audit_math.ts [seeds per difficulty, default 20]
 */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {keysFor,deriveAll,truthValues,type Primaries} from '../src/engine/chain';
import {variantOf} from '../src/engine/chapters';
import {G} from '../src/engine/constants';
import {targetAngularDiameter,targetDistance} from '../src/engine/measure';
import {localFrame,fromHorizontal,toHorizontal} from '../src/engine/sky';
import {bestDirectTransfer,modelFromPrimaries,posAt,velAt,targetState} from '../src/engine/planner';
import {lambert,propagate} from '../src/engine/orbits';
import {nominalFlyby} from '../src/engine/probe';
import {generateSystem} from '../src/engine/system';
import type {Difficulty} from '../src/engine/types';
import {add,scale,unit,norm,sub} from '../src/engine/vec';
import {electrolysis,fuelCell,marsOxygen,methaneDemonstration,propellantMass,propellantDv,ROCKET_EXHAUST} from '../src/engine/resourceFlows';
import {arrivalRoutes,entryEnergy} from '../src/engine/entry';
import {arrivalPlanet} from '../src/game/arrivalFlight';
import {radiusFromAngle} from '../src/game/micrometer';

const n=Number(process.argv[2]??20);
assert(Number.isInteger(n)&&n>0&&n<=1000);
let systems=0,chains=0,angles=0,frames=0,transfers=0,routes=0,resources=0;
let maxEndpointFraction=0,maxSphereFraction=0;
const chainApproximation:Record<string,number>={};
for(const difficulty of ['stargazer','cadet','navigator','astronomer','legend'] as Difficulty[]) {
  for(let seed=1;seed<=n;seed++)for(let chapter=1;chapter<=9;chapter++) {
    const sys=generateSystem(seed,difficulty,chapter);systems++;
    for(const body of [sys.home,sys.target,...(sys.giant?[sys.giant]:[])]) {
      assert([body.radius,body.mass,body.a,body.period].every(x=>Number.isFinite(x)&&x>0));
      const expected=2*Math.PI*Math.sqrt(body.a**3/(G*sys.star.mass));
      // Solar-System catalogue periods are observational constants, not exact model identities.
      assert(Math.abs(expected/body.period-1)<.002);
    }
    for(const at of [0,sys.firstOpposition,sys.firstOpposition+sys.synodic]) {
      const diameter=targetAngularDiameter(sys,at,sys.site),distance=targetDistance(sys,at,sys.site);
      const radius=radiusFromAngle(distance,0,diameter,0)!;
      const error=Math.abs(radius.radius/sys.target.radius-1);maxSphereFraction=Math.max(maxSphereFraction,error);
      assert(error<1e-12);angles++;
      const f=localFrame(sys,at,sys.site),start={az:.7,alt:.4},back=toHorizontal(fromHorizontal(start,f),f);
      assert(Math.abs(back.az-start.az)<1e-12&&Math.abs(back.alt-start.alt)<1e-12);frames++;
    }
    const variant=variantOf(sys.features),at=sys.firstOpposition;
    const dates:Primaries={tOpp:{value:at,sigma:0},dPar:{value:0,sigma:0,at},alpha2:{value:0,sigma:0,at},thetaM:{value:0,sigma:0,at},thetaMg:{value:0,sigma:0,at}};
    const probe=nominalFlyby(sys),truth=truthValues(sys,dates,{vInf:probe.vInf,vPeak:probe.vPeak,rPeri:probe.rPeri});
    const sheet:Primaries=Object.fromEntries(keysFor(variant).map(k=>[k,{value:truth[k],sigma:0,...(dates[k]?.at===undefined?{}:{at:dates[k]!.at})}]));
    const derived=deriveAll(sheet,variant);
    for(const [key,value] of Object.entries(derived)) {
      assert(Number.isFinite(value!.value)&&Number.isFinite(value!.sigma),`${difficulty}/${chapter}/${seed}/${key}`);
      const exact=truth[key as keyof typeof truth];
      if(Number.isFinite(exact)&&exact!==0)chainApproximation[key]=Math.max(chainApproximation[key]??0,Math.abs(value!.value/exact-1));
    }
    chains++;
    // Fixed small sample per chapter/mode: independently reconstruct and propagate the plan.
    const model=modelFromPrimaries(sheet,variant);
    if(seed<=2&&chapter!==8&&model&&sys.windows.length) {
      const route=bestDirectTransfer(model,sys.windows[0]);assert(route,'No route for known-value fixture');
      const p=route.plan,r=posAt(model.a1,model.P1,model,p.departTime),v=velAt(model.a1,model.P1,model,p.departTime);
      const depart=add(v,add(scale(unit(r),p.vInfRadial),scale(unit(v),p.vInfPrograde)));
      const [arrival]=propagate(r,depart,p.tof,G*model.Mstar),target=targetState(model,p.departTime+p.tof)[0];
      const error=norm(sub(arrival,target))/norm(target);maxEndpointFraction=Math.max(maxEndpointFraction,error);
      assert(error<1e-7,`Transfer closure ${difficulty}/${chapter}/${seed}: ${error}`);transfers++;
    }
    if(seed===1&&(chapter===1||chapter===9)) {
      const planet=arrivalPlanet(sys);
      for(const route of arrivalRoutes(planet,2800,planet.radius*1.3,0,900)) {
        assert(Number.isFinite(route.cost)&&route.cost>=0&&Number.isFinite(route.setupSeconds)&&route.setupSeconds>=0);
        assert(Number.isFinite(route.forecast.state.heat)&&route.forecast.state.heat>=0);
        if(route.kind==='direct')assert(entryEnergy(planet,route.start)>0);else assert(entryEnergy(planet,route.start)<0);
        routes++;
      }
    }
  }
  console.log('PASS system/geometry/transfer sweep',difficulty);
}
for(let i=1;i<=200;i++) {
  const water=i/3,kwh=i/5,split=electrolysis(water,kwh,i/10,i/4);
  assert(Math.abs(split.hydrogen+split.oxygen-split.water)<1e-12);
  assert(split.water<=water&&split.energy<=kwh+1e-12);
  const cell=fuelCell(split.hydrogen,split.oxygen,1e6,water);
  assert(Math.abs(cell.hydrogen+cell.oxygen-cell.water)<1e-12&&cell.energy<split.energy&&cell.heat>=0);
  const mars=marsOxygen(kwh,water);
  assert(Math.abs(mars.co2-mars.oxygen-mars.exhaust)<1e-12);
  const methane=methaneDemonstration(water,i/10,kwh);
  assert(Math.abs(methane.co2+methane.hydrogen-methane.water-methane.methane)<1e-12);
  const dv=i*50,dry=1800,propellant=propellantMass(dv,dry);
  assert(Math.abs(propellantDv(propellant,dry)-dv)<1e-8);
  // Independent rocket equation: wet/dry mass ratio exp(delta-v / exhaust speed).
  assert(Math.abs((dry+propellant)/dry-Math.exp(dv/ROCKET_EXHAUST))<1e-10);
  resources++;
}
let lambertArcs=0,maxArcFraction=0;
for(let i=1;i<=600;i++) {
  const r:[number,number,number]=[1,0,0],v:[number,number,number]=[.4*Math.sin(i*2.1),.4+1.8*(i%79)/78,0],dt=.05+6*(i%113)/112;
  const target=propagate(r,v,dt,1)[0],solution=lambert(r,target,dt,1);assert(solution);
  const error=norm(sub(propagate(r,solution[0],dt,1)[0],target))/norm(target);
  assert(error<1e-7);maxArcFraction=Math.max(maxArcFraction,error);lambertArcs++;
}
const result={seedsPerDifficulty:n,systems,chains,angles,frames,transfers,routes,resources,lambertArcs,maxArcFraction,maxEndpointFraction,maxSphereFraction,chainApproximation,
  limits:['Generated coplanar/idealized physics; no native-device or human evidence','Known-value chain sweep is a consistency check; independent analytic/reference tests are separate','No guarantee of zero remaining defects']};
mkdirSync('work/math-audit',{recursive:true});writeFileSync('work/math-audit/sweep.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
