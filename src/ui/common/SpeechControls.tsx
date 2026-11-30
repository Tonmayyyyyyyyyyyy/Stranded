import { useSyncExternalStore } from 'react';
import { pauseSpeech, speak, speechState, stopSpeech, subscribeSpeech } from '../../game/speech';
import { useGame } from '../../game/store';

export function SpeechControls({ text }: { text: string }) {
  const enabled = useGame(s => s.accessibility.speech);
  const voice = useSyncExternalStore(subscribeSpeech, speechState);
  if (!enabled) return null;
  return <div className="row cruise-wrap speech-controls" role="group" aria-label="Read aloud controls">
    <button className="btn small" onClick={() => speak(text)}>Read aloud</button>
    <button className="btn small" disabled={!voice.active} onClick={pauseSpeech}>{voice.paused ? 'Continue speech' : 'Pause speech'}</button>
    <button className="btn small" disabled={!voice.active} onClick={stopSpeech}>Stop speech</button>
  </div>;
}
