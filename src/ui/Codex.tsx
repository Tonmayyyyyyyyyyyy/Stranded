import './storyVisual.css';
import { useLayoutEffect, useRef, useState } from 'react';
import { EvidenceBoard } from './Crew';
import { JournalButton } from './ExpeditionAlbum';
import { StoryInvestigations } from './StoryInvestigations';
import { RadiusFieldNotes } from './common/RadiusCrossCheck';
import { CODEX } from '../game/codex';
import { ACHIEVEMENTS } from '../game/achievements';
import { useGame } from '../game/store';
import { LESSONS, LESSON_IDS, type LessonId } from './tutorial/lessons';
import { LessonModal } from './tutorial/Tutorial';
import { AtlasGrid, CalibrationPanel } from './Atlas';
import { LOGS, playLog } from '../game/story';
import { Icon } from './common/Icon';

type Workspace='journey'|'evidence'|'logs'|'methods'|'collection';
const WORKSPACES: [Workspace,string][]=[['journey','Your expedition'],['evidence','Evidence'],['logs','Crew logs'],['methods','Methods'],['collection','Collection']];
// View preferences only: retained across a scene or a trip back to another station.
let archiveView:{workspace:Workspace;query:string;scroll:Partial<Record<Workspace,number>>}={workspace:'journey',query:'',scroll:{}};
export function Codex() {
  const s=useGame();
  const [lesson,setLesson]=useState<LessonId|null>(null);
  const [workspace,setWorkspace]=useState<Workspace>(archiveView.workspace);
  const [query,setQuery]=useState(archiveView.query);
  const scroll=useRef<HTMLDivElement>(null);
  const match=(text:string)=>text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  useLayoutEffect(()=>{const el=scroll.current;if(el)el.scrollTop=archiveView.scroll[workspace]??0;},[workspace]);
  const choose=(next:Workspace)=>{archiveView.workspace=next;setWorkspace(next);};
  const logs=s.logs.filter(id=>LOGS[id]&&match(`${LOGS[id].title} ${LOGS[id].kind} ${LOGS[id].chapter} ${LOGS[id].recordedDay??''}`));
  const lessons=LESSON_IDS.filter(id=>match(LESSONS[id].title));
  return <div ref={scroll} className="screen scroll archive-screen" onScroll={e=>{archiveView.scroll[workspace]=e.currentTarget.scrollTop;}}><div className="archive-content stack">
    <header className="row between"><div><div className="meter-label">Kestrel · field records</div><h1>Archive</h1></div><button className="btn" onClick={()=>s.go('hub')}>Back to camp</button></header>
    <nav className="archive-workspaces" aria-label="Archive workspaces">{WORKSPACES.map(([id,label])=><button key={id} className={`btn ${workspace===id?'primary':''}`} aria-pressed={workspace===id} onClick={()=>choose(id)}>{label}</button>)}</nav>
    <label className="field archive-search">Find a record<input type="search" className="input" value={query} placeholder="Search titles, chapters and methods" onChange={e=>{setQuery(e.target.value);archiveView.query=e.target.value;}}/></label>
    {query&&<button className="btn small" onClick={()=>{setQuery('');archiveView.query='';}}>Clear search</button>}
    {workspace==='journey'&&<section className="stack"><h2>Your expedition</h2><p className="muted">Your photographs, named skies and selected field notes. The numerical comparisons stay sealed until the debrief.</p><JournalButton/><AtlasGrid query={query}/><details className="panel panel-pad"><summary>Observing record · calibration</summary><CalibrationPanel/></details></section>}
    {workspace==='evidence'&&<section className="stack"><h2>Evidence</h2><p className="muted">Keep the original, your interpretation and the question still open.</p><EvidenceBoard query={query}/><RadiusFieldNotes/>{!s.settings.freeRoam&&!s.tutorial.active&&<details className="panel panel-pad" open={!query}><summary>Current chapter · evidence bench</summary><StoryInvestigations key={`${s.runId}-${s.chapter}`}/></details>}</section>}
    {workspace==='logs'&&<section className="stack"><h2>Crew logs</h2><p className="muted">Recorded watches, discoveries and Mira’s original pages. Recording day and recovery chapter are separate.</p><div className="archive-record-grid">{logs.map(id=><button key={id} className="panel panel-pad btn archive-record" onClick={()=>playLog(id)}><Icon name={LOGS[id].kind==='journal'?'book':LOGS[id].kind==='discovery'?'probe':'crew'} size={26}/><span><b>{LOGS[id].title}</b><small>Recovered in chapter {LOGS[id].chapter||'field exploration'}{LOGS[id].recordedDay!==undefined?` · Mira’s day ${LOGS[id].recordedDay}`:''}{!s.narrativeArchive.read.includes(id)?' · unread':''}</small></span></button>)}</div>{!logs.length&&<p>{query?'No logs match this search. Clear the search or try a chapter number.':'Your first field discovery or crew watch will leave a record here. You can skip a scene and read it later.'}</p>}</section>}
    {workspace==='methods'&&<section className="stack"><h2>Physics lessons</h2><p className="muted">Open a method whenever you need it. Flight School adds hands-on practice.</p><div className="archive-record-grid">{lessons.map(id=><button className="panel panel-pad btn archive-record" key={id} onClick={()=>setLesson(id)}><Icon name="book" size={24}/><span><b>{LESSONS[id].title}</b>{s.tutorial.lessons.includes(id)&&<small>Previously opened</small>}</span></button>)}</div>{!lessons.length&&<p>No methods match this search.</p>}<h2>Discoveries behind the methods</h2><div className="archive-record-grid">{CODEX.filter(c=>match(s.codex.includes(c.id)?`${c.title} ${c.year}`:'Locked historical record')).map(c=>{const open=s.codex.includes(c.id);return <article className="panel panel-pad" key={c.id}><div className="meter-label">{open?c.year:'Not yet recovered'}</div><h3>{open?c.title:'Historical record'}</h3><p className="muted">{open?c.text:'Your field milestones will add the original discovery story here.'}</p></article>;})}</div></section>}
    {workspace==='collection'&&<section className="stack"><h2>Collection</h2><p className="muted">Records of what you did. Assisted and unfinished journeys remain part of your expedition.</p><AtlasGrid query={query}/><h2>Field distinctions</h2><div className="archive-record-grid">{Object.entries(ACHIEVEMENTS).filter(([,a])=>match(`${a.name} ${a.text}`)).map(([id,a])=><article className="panel panel-pad row" key={id}><Icon name={s.achievements.includes(id)?'check':'compass'} size={26}/><div><h3>{a.name}</h3><p className="muted">{s.achievements.includes(id)?'Recorded · ':''}{a.text}</p></div></article>)}</div></section>}
  </div>{lesson&&<LessonModal id={lesson} onClose={()=>setLesson(null)}/>}</div>;
}
