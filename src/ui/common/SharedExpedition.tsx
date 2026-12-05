import { useEffect, useRef, useState } from 'react';
import { measurementMethodLabel } from '../../game/accessibility';
import { chapterUnlocked } from '../../game/campaign';
import { challengesUnlocked } from '../../game/challenges';
import { holdPresentation } from '../../game/presentationPause';
import { expeditionLink, readExpeditionLink } from '../../game/shareExpedition';
import { useGame } from '../../game/store';
import { okToReplace } from './replaceExpedition';
import { Modal, startRun } from './widgets';

/** Incoming links must be reviewable even when a saved flight or camp restores. */
export function SharedExpeditionHost() {
  const s = useGame();
  const [shared, setShared] = useState(() => readExpeditionLink(location.search));
  const [linkStatus,setLinkStatus]=useState('');
  const [manualLink,setManualLink]=useState<string|null>(null);
  const linkField=useRef<HTMLTextAreaElement>(null);
  useEffect(()=>{
    const open=(event:Event)=>{
      const link=(event as CustomEvent<unknown>).detail;
      if(typeof link!=='string')return;
      try {
        const setup=readExpeditionLink(new URL(link,location.href).search);
        if(setup){setShared(setup);setLinkStatus('');setManualLink(null);}
      } catch { /* Ignore malformed internal requests without changing the run. */ }
    };
    window.addEventListener('stranded-expedition-link',open);
    return()=>window.removeEventListener('stranded-expedition-link',open);
  },[]);
  useEffect(() => shared ? holdPresentation() : undefined, [shared]);
  if (!shared) return null;
  const { identity: i, compatible } = shared;
  const chapterReady = chapterUnlocked(s, i.chapter);
  const modifiersReady = !i.challenges.length || challengesUnlocked(s);
  return <Modal label="A shared expedition" onClose={() => setShared(null)}>
    <h2>A shared expedition</h2>
    {i.dailyDate&&<section aria-label="Daily challenge date">
      <b>Daily system · {new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'}).format(new Date(`${i.dailyDate}T00:00:00Z`))} (UTC)</b>
      <p>Daily changes at 00:00 UTC · 6:00 AM Bangladesh time. This preview keeps the displayed date and setup if the day changes while it is open.</p>
    </section>}
    <p>System {i.seed} · chapter {i.chapter} · {i.mode}. Rules {i.rules}, scoring {i.scoring}.</p>
    <p>Modifiers: {i.challenges.join(', ') || 'none'} · survival {i.survival ? 'on' : 'off'}. Sender’s assistance: {i.assisted ? 'assisted' : 'standard'}. Your assistance is recorded from your own flight.</p>
    <p>Sender’s recorded measurement methods: {i.methods?.map(measurementMethodLabel).join(', ') || 'Standard manual methods'}. Your methods are recorded when you keep your own readings.</p>
    <p>No numerical answers or story discoveries are included.</p>
    {!compatible && <p className="callout warn">This setup uses a different engine/scoring version. It cannot be reproduced by this build.</p>}
    {!chapterReady && <p>Complete the preceding campaign chapters to unlock this system.</p>}
    {!modifiersReady && <p>Unlock Astronomer modifiers before launching this setup.</p>}
    <button className="btn primary" disabled={!compatible || !chapterReady || !modifiersReady} onClick={async () => {
      if (await okToReplace()) {
        startRun(i.seed, { ...s.settings, difficulty: i.mode, survival: i.survival, challenges: i.challenges, freeRoam: false, showTruth: false, campaignRun: false, flightPractice: undefined }, i.chapter,()=>useGame.setState({dailyDate:i.dailyDate}));
        setShared(null);
      }
    }}>Launch this setup</button>
    {i.dailyDate&&<div className="stack" style={{marginTop:12}}>
      <button className="btn" onClick={async()=>{
        const link=expeditionLink(i,'https://stranded-astro.games/');setLinkStatus('');
        try {await navigator.clipboard.writeText(link);setManualLink(null);setLinkStatus('Dated challenge link copied. It keeps this date and setup.');}
        catch {setManualLink(link);setLinkStatus('Select the link below and use your device’s Copy command.');}
      }}>Copy dated challenge link</button>
      {linkStatus&&<p role="status">{linkStatus}</p>}
      {manualLink&&<><label className="field">Dated challenge link<textarea ref={linkField} className="input" style={{width:'100%'}} readOnly rows={4} value={manualLink}/></label><button className="btn small" onClick={()=>{linkField.current?.focus();linkField.current?.select();}}>Select link</button></>}
    </div>}
  </Modal>;
}
