import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY, DEG, G } from '../src/engine/constants';
import { truthValues } from '../src/engine/chain';
import { generateSystem } from '../src/engine/system';
import { clock } from '../src/game/clock';
import { useGame, type GameState } from '../src/game/store';
import { freshNarrative, nextNarrative, storySafe, crewVoice, dutyOperator } from '../src/game/narrativeState';
import { assignDuty, chooseStory, finishScene, recordFinding, repairPod, syncNarrative } from '../src/game/narrative';
import { LOGS, resolveStory, unlockLog } from '../src/game/story';
import { beaconResidual, debrisAge, DEBRIS, fitPlate, stagePrediction, exposeStage, angleGap } from '../src/game/storyInvestigations';
import { loadSlot, saveSlot } from '../src/game/checkpoints';
import { economyFor, advanceEconomy } from '../src/game/economy';

const settings={difficulty:'navigator' as const,survival:false,sound:false,formulas:true,campaignRun:true};
beforeEach(()=>{
  const data=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)});
  useGame.getState().newGame(316,settings,1);
  useGame.setState({phase:'play',screen:'hub',logs:[],narrativeArchive:{findings:[],read:[]},storyPreference:'scenes'});
  clock.paused=true;
});

describe('crew, archive and choices',()=>{
  it('defers every scene during measurements, travel, flight and school',()=>{
    const s=useGame.getState();
    expect(storySafe(s,false)).toBe(true);
    for(const screen of ['pendulum','hill','gnomon','observatory','drive','rover','resources','sheet'] as const) expect(storySafe({...s,screen},false)).toBe(false);
    for(const phase of ['flight','landing','ascent','departure','hop','fold'] as const) expect(storySafe({...s,phase},false)).toBe(false);
    expect(storySafe(s,true)).toBe(false);
    expect(storySafe({...s,schoolOpen:{}},false)).toBe(false);
    expect(storySafe({...s,surface:{...s.surface,task:{kind:'tow',done:100}}},false)).toBe(false);
  });
  it('keeps acquisition when quiet, permits per-journey playback, and never queues a duplicate',()=>{
    useGame.setState({storyPreference:'logs'});
    unlockLog('brief2');
    expect(useGame.getState().logs).toContain('brief2');
    expect(useGame.getState().storyQueue).toEqual([]);
    useGame.setState({storyPreference:'scenes'});
    unlockLog('brief2');unlockLog('brief2');
    expect(useGame.getState().storyQueue).toEqual(['brief2']);
    finishScene('brief2');unlockLog('brief2');
    expect(useGame.getState().storyQueue).toEqual([]);
    expect(useGame.getState().narrativeArchive.read).toContain('brief2');
    useGame.getState().newGame(318,settings,2);useGame.setState({phase:'play'});unlockLog('brief2');
    expect(useGame.getState().storyQueue).toEqual(['brief2']);
  });
  it('wakes specialists from real work, with no unsolicited invented memories',()=>{
    const s=useGame.getState();
    expect(crewVoice(s,{id:'radius',text:'horizon'}).speaker).toBeUndefined();
    s.addReading({key:'R1',value:6e6,at:10});syncNarrative();
    expect(useGame.getState().narrative.awakened).toEqual(expect.arrayContaining(['ada','june']));
    expect(crewVoice(useGame.getState(),{id:'radius',text:'horizon'}).speaker).toBe('june');
    syncNarrative();
    expect(useGame.getState().storyQueue.filter(id=>id==='wake-june')).toHaveLength(1);
  });
  it('charges one real pod repair and prevents repeating, bad alignment and remote repairs',()=>{
    useGame.getState().newGame(316,settings,4);useGame.setState({phase:'play',screen:'crew'});
    const initial=useGame.getState(), parts=initial.survival.parts;
    expect(repairPod('sealed',.2)).not.toBeNull();
    expect(useGame.getState().survival.parts).toBe(parts);
    expect(repairPod('sealed',.68)).toBeNull();
    const after=useGame.getState();
    expect(after.survival.parts).toBe(parts-2);
    expect(after.survival.o2).toBe(initial.survival.o2);
    expect(after.penaltyDv).toBe(initial.penaltyDv);
    expect(after.narrative.pod).toBe('sealed');
    expect(repairPod('braced',.68)).not.toBeNull();
    expect(useGame.getState().survival.parts).toBe(parts-2);
  });
  it('requires qualified available crew and a completed first procedure',()=>{
    useGame.setState({narrative:freshNarrative(4)});
    expect(assignDuty('plant','tomas')).not.toBeNull();
    const s=useGame.getState();
    useGame.setState({surface:{...s.surface,economy:{...economyFor(s,0),processed:2}}});
    expect(assignDuty('plant','june')).not.toBeNull();
    expect(assignDuty('plant','tomas')).toBeNull();
    expect(dutyOperator(useGame.getState(),'plant')).toBe('tomas');
    const sys=generateSystem(316,'navigator',1), g=useGame.getState();
    const operated={...g,surface:{...g.surface,economy:{...g.surface.economy!,water:10,order:{operator:'tomas' as const,target:'air' as const,amount:1,produced:0}}}};
    const after={...operated,...advanceEconomy(operated,sys,DAY,true)};
    expect(after.surface.economy!.notice?.detail).toContain('Saquibus Chariarius');
    expect(after.surface.economy!.water).toBeLessThan(10);
  });
  it('restores choices and repair costs on rewind while retaining the discovered archive',()=>{
    useGame.getState().newGame(316,settings,4);useGame.setState({phase:'play',screen:'crew'});
    const parts=useGame.getState().survival.parts;
    expect(saveSlot(0)).toBe(true);
    repairPod('braced',.68);chooseStory('home','quiet');
    recordFinding({id:'found',observer:'june',observation:'A core',inference:'Ice in this sample',question:'How far does the seam extend?'});
    expect(loadSlot(0)).toBe(true);
    const s=useGame.getState();
    expect(s.survival.parts).toBe(parts);
    expect(s.narrative.pod).toBe('monitored');
    expect(s.narrative.choices.home).toBeUndefined();
    expect(s.narrative.findings).toHaveLength(0);
    expect(s.narrativeArchive.findings.some(f=>f.id==='found')).toBe(true);
  });
  it('lets a revised hypothesis retain the earlier interpretation beside the original record',()=>{
    const first={id:'hypothesis',observer:'tomas' as const,observation:'Later pass misses the predicted track.',inference:'This circular radius does not fit.',question:'Try a different radius.'};
    recordFinding(first);recordFinding(first);
    expect(useGame.getState().narrative.findings).toHaveLength(1);
    recordFinding({...first,observation:'Another circular radius predicts the later pass.',inference:'Compatible within pointing error.'});
    const record=useGame.getState().narrative.findings[0];
    expect(record.previous).toHaveLength(1);
    expect(record.previous![0].observation).toBe(first.observation);
    expect(useGame.getState().narrativeArchive.findings[0]).toEqual(record);
  });
  it('carries relationships only along successful sequential campaign legs',()=>{
    const s=useGame.getState();chooseStory('home','people');
    const g=useGame.getState();
    expect(nextNarrative(g,2,true).choices.home).toBeUndefined();
    const success={...g,outcome:{result:{outcome:'success'}}} as GameState;
    expect(nextNarrative(success,2,true).choices.home).toBe('people');
    expect(nextNarrative(success,2,false).choices.home).toBeUndefined();
    expect(nextNarrative(success,4,true).choices.home).toBeUndefined();
    expect(nextNarrative(s,2,true).played).toEqual([]);
  });
  it('retains the shared ending and changes callbacks without consulting grades',()=>{
    const base={...useGame.getState(),chapter:9,narrative:freshNarrative(9)};
    const quiet=resolveStory('cache9',{...base,narrative:{...base.narrative,choices:{home:'quiet'},pod:'braced'}})!;
    const people=resolveStory('cache9',{...base,narrative:{...base.narrative,choices:{home:'people'},pod:'sealed'}})!;
    for(const ending of [quiet,people]) expect(ending.lines.some(l=>l.text.includes('Kestrel crew home'))).toBe(true);
    expect(quiet.lines.some(l=>l.text.includes('first watch on Earth'))).toBe(true);
    expect(people.lines.some(l=>l.text.includes('people waiting'))).toBe(true);
    expect(LOGS['mira5'].recordedDay).toBeGreaterThan(LOGS['mira6'].recordedDay!);
    expect(LOGS.cache8.lines.some(l=>l.text.includes('reply was automatic'))).toBe(true);
  });
});

