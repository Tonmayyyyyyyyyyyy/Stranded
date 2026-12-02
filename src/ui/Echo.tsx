import { CREW, type Voice } from '../game/narrativeState';
import { CrewPortrait } from './common/CrewPortrait';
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

function EchoLineView({ speaker, text, mood, onDone, inTool }: { speaker: Voice; text: string; mood?: string; onDone: () => void; inTool: boolean }) {
  const tw = useTypewriter(text, 70);
  return (
    <div className={`echo panel panel-pad ${mood === 'alert' ? 'alert' : ''} ${inTool ? 'in-tool' : ''}`} onClick={() => (tw.done ? onDone() : tw.finish())}>
      <CrewPortrait who={speaker} size={50} />
      <div style={{ flex: 1 }}>
        <div className="name">{CREW[speaker].name}</div>
        <div className="text crew-message-text"><span aria-hidden="true" className="message-size">{text}</span><span>{tw.shown}</span></div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn small primary" onClick={(e) => (e.stopPropagation(), tw.done ? onDone() : tw.finish())}>
            {tw.done ? 'Got it' : 'Skip'}
          </button>
        </div>
      </div>
    </div>
  );
}
