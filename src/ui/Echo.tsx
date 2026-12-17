import { CREW, type Voice } from '../game/narrativeState';
import { CrewPop } from './common/CrewPop';
import { useGame } from '../game/store';
import { useTypewriter } from './Intro';

export function Echo() {
  const line = useGame((s) => s.echo[0]);
  const dismiss = useGame((s) => s.dismissEcho);
  // In tool screens, keep ECHO over the stage so it never covers the side panel.
  const inTool = useGame((s) => s.screen !== 'hub' && s.screen !== 'codex');
  const storyActive = useGame(s => !!s.narrative.active);
  if (!line || storyActive) return null;
  return <EchoLineView speaker={line.speaker ?? 'echo'} key={line.id} text={line.text} mood={line.mood} onDone={dismiss} inTool={inTool} />;
}

function EchoLineView({ speaker, text, mood, onDone }: { speaker: Voice; text: string; mood?: string; onDone: () => void; inTool: boolean }) {
  const tw = useTypewriter(text, 70);
  const next = () => (tw.done ? onDone() : tw.finish());
  return <CrewPop who={speaker} name={CREW[speaker].name} alert={mood === 'alert'} onClick={next}
    text={<span className="crew-message-text"><span aria-hidden="true" className="message-size">{text}</span><span>{tw.shown}</span></span>}
    actions={<button className="btn small primary" onClick={(e) => (e.stopPropagation(), next())}>{tw.done ? 'Got it' : 'Skip'}</button>} />;
}
