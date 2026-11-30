import { useGame } from './store';
import { clock } from './clock';

type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
interface OfflineState { ready: boolean; update: boolean; install: boolean; error: string; supported: boolean }
let state: OfflineState = { ready: false, update: false, install: false, error: '', supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator };
let registration: ServiceWorkerRegistration | undefined;
let install: InstallPrompt | undefined;
let requestedReload = false;
const listeners = new Set<() => void>();
const update = (p: Partial<OfflineState>) => { state = { ...state, ...p }; listeners.forEach(fn => fn()); };
export const offlineState = () => state;
export const subscribeOffline = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export function startOffline() {
  if (!import.meta.env.PROD || !state.supported) return () => {};
  const prompt = (e: Event) => { e.preventDefault(); install = e as InstallPrompt; update({ install: true }); };
  const changed = () => { update({ ready: true }); if (requestedReload) location.reload(); };
  const installed = () => { install = undefined; update({ install: false }); };
  window.addEventListener('beforeinstallprompt', prompt);
  window.addEventListener('appinstalled', installed);
  navigator.serviceWorker.addEventListener('controllerchange', changed);
  void navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { scope: './', updateViaCache: 'none' }).then(reg => {
    registration = reg;
    update({ ready: !!reg.active, update: !!reg.waiting });
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') update({ update: !!reg.waiting && !!navigator.serviceWorker.controller });
        if (worker.state === 'redundant') update({ error: 'The offline download did not complete. Reconnect and try again.' });
      });
    });
    return navigator.serviceWorker.ready;
  }).then(() => update({ ready: true })).catch(() => update({ error: 'Offline installation is unavailable here. Keep a connection and try again later.' }));
  return () => { window.removeEventListener('beforeinstallprompt', prompt); window.removeEventListener('appinstalled', installed); navigator.serviceWorker.removeEventListener('controllerchange', changed); };
}
export async function installOffline() { if (install) { await install.prompt(); const choice = await install.userChoice; if (choice.outcome === 'accepted') update({ install: false }); } }
export async function checkOffline() {
  try { await registration?.update(); update({ update: !!registration?.waiting, error: '' }); }
  catch { update({ error: 'Could not check for updates. The saved offline version remains available.' }); }
}
export function applyOfflineUpdate() {
  const s = useGame.getState();
  if (!registration?.waiting || !['title', 'play', 'results'].includes(s.phase) || s.surface.manualDriving || s.screen === 'drive' || clock.realtime) return;
  try {
    // Keep a separate recovery copy before switching app code. Never clear saves or photo databases.
    s.set({ savedT: clock.t });
    const saved = localStorage.getItem('stranded-save-v1');
    if (!saved) throw new Error('Save unavailable');
    localStorage.setItem('stranded-before-update', saved);
    if (localStorage.getItem('stranded-before-update') !== saved) throw new Error('Backup unavailable');
    requestedReload = true;
    registration.waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
  } catch { update({ error: 'The save backup could not be written. Free some browser storage before updating; your current game stays open.' }); }
}
