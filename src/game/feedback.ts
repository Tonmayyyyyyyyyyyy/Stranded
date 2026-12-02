import { presentation } from './accessibility';
import type { Cue } from './synth';

export interface Feedback { text: string; kind: 'action' | 'milestone' | 'model'; serial: number; label?: string }
const listeners = new Set<(f: Feedback) => void>();
let serial = 0;
const recent = new Map<string, number>();
export function feedback(text: string, kind: Feedback['kind'] = 'action', cooldown = 2000, label?: string) {
  const now = Date.now();
  if (now - (recent.get(text) ?? 0) < cooldown) return;
  recent.set(text, now);
  if (recent.size > 100) recent.delete(recent.keys().next().value!);
  listeners.forEach(fn => fn({ text, kind, serial: ++serial, label }));
}
export const subscribeFeedback = (fn: (f: Feedback) => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const captions: Partial<Record<Cue, string>> = {
  shutter: 'Camera shutter · exposure taken', radio: 'Radio transmission', log: 'Log updated',
  launch: 'Engine ignition', chute: 'Parachute deployment', touchdown: 'Touchdown contact', scan: 'Scanner sweep',
};
const pulses: Partial<Record<Cue, number>> = { tick: 9, click: 8, detent: 8, shutter: 14, launch: 24, touchdown: 22 };
let lastHaptic = 0;
const hapticsReady = () => typeof navigator !== 'undefined' && !!navigator.vibrate && !!navigator.userActivation?.hasBeenActive;
export function stopHaptics() { if (hapticsReady()) { try { navigator.vibrate(0); } catch { /* Optional device API. */ } } }
export function haptic(duration = 12) {
  if (!presentation.haptics || !hapticsReady() || document.hidden || Date.now() - lastHaptic < 80) return;
  lastHaptic = Date.now();
  try { navigator.vibrate(Math.min(30, duration)); } catch { /* Optional hardware, never required for an action. */ }
}
export function cueFeedback(cue: Cue) {
  if (captions[cue]) feedback(captions[cue]!);
  if (pulses[cue]) haptic(pulses[cue]);
}
