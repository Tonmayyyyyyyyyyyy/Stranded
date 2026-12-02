import { saveProblem, subscribeSaveProblem } from '../../game/saveStorage';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useGame } from '../../game/store';
import { presentation } from '../../game/accessibility';
import { feedback, stopHaptics, subscribeFeedback, type Feedback } from '../../game/feedback';
import { activeDialog, subscribeDialogs } from './dialogFocus';
import { stopSpeech, speechState, subscribeSpeech, pauseSpeech, speak } from '../../game/speech';
import { sfx, musicAccent } from '../../game/audio';

export function PresentationHost() {
  const dialog = useSyncExternalStore(subscribeDialogs, activeDialog);
  const storageProblem = useSyncExternalStore(subscribeSaveProblem, saveProblem);
  const prefs = useGame(s => s.accessibility);
  const sound = useGame(s => s.settings.sound);
  const [message, setMessage] = useState<Feedback | null>(null);
  const voice = useSyncExternalStore(subscribeSpeech, speechState);
  useEffect(() => {
    Object.assign(presentation, prefs);
    const root = document.documentElement;
    root.style.setProperty('--text-scale', String(prefs.textSize));
    root.dataset.contrast = prefs.highContrast ? 'high' : 'standard';
    root.dataset.comfort = String(prefs.comfortableText);
    root.dataset.text = prefs.textSize === 1 ? 'standard' : 'large';
    root.dataset.motion = prefs.reducedMotion ? 'reduced' : 'full';
    root.dataset.targets = prefs.largeTargets ? 'large' : 'standard';
    if (!prefs.haptics) stopHaptics();
  }, [prefs]);
  useEffect(() => { if (!sound || !prefs.speech) stopSpeech(); }, [sound, prefs.speech]);
  useEffect(() => {
    const hidden = () => { if (document.hidden) { stopSpeech(); stopHaptics(); } };
    document.addEventListener('visibilitychange', hidden);
    const off = subscribeFeedback(setMessage);
    const unsub = useGame.subscribe((s, old) => {
      if (s.runId !== old.runId || s.phase !== old.phase) { stopSpeech(); setMessage(null); return; }
      if (s.readings.length > old.readings.length) feedback('Reading saved · ready to compare', 'milestone');
      if (s.sheet !== old.sheet && Object.keys(s.sheet).length) feedback('Model updated · review your values and uncertainty', 'model');
      if (!s.firstDiscovery && s.logs.length > old.logs.length) { feedback('A new crew record is ready in Logs', 'milestone'); sfx('radio'); }
      if (!s.firstDiscovery && s.codex.length > old.codex.length) { feedback('Discovery recorded in your Codex', 'milestone'); sfx('unlock'); musicAccent('discovery'); }
      if (s.screen === 'hub' && old.screen === 'drive') { feedback('Back at camp · field journey saved', 'milestone'); sfx('log'); musicAccent('return'); }
    });
    return () => { off(); unsub(); stopSpeech(); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  useEffect(() => { if (message) { const timer = setTimeout(() => setMessage(null), 4200); return () => clearTimeout(timer); } }, [message]);
  const host = dialog ?? document.querySelector<HTMLElement>('[data-feedback-slot]') ?? document.body;
  return createPortal(<div data-live-feedback className={`presentation-feedback${host !== document.body ? ' feedback-inline' : ''}`}>
    {storageProblem && <div className="feedback-card panel" role="alert">{storageProblem}<button className="btn small" onClick={() => window.dispatchEvent(new Event('stranded-access'))}>Open backups</button></div>}
    <div role="status" aria-label={message?.label} aria-live="polite" aria-atomic="true">{message && (prefs.captions || message.kind !== 'action') && <div key={message.serial} className={`feedback-card panel ${message.kind}`}>{message.text}</div>}</div>
    {voice.active && <div className="panel speech-player" role="group" aria-label="Speech playback">
      <span>Reading aloud</span><button className="btn small" onClick={pauseSpeech}>{voice.paused ? 'Continue' : 'Pause'}</button><button className="btn small" onClick={() => speak(voice.text)}>Repeat</button><button className="btn small" onClick={stopSpeech}>Stop</button>
    </div>}
  </div>, host);
}
