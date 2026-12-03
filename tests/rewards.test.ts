import { beforeEach, describe, expect, it } from 'vitest';
import { primaryScore, scoreQuantity, optionalBonus, boundedPredictionPoints, gradeRun, scoredInputsFor } from '../src/engine/scoring';
import { keysFor } from '../src/engine/chain';
import { freshMemories, identityKey, identityOf } from '../src/game/expeditionRecord';
import { unfinishedCard, recordMedal, personalBests } from '../src/game/expeditionRecords';
import { expeditionLink, readExpeditionLink } from '../src/game/shareExpedition';
import { useGame } from '../src/game/store';
import { challengeBonus, effectiveChallenges } from '../src/game/challenges';
import { effectiveMode } from '../src/game/modes';
import { landingQuality,burnQuality,hopContext } from '../src/game/handlingRecords';
import { observedSketch, type ConstellationSketch } from '../src/game/constellationSketch';
import type { SkyLight } from '../src/game/skyObservation';
const initial=useGame.getState();
beforeEach(()=>useGame.setState({...initial,runId:42,savedT:100,memories:freshMemories(),settings:{...initial.settings,rulesetVersion:12},tutorial:{...initial.tutorial,active:false},schoolSession:undefined,piloting:{assisted:[]},debriefSeen:false,atlas:[]}));
describe('versioned reward accounting',()=>{
 it('scores required inputs once with a chapter-independent ceiling and keeps derived diagnostics out',()=>{
   const sc=scoreQuantity(100,.1,100);
   expect(primaryScore(['g','R1'],[{k:'g',sc},{k:'R1',sc},{k:'Mstar',sc}])).toBe(1000);
   expect(primaryScore(['g','g'],[{k:'g',sc}])).toBe(1000);
   expect(primaryScore(['g','R1'],[{k:'g',sc}])).toBe(500);
   const one=gradeRun({measurementPoints:1000,success:true,fuelLeftFraction:.2,daysLeftFraction:.5,hintsUsed:0});expect(one).toEqual({total:930,letter:'A'});
   expect(optionalBonus(9999)).toBe(100);expect(boundedPredictionPoints(9999)).toBe(200);expect(boundedPredictionPoints(-9999)).toBe(-200);
 });
 it('counts only distinct effective modifiers and centrally enforces warning policy',()=>{
   const g=useGame.getState(),s={...g,settings:{...g.settings,difficulty:'legend' as const,survival:true,challenges:['survival','noFormula','noSanity','handFit','handFit'] as const}};
   const state={...s,settings:{...s.settings,challenges:[...s.settings.challenges]}};
   expect(effectiveChallenges(state.settings)).toEqual(['handFit']);expect(challengeBonus(state)).toBe(1.05);
   expect(effectiveMode({...g.settings,difficulty:'cadet',challenges:['noSanity']}).sanity).toBe(false);
 });
 it('scores the earned stellar survey without requiring unrelated planetary measurements',()=>{
   const inputs=scoredInputsFor('stars'),sc=scoreQuantity(100,.1,100);
   expect(inputs).toEqual(['P1','S2','tOpp','dPar','pStarA','pStarB','pStarC']);
   const survey=inputs.map(k=>({k,sc}));
   expect(primaryScore(inputs,survey)).toBe(1000);
   expect(primaryScore(inputs,[...survey,{k:'g',sc:scoreQuantity(1,.001,100)}])).toBe(1000);
   expect(primaryScore(inputs,survey.slice(1))).toBeCloseTo(6000/7);
   for(const variant of ['standard','probe','ellipse','slingshot','inner'] as const) expect(scoredInputsFor(variant)).toEqual(keysFor(variant));
 });
 it('separates previous scoring records and shared setups from the corrected fold score',()=>{
   const current=identityOf(useGame.getState());expect(current.scoring).toBe(3);
   const old={...current,scoring:2};
   expect(identityKey(current)).not.toBe(identityKey(old));
   expect(readExpeditionLink(new URL(expeditionLink(old,'https://example.test')).search)).toEqual({identity:old,compatible:false});
   expect(readExpeditionLink(new URL(expeditionLink(current,'https://example.test')).search)?.compatible).toBe(true);
 });
 it('keeps unfinished records without system truth or derived answers',()=>{
   const s={...useGame.getState(),sheet:{g:{value:9,sigma:.4}}};const c=unfinishedCard(s,100)!;
   expect(c.status).toBe('unfinished');expect(c.rows).toEqual([]);expect(c.record?.revealed).toBe(false);expect(JSON.stringify(c)).not.toContain('Mstar');expect(c.record?.entries.some(e=>e.text.includes('9.00000'))).toBe(true);
   expect(unfinishedCard({...s,tutorial:{...s.tutorial,active:true}},100)).toBeNull();expect(unfinishedCard({...s,debriefSeen:true},100)).toBeNull();
 });
 it('round trips complete spoiler-free identity and rejects incompatible or malformed links',()=>{
   const id=identityOf(useGame.getState()),url=expeditionLink(id,'https://example.test/game/?answer=secret#story');
   expect(url).not.toContain('secret');expect(url).not.toContain('story');expect(readExpeditionLink(new URL(url).search)).toEqual({identity:id,compatible:true});
   const old=expeditionLink({...id,rules:11,scoring:1},'https://example.test');expect(readExpeditionLink(new URL(old).search)?.compatible).toBe(false);
   const invalid=JSON.stringify({v:1,...id,seed:-1});expect(readExpeditionLink('?expedition='+encodeURIComponent(invalid))).toBeNull();
   expect(identityKey(id)).not.toBe(identityKey({...id,challenges:['handFit']}));expect(identityKey(id)).not.toBe(identityKey({...id,assisted:true}));
 });
 it('records a concrete attempt once and separates assistance and physical context',()=>{
   const m={id:'landing-one',kind:'landing' as const,tier:'gold' as const,assisted:false,quality:99,detail:'1 m/s',next:'Practise',context:'flat'};
   recordMedal(m);recordMedal(m);expect(useGame.getState().memories.medals).toHaveLength(1);
   const c=unfinishedCard(useGame.getState(),100)!;const c2={...c,id:2,record:{...c.record!,medals:[{...c.record!.medals[0],assisted:true,quality:100}]}};
   expect(personalBests([c,c2])).toHaveLength(2);
   expect(landingQuality(1,0,0)).toBeGreaterThan(landingQuality(5,3,120));expect(burnQuality([100,0],[100,0]).quality).toBe(100);expect(burnQuality([100,0],[0,100]).quality).toBe(0);
   const state=useGame.getState();const hop={toX:100,cost:100,fromX:0,carriedRover:true,budget:110,trackers:{trackOn:false,moonTrackOn:false,trackGOn:false,sunCamOn:false}};
   expect(hopContext({...state,hop},100)).not.toBe(hopContext({...state,hop:{...hop,budget:120}},100));
 });
});
describe('named star patterns',()=>{
 const star:SkyLight={ref:{kind:'catalog',i:3},key:'catalog:3',code:'A',dir:[1,0,0],x:25,y:20,alt:1,az:0,variation:'steadier',tint:'pale tint'};
 const sk:ConstellationSketch={id:'one',name:'Homeward',at:10,view:'North',seed:1,chapter:1,stars:[{catalogId:3,x:0,y:0,tint:'pale tint'},{catalogId:4,x:1,y:1,tint:'cool tint'}],links:[[0,1]]};
 it('reprojects real stars, requiring all connected stars and the same system',()=>{
   const lights=[star,{...star,ref:{kind:'catalog' as const,i:4},x:75}];expect(observedSketch(sk,lights,1,1,100,40)?.stars[0].x).toBe(.25);
   expect(observedSketch(sk,[star],1,1,100,40)).toBeNull();expect(observedSketch(sk,[],1,1,100,40)).toBeNull();expect(observedSketch(sk,lights,2,1,100,40)).toBeNull();expect(observedSketch({...sk,seed:undefined},lights,1,1,100,40)).toBeNull();
 });
});

import { witnessedRetrograde } from '../src/game/achievements';
import { DAY,DEG } from '../src/engine/constants';
it('requires sustained retrograde evidence rather than a noisy single reversal',()=>{
 const noise=Array.from({length:20},(_,i)=>({at:i*DAY,v:(30+(i%2)*.01)*DEG}));expect(witnessedRetrograde(noise,[10*DAY])).toBe(false);
 const turning=Array.from({length:20},(_,i)=>({at:i*DAY,v:(30+(i<10?i:20-i)*.2)*DEG}));expect(witnessedRetrograde(turning,[10*DAY])).toBe(true);expect(witnessedRetrograde(turning,[])).toBe(false);
});
it('preserves a completed homecoming without revealing numbers or inventing a grade',()=>{
 const s=useGame.getState();const card=unfinishedCard({...s,foldJump:{at:100,location:'home'} as typeof s.foldJump},100)!;
 expect(card.status).toBe('finished');expect(card.outcome).toBe('success');expect(card.record?.revealed).toBe(false);expect(card.rows).toEqual([]);expect(card.grade).toBe('—');
});
