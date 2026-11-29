import { describe, expect, it } from 'vitest';
import { calibration, coverageSummary, NORMAL_ONE_SIGMA_COVERAGE, type AtlasCard } from '../src/game/atlas';
import { expeditionRecord } from '../src/game/expeditionRecords';
import { useGame } from '../src/game/store';
const card=(zs:number[],seed=1):AtlasCard=>({id:seed,seed,mode:'cadet',survival:false,date:seed,names:{},outcome:'success',grade:'A',score:0,camp:null,status:'finished',predictions:{made:0,inside:0},
 record:{...expeditionRecord(useGame.getState(),true,0),identity:{seed,chapter:1,mode:'cadet',survival:false,rules:12,scoring:2,challenges:[],assisted:false,practice:false}},
 rows:zs.map((z,i)=>({k:(['g','R1','P1','dPar','alpha2','thetaM','Pm','S2','tOpp'] as const)[i%9],value:1,sigma:1,truth:1,z}))});
describe('calibration across independent system groups',()=>{
 it('never makes a directional judgment from a single expedition',()=>{
   for(const zs of [[0,0,0,0,0],[4,4,4,4],[.2,2,.5]]){const c=calibration([card(zs)]);expect(c.verdict).toBe('too few');expect(c.low).toBe(0);expect(c.high).toBe(1);expect(c.runs).toBe(1);}
 });
 it('reports the exact conservative 95% bound and equal system weighting',()=>{
   const c=coverageSummary([[1],[0,0,0,0,0,0,0,0,0]]);expect(c.frac).toBe(.5);expect(c.n).toBe(10);
   const groups=Array.from({length:100},(_,i)=>[i<68?1:0]);const large=coverageSummary(groups),radius=Math.sqrt(Math.log(40)/200);
   expect(large.low).toBeCloseTo(.68-radius,12);expect(large.high).toBeCloseTo(.68+radius,12);expect(large.verdict).toBe('honest');expect(NORMAL_ONE_SIGMA_COVERAGE).toBeCloseTo(.682689492137,12);
   expect(coverageSummary(Array.from({length:30},()=>[0])).verdict).toBe('overconfident');expect(coverageSummary(Array.from({length:30},()=>[1])).verdict).toBe('underconfident');
 });
 it('does not multiply evidence with derived fields, duplicates or replay',()=>{
   const c=card([.1]);c.rows.push({...c.rows[0]},{k:'Mstar',value:1,sigma:1,truth:1,z:9});
   expect(calibration([c,{...c,id:2,date:2}]).n).toBe(1);expect(calibration([c,{...c,id:2,date:2}]).runs).toBe(1);
 });
 it('keeps legacy cards without silently claiming their missing provenance',()=>{
   const a=card([.1]),legacy={...a,record:undefined};expect(calibration([legacy]).n).toBe(0);expect(legacy.rows).toHaveLength(1);
   for(const c of [{...a,status:'unfinished' as const},{...a,assisted:true},{...a,record:{...a.record!,revealed:false}},{...a,record:{...a.record!,identity:{...a.record!.identity,practice:true}}}])expect(calibration([c]).n).toBe(0);
 });
 it('counts valid positive-sigma entries and actual method provenance only',()=>{
   const c=card([.1,.2,.3,.4]);c.rows[0].sigma=0;c.rows[1].z=-1;c.rows[2].value=NaN;c.rows[3].method='Manual parallax';
   const result=calibration([c]);expect(result.n).toBe(1);expect(result.perTool[0].tool).toBe('Manual parallax');
 });
});
it('does not count the same real Solar System as many independent systems',()=>{
 const a=card([.1],1),b=card([.2],2);a.record!.identity.chapter=9;b.record!.identity.chapter=9;expect(calibration([a,b]).runs).toBe(1);
});
