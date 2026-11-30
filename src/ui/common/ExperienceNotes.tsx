import { useState } from 'react';
import { useGame } from '../../game/store';
import { EXPERIENCE_INTERESTS } from '../../game/engagement';
import { downloadBlob } from '../../game/recordAssets';
import { Modal } from './widgets';

export function ExperienceNotes() {
  const [open,setOpen]=useState(false),[interest,setInterest]=useState(''),[note,setNote]=useState('');
  const [ratings,setRatings]=useState<Record<string,string>>({});
  const [preview,setPreview]=useState('');
  const questions=['I understood what to do next','My actions felt useful','The controls felt comfortable','I wanted to explore another question'];
  return <><button className="btn small" onClick={()=>setOpen(true)}>Experience notes · optional</button>{open&&<Modal onClose={()=>setOpen(false)}>
    <h2>How did this session feel?</h2><p>Your experience matters whether you finished, paused or chose another activity. Drafts are held on this screen only. Download them if you want to keep them. Nothing is uploaded.</p>
    <label className="field">What interested you today?<select aria-label="What interested you today?" value={interest} onChange={e=>{setInterest(e.target.value);setPreview('');}}><option value="">Prefer not to choose</option>{EXPERIENCE_INTERESTS.map(i=><option key={i}>{i}</option>)}</select></label>
    {questions.map(q=><label className="field" key={q}>{q}<select aria-label={q} value={ratings[q]??''} onChange={e=>{setRatings({...ratings,[q]:e.target.value});setPreview('');}}><option value="">Leave unanswered</option>{['Not yet','Sometimes','Mostly','Yes','Not applicable'].map(a=><option key={a}>{a}</option>)}</select></label>)}
    <label className="field">A moment you enjoyed, or something that got in your way<textarea rows={3} maxLength={1200} value={note} onChange={e=>{setNote(e.target.value);setPreview('');}} /></label>
    <button className="btn" onClick={()=>{const s=useGame.getState();setPreview(JSON.stringify({format:1,context:s.firstDiscovery?'first-discovery':s.settings.freeRoam?'free-roam':s.tutorial.active?'school':'expedition',chapter:s.chapter,interest,ratings,note},null,2));}}>Preview my notes</button>
    {preview&&<><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{preview}</pre><button className="btn primary" onClick={()=>downloadBlob(new Blob([preview],{type:'application/json'}),'stranded-experience-notes.json')}>Download these notes</button></>}
    <p className="faint">Skip any question. No grade, reward or required return visit is attached. Review any personal information you wrote before sharing the downloaded file.</p>
  </Modal>}</>;
}
