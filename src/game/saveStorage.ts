import { PRIMARY_KEYS } from '../engine/chain';
import { holdPresentation } from './presentationPause';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

export const SAVE_KEY = 'stranded-save-v1';
export const RECOVERY_KEY = 'stranded-last-good';
export const IMPORT_TRANSACTION_KEY = 'stranded-import-transaction-v1';
/** Finish or roll back an interrupted multi-key restore before hydration. */
function recoverImport() {
  const raw=localStorage.getItem(IMPORT_TRANSACTION_KEY);if(!raw)return;
  const tx=JSON.parse(raw);
  if(!tx?.before||!tx?.after||typeof tx.after.save!=='string')throw new Error('Unreadable restore transaction');
  const choice=localStorage.getItem(SAVE_KEY)===tx.after.save?tx.after:tx.before;
  if(choice.save!==null)parseSave(choice.save);
  const put=(key:string,value:string|null)=>value===null?localStorage.removeItem(key):localStorage.setItem(key,value);
  put('stranded-checkpoints-v1',choice.slots);put(SAVE_KEY,choice.save);localStorage.removeItem(IMPORT_TRANSACTION_KEY);
}
let problem = '';
let preserveUnreadable = false;
let competingTab = false;
let replacing = false;
let observedSave: string | null | undefined;
export const saveReadOnly = () => competingTab || replacing || preserveUnreadable;
/** Check synchronously too: a storage event may still be queued in another tab. */
export function canWriteSave() {
  if (saveReadOnly()) return false;
  try {
    if (observedSave !== undefined && localStorage.getItem(SAVE_KEY) !== observedSave) { lockCompetingTab(); return false; }
    return true;
  } catch { return false; }
}
function lockCompetingTab() {
  if (competingTab) return;
  competingTab = true; holdPresentation();
  report('Another tab changed this expedition. This tab is paused and will not overwrite it. Download a backup here, then reload to use the latest save.');
}
/** Hold autosaves, including pagehide, until a verified replacement reloads. */
export function beginSaveReplacement() {
  if(observedSave!==undefined&&localStorage.getItem(SAVE_KEY)!==observedSave)lockCompetingTab();
  if (competingTab || replacing) throw new Error('Reload this tab before restoring a backup; another save operation is active.');
  replacing = true;
  return () => { replacing = false; };
}
export function guardSaveTabs() {
  try { observedSave = localStorage.getItem(SAVE_KEY); } catch { /* Read errors are reported by storage. */ }
  const changed = (event: StorageEvent) => {
    if (event.key !== SAVE_KEY || !event.newValue || competingTab) return;
    lockCompetingTab();
  };
  window.addEventListener('storage', changed);
  return () => window.removeEventListener('storage', changed);
}

