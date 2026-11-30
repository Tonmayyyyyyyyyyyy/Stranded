import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, reliableStorage, SAVE_KEY, RECOVERY_KEY } from '../src/game/saveStorage';
import { useGame } from '../src/game/store';
import { saveSlot, loadSlot, rewindToLaunch } from '../src/game/checkpoints';
const data = new Map<string,string>();
beforeEach(() => { data.clear(); vi.stubGlobal('localStorage', { getItem:(k:string)=>data.get(k)??null, setItem:(k:string,v:string)=>data.set(k,v), removeItem:(k:string)=>data.delete(k) }); });
const fixture = () => ({version:3,state:{seed:316,chapter:1,savedT:15,phase:'play',settings:{difficulty:'navigator'},readings:[]}});
describe('save integrity and recovery', () => {
 it('rejects unsupported files and action/prototype injection', () => {
  expect(()=>parseSave(JSON.stringify({...fixture(),version:999}))).toThrow();
  expect(()=>parseSave(JSON.stringify({...fixture(),state:{...fixture().state,set:'bad'}}))).toThrow();
  expect(()=>parseSave('{"__proto__":{},"state":{}}')).toThrow();
 });
 it('keeps a valid recovery record and falls back from damaged primary data', () => {
  const storage=reliableStorage<Record<string,unknown>>();
  storage.setItem(SAVE_KEY,fixture());
  storage.setItem(SAVE_KEY,{...fixture(),state:{...fixture().state,savedT:30}});
  expect(parseSave(data.get(RECOVERY_KEY)!).state.savedT).toBe(15);
  data.set(SAVE_KEY,'broken');
  expect(storage.getItem(SAVE_KEY)).toEqual(fixture());
 });
 it('does not throw when storage is blocked', () => {
  vi.stubGlobal('localStorage',{getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('quota')}});
  expect(()=>reliableStorage().setItem(SAVE_KEY,fixture())).not.toThrow();
  expect(reliableStorage().getItem(SAVE_KEY)).toBeNull();
 });
 it('enforces checkpoint limits in actions and rejects invalid slots', () => {
  const old=useGame.getState();
  useGame.setState({phase:'play',debriefSeen:false,checkpointsUsed:0,settings:{...old.settings,difficulty:'legend'}});
  expect(saveSlot(0)).toBe(false);expect(saveSlot(-1)).toBe(false);expect(loadSlot(30)).toBe(false);expect(rewindToLaunch()).toBe(false);
  useGame.setState(old);
 });
});

it('never reuses an observation id after recovering an existing log', () => {
 const old=useGame.getState();
 useGame.getState().newGame(316,{...old.settings,difficulty:'cadet',sound:false},1);
 useGame.setState({readings:Array.from({length:200},(_,i)=>({id:String(i+1),key:'g' as const,at:i,value:9,kept:true,note:''}))});
 useGame.getState().addReading({key:'g',value:9,at:300});
 const ids=useGame.getState().readings.map(r=>r.id);expect(new Set(ids).size).toBe(ids.length);
 useGame.setState(old);
});

it('retains recorded quantities while filling missing schema fields', async () => {
 const {mergeSaveDefaults}=await import('../src/game/saveStorage');
 const merged=mergeSaveDefaults({plant:{water:10,oxygen:5,bank:2},rows:[1,2]}, {plant:{water:3} as never,rows:[]});
 expect(merged).toEqual({plant:{water:3,oxygen:5,bank:2},rows:[]});
});

it('settles a serialized workshop operation once and rechecks live inventory', async () => {
 const {planWorkshop,settleWorkshop}=await import('../src/game/workshopOperations');
 const old=useGame.getState();
 useGame.getState().newGame(316,{...old.settings,difficulty:'cadet',survival:true,sound:false},1);
 const s={...useGame.getState(),phase:'play' as const};
 // Set an actual leaking tank and sufficient parts before planning the repair.
 const live={...s,survival:{...s.survival,leak:true,parts:2}};
 const op=planWorkshop(live,'repair',0)!;expect(op).not.toBeNull();
 const restored={...live,workshopOperation:JSON.parse(JSON.stringify(op))};
 expect(settleWorkshop(restored,op.due-1)).toEqual({});
 const complete={...restored,...settleWorkshop(restored,op.due)};
 expect(complete.survival.parts).toBe(1);expect(complete.survival.leak).toBe(false);
 expect(settleWorkshop(complete,op.due+100)).toEqual({});
 expect(planWorkshop(restored,'salvage',0)).toBeNull();
 expect(settleWorkshop({...restored,survival:{...restored.survival,parts:0}},op.due).survival?.parts).toBe(0);
 useGame.setState(old);
});

it('processes workshop completion before a later scheduled stop without consuming that stop', async () => {
 const {advance}=await import('../src/game/sim');
 const {clock,WARPS}=await import('../src/game/clock');
 const old=useGame.getState(),time={t:clock.t,warpIndex:clock.warpIndex,paused:clock.paused,stopAt:clock.stopAt,pauseAtStop:clock.pauseAtStop};
 try {
  old.newGame(316,{...old.settings,difficulty:'cadet',survival:true,freeRoam:true,sound:false},1);
  const s=useGame.getState();useGame.setState({phase:'play',survival:{...s.survival,leak:true,parts:2},workshopOperation:{kind:'repair',due:5}});
  Object.assign(clock,{t:0,warpIndex:WARPS.length-1,paused:false,stopAt:10,pauseAtStop:true});
  advance(.1);expect(clock.t).toBe(5);expect(clock.stopAt).toBe(10);expect(clock.paused).toBe(false);
  expect(useGame.getState().workshopOperation).toBeNull();expect(useGame.getState().survival.parts).toBe(1);
  advance(.1);expect(clock.t).toBe(10);expect(clock.paused).toBe(true);
 } finally {useGame.setState(old);Object.assign(clock,time);}
});
