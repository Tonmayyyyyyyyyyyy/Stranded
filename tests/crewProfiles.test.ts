import { beforeEach, expect, it, vi } from 'vitest';
import { useGame } from '../src/game/store';
import { freshNarrative } from '../src/game/narrativeState';
import { crewDutyReadiness, shouldIntroduceCrew } from '../src/game/crewProfiles';
import { assignDuty } from '../src/game/narrative';
import { saveSlot, loadSlot } from '../src/game/checkpoints';

beforeEach(() => {
  const data = new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)});
  useGame.getState().newGame(316,{difficulty:'cadet',survival:false,sound:false,formulas:true,campaignRun:true},1);
  useGame.setState({crewWelcome:{offered:false,cursor:0,completed:false}});
});

it('offers the introduction at the first camp, outside active story and field work', () => {
  const s=useGame.getState();
  expect(shouldIntroduceCrew(s)).toBe(false);
  const camp={...s,phase:'play' as const,screen:'hub' as const,camp:{x:0} as NonNullable<typeof s.camp>};
  expect(shouldIntroduceCrew(camp)).toBe(true);
  expect(shouldIntroduceCrew({...camp,screen:'pendulum'})).toBe(false);
  expect(shouldIntroduceCrew({...camp,surface:{...s.surface,task:{kind:'tow',done:100}}})).toBe(false);
  expect(shouldIntroduceCrew({...camp,narrative:{...s.narrative,active:'fall'}})).toBe(false);
  expect(shouldIntroduceCrew({...camp,settings:{...s.settings,freeRoam:true}})).toBe(false);
  expect(shouldIntroduceCrew({...camp,crewWelcome:{offered:true,cursor:2,completed:false}})).toBe(false);
});

it('keeps recorded familiarity across a rewind and another run without waking crew or assigning work', () => {
  useGame.setState({phase:'play',screen:'hub'});
  const before=useGame.getState();
  expect(saveSlot(0)).toBe(true);
  useGame.setState({crewWelcome:{offered:true,cursor:4,completed:true}});
  expect(loadSlot(0)).toBe(true);
  expect(useGame.getState().crewWelcome.completed).toBe(true);
  expect(useGame.getState().narrative.awakened).toEqual(before.narrative.awakened);
  expect(useGame.getState().narrative.duties).toEqual(before.narrative.duties);
  expect(useGame.getState().survival).toEqual(before.survival);
  useGame.getState().newGame(317,before.settings,1);
  expect(useGame.getState().crewWelcome.completed).toBe(true);
  expect(useGame.getState().narrative.awakened).toEqual([]);
});

it('explains actual specialist prerequisites and keeps assignment under the same rules', () => {
  useGame.setState({phase:'play'});
  expect(crewDutyReadiness(useGame.getState(),'tow').reason).toContain('in cryo');
  expect(assignDuty('tow','tomas')).not.toBeNull();
  useGame.setState({narrative:freshNarrative(4)});
  expect(crewDutyReadiness(useGame.getState(),'tow').ready).toBe(false);
  expect(assignDuty('tow','tomas')).toBe(crewDutyReadiness(useGame.getState(),'tow').reason);
  const s=useGame.getState();
  useGame.setState({surface:{...s.surface,tows:1}});
  expect(crewDutyReadiness(useGame.getState(),'tow').ready).toBe(true);
  expect(assignDuty('tow','tomas')).toBeNull();
  expect(useGame.getState().narrative.duties.tow).toBe('tomas');
  expect(useGame.getState().survival).toEqual(s.survival);
});
