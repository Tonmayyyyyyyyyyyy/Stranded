import { useState, useSyncExternalStore } from 'react';
import { useGame } from '../../game/store';
import { clock } from '../../game/clock';
import { downloadBlob, readPhotoAsset, savePhotoAsset } from '../../game/recordAssets';
import { parseSave, SAVE_KEY, RECOVERY_KEY, saveProblem, subscribeSaveProblem } from '../../game/saveStorage';

export function SaveSettings() {
  const problem = useSyncExternalStore(subscribeSaveProblem, saveProblem);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [preview, setPreview] = useState('');
  const backup = async () => {
    try {
      setMessage('Preparing expedition and photographs…');
      const state = JSON.parse(JSON.stringify({ ...useGame.getState(), savedT: clock.t }));
      const photos = [];
      let missingPhotos = 0;
      for (const photo of state.memories.photos) {
        let blob: Blob | null = null;
        try { blob = await readPhotoAsset(photo.id); } catch { /* Preserve the playable save even if photo storage is blocked. */ }
        if (!blob) missingPhotos++;
        if (blob) {
          const data = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob); });
          photos.push({ id: photo.id, data });
        }
      }
      let checkpoints: string | null = null;
      try { checkpoints = localStorage.getItem('stranded-checkpoints-v1'); } catch { /* The live expedition can still be downloaded when storage is blocked. */ }
      downloadBlob(new Blob([JSON.stringify({ version: 3, state, checkpoints, photos })], { type: 'application/json' }), 'stranded-expedition.json');
      setMessage(`Backup downloaded with available photographs and checkpoint records.${missingPhotos ? ` ${missingPhotos} photographs were unavailable; their Journal records are included.` : ''}`);
    } catch { setMessage('The full backup could not be prepared. Try downloading photographs separately from the Journal.'); }
  };
  return <section className="stack"><h3>Expedition backups</h3>
    {problem && <p role="alert">{problem}</p>}
    <p>Download the playable expedition, preferences and Journal records. Available Journal photographs and checkpoint records are included. Keep a backup before moving devices or clearing browser data.</p>
    <button className="btn" onClick={backup}>Download expedition backup</button>
    <label className="field">Inspect a backup<input type="file" accept=".json,application/json" onChange={async e => {
      setPending(null);
      try {
        const file = e.target.files?.[0]; if (!file) return;
        if (file.size > 30_000_000) throw new Error('Backup exceeds the size limit.');
        const text = await file.text(), value = parseSave(text), s = value.state;
        setPreview(`System ${s.seed} · chapter ${s.chapter} · ${s.phase} · ${Number(s.savedT).toFixed(0)} expedition seconds`);
        setPending(text); setMessage('Backup inspected. Download your current expedition before replacing it.');
      } catch (error) { setMessage(error instanceof Error ? error.message : 'Backup could not be read.'); }
    }} /></label>
    {pending && <><p>{preview}</p><button className="btn" onClick={async () => {
      try { const imported = JSON.parse(pending);
        for (const photo of imported.photos ?? []) { const response = await fetch(photo.data); await savePhotoAsset(photo.id, await response.blob()); }
        const current = localStorage.getItem(SAVE_KEY); if (current) localStorage.setItem(RECOVERY_KEY, current); const previousSlots = localStorage.getItem('stranded-checkpoints-v1');
        if (previousSlots) localStorage.setItem('stranded-checkpoints-before-import', previousSlots);
        if (imported.checkpoints) localStorage.setItem('stranded-checkpoints-v1', imported.checkpoints);
        localStorage.setItem(SAVE_KEY, pending); location.reload(); }
      catch { setMessage('Backup could not be installed. Your current expedition remains open.'); }
    }}>Replace current expedition with this backup</button></>}
    <button className="btn small" onClick={() => {
      const s = useGame.getState();
      setPreview(JSON.stringify({ format: 1, seed: s.seed, chapter: s.chapter, phase: s.phase, difficulty: s.settings.difficulty, rules: s.settings.rulesetVersion, time: clock.t, readings: s.readings.length, screen: s.screen, storageProblem: problem || null }, null, 2));
      setPending(null);
    }}>Preview local diagnostic report</button>
    {preview && !pending && <><pre style={{whiteSpace:'pre-wrap'}}>{preview}</pre><button className="btn small" onClick={() => downloadBlob(new Blob([preview], { type: 'application/json' }), 'stranded-diagnostic.json')}>Download diagnostic report</button><p className="faint">Contains only the fields shown above. No names, story notes or photographs. Nothing is uploaded.</p></>}
    <p role="status">{message}</p>
  </section>;
}