const listeners = new Set<() => void>();
export const saveProblem = () => problem;
export const subscribeSaveProblem = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function report(message: string) { problem = message; listeners.forEach(fn => fn()); }
export function parseSave(text: string): StorageValue<Record<string, unknown>> {
  if (text.length > 30_000_000) throw new Error('This backup is too large.');
  let value;
  try { value = JSON.parse(text, (key, item) => {
    if (['__proto__','constructor','prototype'].includes(key)) throw new Error('Invalid backup property.');
    return item;
  }); } catch (error) {
    if (error instanceof SyntaxError) throw new Error('This file is not a complete JSON backup. Choose the original expedition backup downloaded by the game.');
    throw error;
  }
  if (!value || !value.state || typeof value.state !== 'object' || Array.isArray(value.state) || !Number.isInteger(value.version) || value.version > 3) throw new Error('Unsupported save format.');
  const s = value.state;
  if (value.photos !== undefined && (!Array.isArray(value.photos) || value.photos.some((p: {id?: unknown; data?: unknown}) => !p || typeof p.id !== 'string' || typeof p.data !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.data)))) throw new Error('Invalid photograph data.');
  if (value.checkpoints !== undefined && value.checkpoints !== null && typeof value.checkpoints !== 'string') throw new Error('Invalid checkpoint data.');
  if (value.checkpoints) {
    let cp;
    try { cp = JSON.parse(value.checkpoints,(key,item)=>{if(['__proto__','constructor','prototype'].includes(key))throw new Error('Invalid checkpoint property.');return item;}); } catch { throw new Error('The checkpoint records could not be read.'); }
    const back=s.practiceReturn?.state;
    const owner=cp&&Number.isSafeInteger(cp.runId)?cp.runId===s.runId?s:back&&cp.runId===back.runId?back:null:null;
    const valid = (slot: {t:number;savedAt:number;state?:Record<string,unknown>}|null):boolean => {
      if(slot===null)return true;
      const state=slot?.state;
      if(!slot||!state||state.seed!==owner?.seed||!Number.isFinite(slot.t)||slot.t<0||!Number.isFinite(slot.savedAt))return false;
      if(['set','go','newGame','addReading','setSheet','unlock','say','dismissEcho','toggleReading','removeReading'].some(key=>key in state))return false;
      if(['readings','logs','atlas'].some(key=>state[key]!==undefined&&!Array.isArray(state[key])))return false;
      if(state.settings!==undefined){const settings=state.settings as {difficulty?:string};if(!settings||typeof settings!=='object'||!['stargazer','cadet','navigator','astronomer','legend'].includes(settings.difficulty??''))return false;}
      return true;
    };
    if (!cp || !Number.isSafeInteger(cp.runId) || !owner || !Array.isArray(cp.slots) || cp.slots.length !== 3 || !cp.slots.every(valid) || !(cp.prelaunch === null || valid(cp.prelaunch)) || cp.beforeLoad!==undefined&&!valid(cp.beforeLoad) || [cp.savedUses,cp.rewindUses].some(count=>count!==undefined&&(!Number.isSafeInteger(count)||count<0))) throw new Error('Checkpoint records do not belong to this expedition.');
  }
  if (!Number.isSafeInteger(s.seed) || !Number.isInteger(s.chapter) || s.chapter < 1 || s.chapter > 9 || !Number.isFinite(s.savedT) || s.savedT < 0 || !s.settings || !['stargazer','cadet','navigator','astronomer','legend'].includes(s.settings.difficulty) || !['title','intro','prologue','play','ascent','departure','flight','fold','landing','hop','results'].includes(s.phase)) throw new Error('The expedition record is incomplete.');
  for (const key of ['set','go','newGame','addReading','setSheet','unlock','say','dismissEcho','toggleReading','removeReading']) if (key in s) throw new Error('Backup contains an invalid action.');
  for (const key of ['readings','logs','atlas']) if (s[key] !== undefined && !Array.isArray(s[key])) throw new Error(`Invalid ${key} record.`);
  if (s.readings?.some((r: Record<string, unknown>) => !r || !PRIMARY_KEYS.includes(r.key as never) || !Number.isFinite(r.value) || !Number.isFinite(r.at))) throw new Error('Invalid observation record.');
  for (const key of ['surface','survival','campaign','tutorial','narrative','settings']) if (s[key] !== undefined && (!s[key] || typeof s[key] !== 'object' || Array.isArray(s[key]))) throw new Error(`Invalid ${key} state.`);
  if (s.runtimeSnapshots) {
    if (typeof s.runtimeSnapshots !== 'object' || Array.isArray(s.runtimeSnapshots)) throw new Error('Invalid flight snapshots.');
    const ascent = s.runtimeSnapshots.ascent;
    if (ascent && (!ascent.state || ['r','th','vr','vt','pitch','dv','t'].some(k => !Number.isFinite(ascent.state[k])) || ascent.state.r <= 0 || ascent.state.dv < 0 || ascent.state.t < 0)) throw new Error('Invalid ascent snapshot.');
    for (const key of ['prologue','landing']) {
      const f = s.runtimeSnapshots[key];
      if (f && (!f.d || !Array.isArray(f.said) || ['x','y','vx','vy','fuel','t'].some(k => !Number.isFinite(f.d[k])) || f.d.fuel < 0 || !['cabin','tumble','stabilize','deorbit','entry','descent','landed'].includes(f.stage))) throw new Error('Invalid landing snapshot.');
    }
  }
  return value;
}
/** Storage failures leave the live expedition available for download. */
export function reliableStorage<T>(): PersistStorage<T> {
  return {
    getItem(name) {
      try {
        if(name===SAVE_KEY)recoverImport();
        const raw = localStorage.getItem(name);
        if (!raw) return null;
        try { return parseSave(raw) as StorageValue<T>; }
        catch {
          const backup = localStorage.getItem(RECOVERY_KEY);
          if (backup) { const recovered = parseSave(backup); report('Recovered the previous valid save. Export a backup before continuing.'); return recovered as StorageValue<T>; }
          preserveUnreadable = true;
          report('The saved expedition could not be read. Its original data has been retained.'); return null;
        }
      } catch { report('Browser storage is unavailable. Keep this tab open and download a backup.'); return null; }
    },
    setItem(name, value) {
      try {
        if (!canWriteSave()) return;
        const text = JSON.stringify(value); parseSave(text);
        // Never replace the recovery record with an unreadable previous save.
        const previous = localStorage.getItem(name);
        if (previous) { try { parseSave(previous); localStorage.setItem(RECOVERY_KEY, previous); } catch { /* Retain existing recovery data. */ } }
        localStorage.setItem(name, text);
        if (localStorage.getItem(name) !== text) throw new Error('Save verification failed');
        if (name === SAVE_KEY && observedSave !== undefined) observedSave = text;
      } catch { report('Your latest progress could not be saved. Keep this tab open and download a backup.'); }
    },
    removeItem(name) { try { localStorage.removeItem(name); } catch { report('Browser storage is unavailable.'); } },
  };
}

/** Fill absent schema fields without replacing recorded arrays or quantities. */
export function mergeSaveDefaults<T>(defaults: T, saved: Partial<T>): T {
  const result = { ...defaults };
  for (const key of Object.keys(saved) as (keyof T)[]) {
    const value = saved[key], base = defaults[key];
    if (typeof base === 'function' || value === undefined) continue;
    result[key] = value && base && typeof value === 'object' && typeof base === 'object' && !Array.isArray(value) && !Array.isArray(base)
      ? mergeSaveDefaults(base, value) : value as T[keyof T];
  }
  return result;
}
