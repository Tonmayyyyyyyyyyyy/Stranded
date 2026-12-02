import { beginSaveReplacement, parseSave, RECOVERY_KEY, SAVE_KEY, IMPORT_TRANSACTION_KEY } from './saveStorage';
import { savePhotoAsset } from './recordAssets';

export const CHECKPOINT_KEY = 'stranded-checkpoints-v1';
export const BEFORE_IMPORT_KEY = 'stranded-before-import-v1';
interface Previous { save: string | null; slots: string | null }
/** A practice save may own the preserved expedition's checkpoint store. */
export function matchingCheckpoints(state:{runId?:unknown;seed?:unknown;practiceReturn?:{state?:{runId?:unknown;seed?:unknown}}|null}) {
  try {
    const raw=localStorage.getItem(CHECKPOINT_KEY);if(!raw)return null;
    const cp=JSON.parse(raw),back=state.practiceReturn?.state;if(!Number.isSafeInteger(cp?.runId))return null;
    return cp.runId===state.runId||back&&cp.runId===back.runId?raw:null;
  } catch{return null;}
}
const put = (key:string, value:string|null) => value === null ? localStorage.removeItem(key) : localStorage.setItem(key,value);
export function previousImport(): Previous | null {
  try { const p=JSON.parse(localStorage.getItem(BEFORE_IMPORT_KEY)??'null');return p && typeof p.save==='string' && (p.slots===null||typeof p.slots==='string') ? p : null; } catch { return null; }
}
/** Main save and slots commit together. The old live state cannot autosave over
 * the installed file on pagehide. Originals remain available for undo. */
export async function installBackup(text:string) {
  const imported=parseSave(text) as ReturnType<typeof parseSave> & {checkpoints?:string|null;photos?:{id:string;data:string}[]};
  const before:Previous={save:localStorage.getItem(SAVE_KEY),slots:localStorage.getItem(CHECKPOINT_KEY)};
  const previousUndo=localStorage.getItem(BEFORE_IMPORT_KEY), recovery=localStorage.getItem(RECOVERY_KEY);
  const release=beginSaveReplacement();
  let writing=false;
  try {
    // New IDs keep existing photos intact, even if a backup reuses an ID.
    const ids=new Map<string,string>();
    for (const photo of imported.photos??[]) {
      const id=`import-${crypto.randomUUID()}`;
      const response=await fetch(photo.data);await savePhotoAsset(id,await response.blob());ids.set(photo.id,id);
    }
    const remap=(node:unknown):void=>{
      if (!node||typeof node!=='object')return;
      for (const [key,value] of Object.entries(node)) {
        if(key==='photos'&&Array.isArray(value)) for(const photo of value)if(photo&&ids.has(photo.id))photo.id=ids.get(photo.id);
        remap(value);
      }
    };
    remap(imported.state);
    if(imported.checkpoints) {const checkpoints=JSON.parse(imported.checkpoints);remap(checkpoints);imported.checkpoints=JSON.stringify(checkpoints);}
    // Another tab may have written while photographs were being staged.
    if(localStorage.getItem(SAVE_KEY)!==before.save)throw new Error('Another tab changed the expedition. Reload before restoring this backup.');
    const installed=JSON.stringify({version:imported.version,state:imported.state});
    let previousSlots:string|null=null;
    try {if(before.save)previousSlots=matchingCheckpoints(parseSave(before.save).state);} catch { /* Keep unreadable original bytes for diagnosis. */ }
    localStorage.setItem(BEFORE_IMPORT_KEY,JSON.stringify({...before,slots:previousSlots}));
    if(before.save) localStorage.setItem(RECOVERY_KEY,before.save);
    localStorage.setItem(IMPORT_TRANSACTION_KEY,JSON.stringify({before,after:{save:installed,slots:imported.checkpoints??null}}));
    writing=true;
    put(CHECKPOINT_KEY,imported.checkpoints??null);
    localStorage.setItem(SAVE_KEY,installed);
    if(localStorage.getItem(SAVE_KEY)!==installed||localStorage.getItem(CHECKPOINT_KEY)!==(imported.checkpoints??null))throw new Error('Storage verification failed.');
    localStorage.removeItem(IMPORT_TRANSACTION_KEY);
    // Keep autosaves inhibited until the caller reloads the document.
  } catch(error) {
    try {
      if(writing) { put(SAVE_KEY,before.save);put(CHECKPOINT_KEY,before.slots);localStorage.removeItem(IMPORT_TRANSACTION_KEY); }
      put(BEFORE_IMPORT_KEY,previousUndo);put(RECOVERY_KEY,recovery);
    } finally { release(); }
    throw error;
  }
}
export async function undoBackupImport() {
  const prior=previousImport();if(!prior?.save)throw new Error('No previous expedition is available.');
  const value=parseSave(prior.save);await installBackup(JSON.stringify({...value,checkpoints:prior.slots}));
}
