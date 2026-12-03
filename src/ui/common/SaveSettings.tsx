import { useEffect, useState, useSyncExternalStore } from 'react';
import { useGame } from '../../game/store';
import { clock } from '../../game/clock';
import { downloadBlob, readPhotoAsset } from '../../game/recordAssets';
import { parseSave, saveProblem, subscribeSaveProblem } from '../../game/saveStorage';
import { installBackup, previousImport, undoBackupImport, matchingCheckpoints } from '../../game/saveImport';
import { holdPresentation } from '../../game/presentationPause';
import { DAY } from '../../engine/constants';
import { Modal } from './widgets';
import { OfflineSettings } from './OfflineSettings';

export function SaveButton() {
  const [open,setOpen]=useState(false);
  return <><button className="btn small" onClick={()=>setOpen(true)}>Saves & backups</button>{open&&<SavePanel onClose={()=>setOpen(false)}/>}</>;
}
function SavePanel({onClose}:{onClose:()=>void}) {
  useEffect(()=>holdPresentation(),[]);
  return <Modal onClose={onClose} label="Saves and backups"><h2>Saves & backups</h2><p>The expedition is paused while you manage its backups.</p><details><summary>Offline play & game updates</summary><OfflineSettings/></details><SaveSettings/></Modal>;
}

export function SaveSettings() {
  const problem = useSyncExternalStore(subscribeSaveProblem, saveProblem);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [preview, setPreview] = useState('');
  const [confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false);
  const [undoConfirm,setUndoConfirm]=useState(false);
  const [canUndo]=useState(()=>!!previousImport());
  const backup = async () => {
    try {
      setMessage('Preparing expedition and photographs…');
      const state = JSON.parse(JSON.stringify({ ...useGame.getState(), savedT: clock.t }));
      const checkpoints=matchingCheckpoints(state);
      const photos = [];
      let missingPhotos = 0;
      const references=new Set<string>();
      const collect=(node:unknown):void=>{if(!node||typeof node!=='object')return;for(const[key,value]of Object.entries(node)){if(key==='photos'&&Array.isArray(value))for(const photo of value)if(typeof photo?.id==='string')references.add(photo.id);collect(value);}};
      collect(state);
      if(checkpoints)collect(JSON.parse(checkpoints));
      for (const id of references) {
        let blob: Blob | null = null;
        try { blob = await readPhotoAsset(id); } catch { /* Preserve the playable save even if photo storage is blocked. */ }
        if (!blob) missingPhotos++;
        if (blob) {
          const data = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob); });
          photos.push({ id, data });
        }
      }
      downloadBlob(new Blob([JSON.stringify({ version: 3, state, checkpoints, photos })], { type: 'application/json' }), 'stranded-expedition.json');
      setMessage(`Backup downloaded with available photographs and checkpoint records.${missingPhotos ? ` ${missingPhotos} photographs were unavailable; their Journal records are included.` : ''}`);
    } catch { setMessage('The full backup could not be prepared. Try downloading photographs separately from the Journal.'); }
  };
  return <section className="stack"><h3>Expedition backups</h3>
    {problem && <p role="alert">{problem}</p>}
    <p>Download the playable expedition, preferences and Journal records. Available Journal photographs and checkpoint records are included. Keep a backup before moving devices or clearing browser data.</p>
    <button className="btn" onClick={backup}>Download expedition backup</button>
    <label className="field">Inspect a backup<input aria-label="Inspect a backup" type="file" accept=".json,application/json" onChange={async e => {
      setPending(null);setPreview('');
      try {
        const file = e.target.files?.[0]; if (!file) return;
        if (file.size > 30_000_000) throw new Error('Backup exceeds the size limit.');
        const text = await file.text(), value = parseSave(text), s = value.state;
        setPreview(`System ${s.seed} · chapter ${s.chapter} · ${s.phase} · expedition day ${(Number(s.savedT)/DAY+1).toFixed(2)}`);
        setPending(text); setMessage('Backup inspected. Download your current expedition before replacing it.');
      } catch (error) { setMessage(error instanceof Error ? error.message : 'Backup could not be read.'); }
    }} /></label>
    {pending && <><p>{preview}</p><button className="btn" disabled={busy} onClick={()=>setConfirm(true)}>Replace current expedition with this backup</button></>}
    {canUndo&&<button className="btn small" disabled={busy} onClick={()=>setUndoConfirm(true)}>Restore previous expedition</button>}
    {(confirm||undoConfirm)&&<Modal onClose={()=>{if(!busy){setConfirm(false);setUndoConfirm(false);}}} label="Confirm expedition replacement"><h2>Restore this expedition?</h2><p>{undoConfirm?'Return to the expedition and checkpoint slots kept before the last replacement.':preview}</p><p>Your current expedition and all three checkpoint slots will be replaced. Its recovery copy stays available under Saves & backups. Existing photographs are retained.</p><div className="row"><button className="btn primary" disabled={busy} onClick={()=>{setConfirm(false);setUndoConfirm(false);}}>Keep current expedition</button><button className="btn" disabled={busy} onClick={async()=>{setBusy(true);try{if(undoConfirm)await undoBackupImport();else await installBackup(pending!);location.reload();}catch(error){setMessage(error instanceof Error?error.message:'Backup could not be installed.');setConfirm(false);setUndoConfirm(false);setBusy(false);}}}>{busy?'Restoring…':'Restore expedition and checkpoints'}</button></div></Modal>}
    <button className="btn small" onClick={() => {
      const s = useGame.getState();
      setPreview(JSON.stringify({ format: 1, seed: s.seed, chapter: s.chapter, phase: s.phase, difficulty: s.settings.difficulty, rules: s.settings.rulesetVersion, time: clock.t, readings: s.readings.length, screen: s.screen, storageProblem: problem || null }, null, 2));
      setPending(null);
    }}>Preview local diagnostic report</button>
    {preview && !pending && <><pre style={{whiteSpace:'pre-wrap'}}>{preview}</pre><button className="btn small" onClick={() => downloadBlob(new Blob([preview], { type: 'application/json' }), 'stranded-diagnostic.json')}>Download diagnostic report</button><p className="faint">Contains only the fields shown above. No names, story notes or photographs. Nothing is uploaded.</p></>}
    <p role="status">{message}</p>
  </section>;
}
