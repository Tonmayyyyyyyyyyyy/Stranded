import { beforeEach, expect, it, vi } from 'vitest';
import { placeStationLabels } from '../src/ui/common/stationLabels';
import { useGame } from '../src/game/store';
import { preserveExpedition } from '../src/game/expeditionRecords';
import { calibration } from '../src/game/atlas';
import { clock } from '../src/game/clock';
import { haptic, stopHaptics } from '../src/game/feedback';
import { presentation } from '../src/game/accessibility';
import { practiceSnapshot, leaveFlightPractice } from '../src/ui/common/flightPractice';

beforeEach(()=>{
 const data=new Map<string,string>();
 vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)});
});

it.each([320,390,800,1440])('keeps camp labels within %ipx and separates them from each other and the controls',width=>{
 const bounds={x:12,y:80,width:width-24,height:400};
 const obstacle={x:width-150,y:80,width:138,height:48};
 const labels=placeStationLabels(Array.from({length:8},(_,i)=>({x:i*width/7,y:290+i%3*15,width:Math.min(width-24,130+i%2*30),height:40})),bounds,[obstacle]);
 const placed=labels.filter(x=>x!==null);
 expect(placed.length).toBeGreaterThanOrEqual(4);
 const collision=(a:typeof obstacle,b:typeof obstacle)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
 placed.forEach((box,i)=>{
  expect(box.x).toBeGreaterThanOrEqual(bounds.x);expect(box.x+box.width).toBeLessThanOrEqual(bounds.x+bounds.width);
  expect(box.y).toBeGreaterThanOrEqual(bounds.y);expect(box.y+box.height).toBeLessThanOrEqual(bounds.y+bounds.height);
  expect(collision(box,obstacle)).toBe(false);
  expect(placed.slice(i+1).some(other=>collision(box,other))).toBe(false);
 });
});

it('retains Free Roam photographs in an unscored field journal across a new run',()=>{
 const s=useGame.getState();s.newGame(316,{difficulty:'cadet',freeRoam:true,survival:false,sound:false,formulas:true},1);clock.t=100;
 const g=useGame.getState();g.set({phase:'play',memories:{...g.memories,photos:[{id:'photo',at:90,title:'A quiet horizon',location:'Camp',caption:'Homeward',source:'Camp landscape',conditions:'Clear'}]}});
 const card=preserveExpedition(true)!;
 expect(card.record!.identity.practice).toBe(true);expect(card.score).toBe(0);expect(card.rows).toEqual([]);expect(card.record!.revealed).toBe(false);
 useGame.getState().newGame(317,{...g.settings,freeRoam:false},1);
 const kept=useGame.getState().atlas.find(c=>c.id===card.id)!;
 expect(kept.record!.photos[0].caption).toBe('Homeward');expect(kept.record!.photos).toHaveLength(1);
 expect(calibration([kept]).runs).toBe(0);
});

it('does not call vibration before user activation, and keeps opted-in pulses bounded',()=>{
 const vibrate=vi.fn(),activation={hasBeenActive:false};
 vi.stubGlobal('navigator',{vibrate,userActivation:activation});vi.stubGlobal('document',{hidden:false});
 presentation.haptics=true;haptic(100);stopHaptics();expect(vibrate).not.toHaveBeenCalled();
 activation.hasBeenActive=true;haptic(100);expect(vibrate).toHaveBeenCalledWith(30);stopHaptics();expect(vibrate).toHaveBeenLastCalledWith(0);
 presentation.haptics=false;
});

it('restores the campaign collection while retaining a newly kept practice photo journal',()=>{
 const settings={difficulty:'navigator' as const,survival:false,sound:false,formulas:true};
 useGame.getState().newGame(316,settings,1);useGame.setState({phase:'play',runId:42,atlas:[]});clock.t=100;
 const back=practiceSnapshot(),original=useGame.getState().runId;
 useGame.getState().newGame(317,{...settings,freeRoam:true},1);clock.t=120;
 const p=useGame.getState();useGame.setState({phase:'play',practiceReturn:back,memories:{...p.memories,photos:[{id:'practice-photo',at:110,title:'Practice sky',location:'Camp',caption:'A trial',source:'Camp landscape',conditions:'Clear'}]}});
 const field=preserveExpedition(true)!;
 leaveFlightPractice();
 const restored=useGame.getState();expect(restored.runId).toBe(original);expect(restored.seed).toBe(316);
 expect(restored.atlas).toHaveLength(1);expect(restored.atlas[0].id).toBe(field.id);expect(restored.atlas[0].record!.identity.practice).toBe(true);
});
