import { PRIMARY_KEYS } from '../engine/chain';
import { holdPresentation } from './presentationPause';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

export const SAVE_KEY = 'stranded-save-v1';
export const RECOVERY_KEY = 'stranded-last-good';
let problem = '';
let preserveUnreadable = false;
let competingTab = false;
export function guardSaveTabs() {
  const changed = (event: StorageEvent) => {
    if (event.key !== SAVE_KEY || !event.newValue || competingTab) return;
    competingTab = true; holdPresentation();
    report('Another tab changed this expedition. This tab is paused and will not overwrite it. Download a backup here, then reload to use the latest save.');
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
  const value = JSON.parse(text, (key, item) => {
    if (['__proto__','constructor','prototype'].includes(key)) throw new Error('Invalid backup property.');
    return item;
  });
  if (!value || !value.state || typeof value.state !== 'object' || Array.isArray(value.state) || !Number.isInteger(value.version) || value.version > 3) throw new Error('Unsupported save format.');
  const s = value.state;
  if (value.photos !== undefined && (!Array.isArray(value.photos) || value.photos.some((p: {id?: unknown; data?: unknown}) => !p || typeof p.id !== 'string' || typeof p.data !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.data)))) throw new Error('Invalid photograph data.');
  if (value.checkpoints !== undefined && value.checkpoints !== null && typeof value.checkpoints !== 'string') throw new Error('Invalid checkpoint data.');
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
      if (f && (!f.d || !Array.isArray(f.said) || ['x','y','vx','vy','fuel','t'].some(k => !Number.isFinite(f.d[k])) || f.d.fuel < 0 || !['tumble','stabilize','deorbit','entry','descent','landed'].includes(f.stage))) throw new Error('Invalid landing snapshot.');
    }
  }
  return value;
}
/** Storage failures leave the live expedition available for download. */
export function reliableStorage<T>(): PersistStorage<T> {
  return {
    getItem(name) {
      try {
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
        if (preserveUnreadable || competingTab) return;
        const text = JSON.stringify(value); parseSave(text);
        // Never replace the recovery record with an unreadable previous save.
        const previous = localStorage.getItem(name);
        if (previous) { try { parseSave(previous); localStorage.setItem(RECOVERY_KEY, previous); } catch { /* Retain existing recovery data. */ } }
        localStorage.setItem(name, text);
        if (localStorage.getItem(name) !== text) throw new Error('Save verification failed');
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
