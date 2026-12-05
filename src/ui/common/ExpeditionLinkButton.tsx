import { useEffect, useRef, useState } from 'react';
import type { RunIdentity } from '../../game/expeditionRecord';
import { holdPresentation } from '../../game/presentationPause';
import { expeditionLink } from '../../game/shareExpedition';
import { Modal } from './widgets';

/** A setup-only link; never exports notes, readings, discoveries or saved progress. */
export function ExpeditionLinkButton({identity,label='Share expedition',copyImmediately=false}:{identity:RunIdentity;label?:string;copyImmediately?:boolean}) {
  const [share,setShare]=useState<{identity:RunIdentity;link:string}|null>(null);
  const [message,setMessage]=useState('');
  const field=useRef<HTMLTextAreaElement>(null);
  useEffect(()=>share?holdPresentation():undefined,[share]);
  const copy=async(link:string)=>{
    try {await navigator.clipboard.writeText(link);setMessage('Expedition setup link copied. It contains no answers or discoveries.');return true;}
    catch {setMessage('Select the link and use your device’s Copy command.');return false;}
  };
  return <>
    <button className="btn" onClick={async()=>{
      const chosen={identity,link:expeditionLink(identity,'https://stranded-astro.games/')};
      setMessage('');
      if(!copyImmediately||!await copy(chosen.link))setShare(chosen);
    }}>{label}</button>
    {message&&!share&&<p role="status" className="faint">{message}</p>}
    {share&&<Modal label="Share expedition setup" onClose={()=>{setShare(null);setMessage('');}}>
      <h2>{share.identity.dailyDate?'Share this Daily system':'Share this expedition'}</h2>
      {share.identity.dailyDate&&<p className="callout tip">Daily system · {share.identity.dailyDate} (UTC). This dated link keeps this day’s exact setup, even when opened later.</p>}
      <p>System {share.identity.seed} · chapter {share.identity.chapter} · {share.identity.mode}. Rules {share.identity.rules}, scoring {share.identity.scoring}.</p>
      <p>Invite someone to try the same setup as a single expedition. It includes the system and challenge settings, with your assistance context. Their chapter and modifier unlocks still apply.</p>
      <p className="muted">Your numerical answers, discoveries, personal notes and saved progress stay private.</p>
      <label className="field">Expedition setup link<textarea ref={field} className="input" style={{width:'100%'}} rows={4} readOnly value={share.link}/></label>
      {message&&<p role="status">{message}</p>}
      <div className="row" style={{flexWrap:'wrap',marginTop:16}}>
        <button className="btn primary" onClick={()=>void copy(share.link)}>Copy link</button>
        <button className="btn" onClick={()=>{field.current?.focus();field.current?.select();}}>Select link</button>
        <button className="btn" onClick={()=>{setShare(null);setMessage('');}}>Done</button>
      </div>
    </Modal>}
  </>;
}
