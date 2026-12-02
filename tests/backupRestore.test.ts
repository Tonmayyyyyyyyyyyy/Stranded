import { beforeEach, expect, it, vi } from 'vitest';
const { photos }=vi.hoisted(()=>({photos:new Map<string,Blob>()}));
vi.mock('../src/game/recordAssets',()=>({savePhotoAsset:async(id:string,blob:Blob)=>{photos.set(id,blob);}}));
let data:Map<string,string>;
beforeEach(()=>{vi.resetModules();data=new Map();photos.clear();vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)});});
const save=(name:string,time:number)=>({version:3,state:{seed:316,chapter:1,runId:1,savedT:time,phase:'play',settings:{difficulty:'cadet'},navigatorName:name,readings:[]}});
const slots=(t:number)=>JSON.stringify({runId:1,slots:[{t,savedAt:1,state:{seed:316}},null,null],prelaunch:null});

it('restores a different expedition and slots, then blocks pagehide autosave of the old state',async()=>{
 const storage=await import('../src/game/saveStorage'),restore=await import('../src/game/saveImport');
 data.set(storage.SAVE_KEY,JSON.stringify(save('Live B',200)));data.set(restore.CHECKPOINT_KEY,slots(200));
 await restore.installBackup(JSON.stringify({...save('Backup A',100),checkpoints:slots(100)}));
 expect(JSON.parse(data.get(storage.SAVE_KEY)!).state.navigatorName).toBe('Backup A');expect(data.get(restore.CHECKPOINT_KEY)).toBe(slots(100));
 storage.reliableStorage().setItem(storage.SAVE_KEY,save('Live B',200));
 expect(JSON.parse(data.get(storage.SAVE_KEY)!).state.navigatorName).toBe('Backup A');
 expect(restore.previousImport()).toEqual({save:JSON.stringify(save('Live B',200)),slots:slots(200)});
});
it('clears unrelated slots when a valid older backup has none',async()=>{
 const {installBackup,CHECKPOINT_KEY}=await import('../src/game/saveImport');data.set(CHECKPOINT_KEY,slots(200));
 await installBackup(JSON.stringify(save('Older backup',10)));expect(data.has(CHECKPOINT_KEY)).toBe(false);
});
it('rolls both keys back on a failed main-save commit',async()=>{
 const {SAVE_KEY}=await import('../src/game/saveStorage'),{installBackup,CHECKPOINT_KEY}=await import('../src/game/saveImport');
 const before=JSON.stringify(save('B',200));data.set(SAVE_KEY,before);data.set(CHECKPOINT_KEY,slots(200));
 let failed=false;vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,removeItem:(k:string)=>data.delete(k),setItem:(k:string,v:string)=>{if(k===SAVE_KEY&&!failed){failed=true;throw Error('quota');}data.set(k,v);}});
 await expect(installBackup(JSON.stringify({...save('A',100),checkpoints:slots(100)}))).rejects.toThrow('quota');
 expect(data.get(SAVE_KEY)).toBe(before);expect(data.get(CHECKPOINT_KEY)).toBe(slots(200));
});
it.each([false,true])('recovers an interrupted import with main committed=%s before hydration',async(committed)=>{
 const {SAVE_KEY,IMPORT_TRANSACTION_KEY,reliableStorage}=await import('../src/game/saveStorage');
 const before={save:JSON.stringify(save('B',200)),slots:slots(200)},after={save:JSON.stringify(save('A',100)),slots:slots(100)};
 data.set(IMPORT_TRANSACTION_KEY,JSON.stringify({before,after}));data.set(SAVE_KEY,committed?after.save:before.save);data.set('stranded-checkpoints-v1',after.slots);
 expect(reliableStorage().getItem(SAVE_KEY)).toEqual(JSON.parse((committed?after:before).save));expect(data.get('stranded-checkpoints-v1')).toBe((committed?after:before).slots);expect(data.has(IMPORT_TRANSACTION_KEY)).toBe(false);
});
it('rejects mismatched checkpoints and friendly-errors malformed JSON without changing data',async()=>{
 const {installBackup}=await import('../src/game/saveImport');
 await expect(installBackup('{bad')).rejects.toThrow('not a complete JSON backup');
 await expect(installBackup(JSON.stringify({...save('A',1),checkpoints:slots(1).replace('"runId":1','"runId":2')}))).rejects.toThrow('do not belong');expect(data.size).toBe(0);
 await expect(installBackup(JSON.stringify({...save('A',1),checkpoints:'{}'}))).rejects.toThrow('do not belong');
 await expect(installBackup(JSON.stringify({...save('A',1),checkpoints:slots(1).replace('"seed":316','"seed":316,"settings":"bad"')}))).rejects.toThrow('do not belong');
});
it('stages photos with new IDs so replacement and undo cannot overwrite existing assets',async()=>{
 const {installBackup}=await import('../src/game/saveImport');photos.set('same-id',new Blob(['old photo']));
 const original=save('A',100);await installBackup(JSON.stringify({...original,state:{...original.state,memories:{photos:[{id:'same-id'}]}},photos:[{id:'same-id',data:'data:image/png;base64,bmV3IHBob3Rv'}]}));
 const installed=JSON.parse(data.get('stranded-save-v1')!);const id=installed.state.memories.photos[0].id;
 expect(id).not.toBe('same-id');expect(await photos.get('same-id')!.text()).toBe('old photo');expect(await photos.get(id)!.text()).toBe('new photo');
});
it('exports only owned slots while preserving the original expedition slots during practice',async()=>{
 const {matchingCheckpoints,CHECKPOINT_KEY}=await import('../src/game/saveImport'),{parseSave}=await import('../src/game/saveStorage');
 data.set(CHECKPOINT_KEY,slots(100));expect(matchingCheckpoints({runId:2})).toBeNull();
 const practice={...save('Practice',200),state:{...save('Practice',200).state,runId:2,practiceReturn:{state:{runId:1,seed:316}}}};
 expect(matchingCheckpoints(practice.state)).toBe(slots(100));expect(()=>parseSave(JSON.stringify({...practice,checkpoints:slots(100)}))).not.toThrow();
});
