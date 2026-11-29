import { useEffect, useRef, useState } from 'react';
import { clock } from '../game/clock';
import { LOGS, SPEAKER, STORY_CHOICES, resolveStory, type StoryLine, type StoryLog } from '../game/story';
import { chooseStory, finishScene, rememberScene, setSceneCursor, syncNarrative } from '../game/narrative';
import { storySafe } from '../game/narrativeState';
import { useGame } from '../game/store';
import { useTypewriter } from './Intro';
import { CrewPortrait } from './common/CrewPortrait';

export function StoryHost() {
  const s = useGame();
  const safe = storySafe(s, clock.realtime);
  const id = s.narrative.active ?? s.storyQueue[0];
  const resolved = id && safe ? resolveStory(id,s) : null;
  const log = resolved && id ? { ...resolved, lines: (s.narrative.snapshots[id] as StoryLine[] | undefined) ?? resolved.lines } : null;
  useEffect(() => { syncNarrative(); }, [s.phase, s.runId, s.readings, s.relayTag, s.surface, s.actsSeen, s.navFix, s.probesLaunched]);
  useEffect(() => {
    if (!safe || !id || !LOGS[id]) return;
    const before = clock.paused;
    clock.paused = true;
    clock.emit();
    const scene = resolveStory(id,useGame.getState());
    if(scene) rememberScene(id,scene);
    return () => { clock.paused = before; clock.emit(); };
  }, [id,safe]);
  if (!log || !id) return null;
  return <StoryScene key={`${s.runId}-${id}`} id={id} log={log} onClose={() => finishScene(id)} />;
}

export function StoryScene({ id, log, onClose }: { id: string; log: StoryLog; onClose: () => void }) {
  const s = useGame();
  const [i, setI] = useState(Math.min(s.narrative.cursor[id] ?? 0,log.lines.length-1));
  const line = log.lines[i];
  const tw = useTypewriter(line.text, 60);
  const sp = SPEAKER[line.who];
  const close = useRef<HTMLButtonElement>(null);
  const option = log.choice && STORY_CHOICES[log.choice];
  const selected = log.choice && s.narrative.choices[log.choice];
  const atChoice = i === log.lines.length-1 && option && tw.done;
  const next = () => {
    if (!tw.done) return tw.finish();
    if (i < log.lines.length - 1) { setSceneCursor(id,i+1); setI(i+1); }
    else onClose();
  };
  useEffect(() => {
    const prior = document.activeElement as HTMLElement | null;
    close.current?.focus();
    return () => { if (prior?.isConnected) prior.focus(); };
  }, []);
  return <div className="modal-back story-back">
    <section className={`panel story-card ${log.kind}`} role="dialog" aria-modal="true" aria-labelledby="story-title"
      onKeyDown={e => {
        if(e.key==='Escape') {e.stopPropagation();onClose();}
        if(e.key==='Tab') {
          const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
          const first=buttons[0],last=buttons.at(-1);
          if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
          else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
        }
      }}>
      <div className="row between"><span className="meter-label">{log.kind === 'journal' ? 'Original journal' : log.kind === 'discovery' ? 'Field record' : 'Crew watch'} · {i+1}/{log.lines.length}</span>
        <span className="faint">Saved to Logs</span></div>
      <h2 id="story-title">{log.title}</h2>
      {log.recordedDay !== undefined && <div className="faint">Mira’s day {log.recordedDay} · recovered in chapter {log.chapter}</div>}
      <div className="story-speaker-row">
        {line.who !== 'note' && line.who !== 'navigator' && <CrewPortrait who={line.who} size={88} />}
        <div>{sp.name && <div className={`story-who ${sp.cls}`}>{line.who === 'navigator' ? s.navigatorName || 'Navigator' : sp.name}</div>}
          <p className={line.who === 'note' ? 'story-note' : line.who === 'mira' ? 'story-journal' : ''}>{tw.shown}</p></div>
      </div>
      {atChoice && <div className="story-choices stack"><b>{option.prompt}</b>
        {selected ? <><p>You chose · {option.options.find(o=>o.id===selected)?.text}</p><p>{option.options.find(o=>o.id===selected)?.reply}</p></> :
          log.chapter === s.chapter ? option.options.map(o=><button className="btn" key={o.id} onClick={()=>chooseStory(log.choice!,o.id)}>{o.text}</button>) : <p className="faint">This choice belongs to that chapter’s crew watch.</p>}
      </div>}
      <div className="row between"><button ref={close} className="btn ghost small" onClick={onClose}>Save for later</button>
        <button className="btn primary" onClick={next}>{!tw.done ? 'Show line' : i < log.lines.length-1 ? 'Next' : 'Close'}</button></div>
    </section>
  </div>;
}
