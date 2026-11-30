import { useGame } from './store';
import { feedback } from './feedback';

export interface SpeechState { active: boolean; paused: boolean; text: string }
let state: SpeechState = { active: false, paused: false, text: '' };
const listeners = new Set<() => void>();
const update = (next: Partial<SpeechState>) => { state = { ...state, ...next }; listeners.forEach(fn => fn()); };
export const speechState = () => state;
export const speechActive = () => state.active && !state.paused;
export const subscribeSpeech = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const localVoices = () => typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices().filter(v => v.localService);
let generation = 0;
export function stopSpeech() {
  generation++;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  update({ active: false, paused: false });
}
export function speak(text: string) {
  stopSpeech();
  const s = useGame.getState();
  if (!s.accessibility.speech || !s.settings.sound || document.hidden) return;
  const voices = localVoices();
  const voice = voices.find(v => v.voiceURI === s.accessibility.speechVoice) ?? voices.find(v => v.lang.startsWith('en')) ?? voices[0];
  if (!voice) { feedback('No on-device speech voice is available. All dialogue remains readable.'); return; }
  const parts = text.slice(0, 24000).match(/[^.!?\n]+[.!?\n]*/g) ?? [text];
  const token = ++generation;
  update({ active: true, paused: false, text });
  let i = 0;
  function next() {
    if (token !== generation) return;
    if (i >= parts.length) { update({ active: false, paused: false }); return; }
    const u = new SpeechSynthesisUtterance(parts[i++]);
    u.voice = voice; u.volume = useGame.getState().accessibility.speechVolume;
    u.rate = .95; u.onend = next;
    u.onerror = () => { if (token === generation) update({ active: false, paused: false }); };
    speechSynthesis.speak(u);
  }
  next();
}
export function pauseSpeech() {
  if (!state.active || typeof speechSynthesis === 'undefined') return;
  if (state.paused) speechSynthesis.resume(); else speechSynthesis.pause();
  update({ paused: !state.paused });
}