describe('artifact inference has defensible limits',()=>{
  it('intersects historical orbit-loss bounds with dated evidence, rejecting incompatible assumptions',()=>{
    expect(debrisAge(DEBRIS.deployment,DEBRIS.observed,DEBRIS.loss,DEBRIS.dated)).toEqual({lower:38,upper:44});
    expect(debrisAge([100,110],[99,100],[1,2],[40,44])).toBeNull();
    expect(debrisAge([100,110],[99,100],[0,2],[0,44])).toBeNull();
  });
  it('fits several registered motions with finite uncertainty instead of an exact forty years',()=>{
    const fit=fitPlate();
    expect(fit.years).toBeGreaterThan(39);expect(fit.years).toBeLessThan(43);
    expect(fit.sigma).toBeGreaterThan(.5);
    expect(fit.x).toBeCloseTo(1.1);expect(fit.y).toBeCloseTo(-.9);
  });
  it('fits receiver occultations separately from planet transits',()=>{
    expect(beaconResidual(6.2)).toBeLessThan(.03);
    expect(beaconResidual(5)).toBeGreaterThan(.5);
    expect(beaconResidual(0)).toBe(Infinity);
  });
  it('propagates a measured model and takes an independent stage exposure without changing the sheet',()=>{
    const sys=generateSystem(316,'navigator',7);
    const sheet=Object.fromEntries(Object.entries(truthValues(sys)).filter(([,v])=>Number.isFinite(v)).map(([k,v])=>[k,{value:v,sigma:Math.abs(v)*.001}]));
    const s={...useGame.getState(),chapter:7,sheet,starObs:[{at:0,v:sys.home.phase0+Math.PI}]};
    const predicted=stagePrediction(s,0)!;
    expect(predicted).not.toBeNull();
    const exposed=exposeStage(sys,0,predicted.bearing,Math.PI)!;
    expect(exposed).not.toBeNull();
    expect(angleGap(exposed.bearing,predicted.bearing)).toBeLessThan(.001);
    expect(exposeStage(sys,0,predicted.bearing,DEG)).not.toBeNull();
    expect(exposeStage(sys,0,predicted.bearing+Math.PI,DEG)).toBeNull();
    expect(stagePrediction({...s,starObs:[]},0)).toBeNull();
    expect(predicted.halfWidth).toBeGreaterThan(1*DEG);
    expect(angleGap(0,359*DEG)).toBeCloseTo(DEG);
    expect(s.sheet).toBe(sheet);
  });
});

it('tests a circular relay hypothesis against a later pass using observed rays and the player’s planet',async()=>{
  const {relayHypothesis}=await import('../src/game/storyInvestigations');
  const {relayTopocentric,relayOrbit}=await import('../src/engine/relay');
  const {makeSkySighting}=await import('../src/game/skyObservation');
  const sys=generateSystem(316,'navigator',1);
  const period=relayOrbit(sys).period;
  const skySightings=[0,45,90,period+40,period+85].map(at=>({...makeSkySighting('relay','Relay',at,relayTopocentric(sys,at,sys.site),'scope')!,relayPrecision:.1}));
  const s={...useGame.getState(),skySightings,sheet:{R1:{value:sys.home.radius,sigma:sys.home.radius*.001},g:{value:G*sys.home.mass/sys.home.radius**2,sigma:.01}}};
  const right=relayHypothesis(s,sys,2.4)!,wrong=relayHypothesis(s,sys,3.4)!;
  expect(right.laterCount).toBe(2);
  expect(right.period).toBeCloseTo(period,1);
  expect(right.later!).toBeLessThan(.1);
  expect(wrong.later!).toBeGreaterThan(right.later!+1);
});
