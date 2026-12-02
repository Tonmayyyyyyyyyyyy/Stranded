import { useEffect, useRef, useState } from 'react';
import { capturePhotoScene, type PhotoFrame } from '../../game/photoScenes';
import { holdPresentation } from '../../game/presentationPause';
import { savePhotoAsset, downloadBlob } from '../../game/recordAssets';
import { useGame } from '../../game/store';
import { sfx } from '../../game/audio';
import { Modal, toast } from './widgets';
import { DAY } from '../../engine/constants';
import { JournalButton } from '../ExpeditionAlbum';
import { preserveExpedition } from '../../game/expeditionRecords';

export function PhotoButton() {
  const [frame, setFrame] = useState<PhotoFrame | null>(null);
  const release = useRef<(() => void) | null>(null);
  useEffect(() => () => release.current?.(), []);
  return <>
    <button className="btn small" onClick={() => {
      const stop = holdPresentation();
      const f = capturePhotoScene();
      if (!f) { stop(); toast('Open Camp or the observatory’s wide sky to take a photograph. Arrival has its own camera.'); return; }
      release.current = stop; setFrame(f);
    }}>Photo mode</button>
    {frame && <PhotoMode frame={frame} onClose={() => { setFrame(null); release.current?.(); release.current = null; }} />}
  </>;
}

export function PhotoMode({ frame, onClose }: { frame: PhotoFrame; onClose: () => void }) {
  const [zoom, setZoom] = useState(1), [x, setX] = useState(.5), [y, setY] = useState(.5);
  const [caption, setCaption] = useState(''), [stamp, setStamp] = useState(false);
  const [status, setStatus] = useState(''), [saving, setSaving] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; a: number; b: number } | null>(null);
  const title = `${frame.source} · day ${(frame.at / DAY + 1).toFixed(2)}`;
  function render(target: HTMLCanvasElement) {
    const w = frame.canvas.width, h = frame.canvas.height;
    target.width = w; target.height = h;
    const c = target.getContext('2d')!;
    c.drawImage(frame.canvas, (w - w / zoom) * x, (h - h / zoom) * y, w / zoom, h / zoom, 0, 0, w, h);
    if (stamp) {
      const font = Math.max(14, Math.round(w / 55)), pad = Math.round(w / 40);
      c.fillStyle = 'rgba(5,7,15,.85)'; c.fillRect(0, h - font * 5, w, font * 5);
      c.fillStyle = '#dce8f4'; c.font = `${font}px sans-serif`; c.textAlign = 'left';
      c.fillText(title, pad, h - font * 3.3, w - pad * 2);
      c.fillText(frame.location, pad, h - font * 2, w - pad * 2);
      c.fillText(caption || frame.conditions, pad, h - font * .7, w - pad * 2);
    }
  }
  useEffect(() => { if (preview.current) render(preview.current); }, [frame, zoom, x, y, caption, stamp]);
  async function save() {
    setSaving(true);
    const s = useGame.getState(), canvas = document.createElement('canvas'); render(canvas);
    try {
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Image could not be encoded.')), 'image/png'));
      const id = `${s.runId}:field:${Date.now()}`;
      downloadBlob(blob, `stranded-${s.seed}-day-${(frame.at / DAY + 1).toFixed(2)}.png`);
      sfx('shutter');
      try {
        await savePhotoAsset(id, blob);
        const g = useGame.getState();
        if (g.runId === s.runId) g.set({ memories: { ...g.memories, photos: [...g.memories.photos, { id, at: frame.at, title, location: frame.location, caption, source: frame.source, conditions: frame.conditions }] } });
        if (g.runId === s.runId) preserveExpedition(true);
        setStatus('Photograph downloaded and kept in your Navigator’s Journal.');
      } catch { setStatus('Photograph downloaded. Journal storage is unavailable; keep the downloaded file.'); }
    } catch { setStatus('The photograph could not be encoded. Try again at a smaller canvas detail setting.'); }
    finally { setSaving(false); }
  }
  return <Modal top onClose={onClose} className="photo-modal">
    <h2>A moment to keep</h2><p className="muted">{title} · {frame.location}. Scene and simulation are frozen. This is a crop of the visible scene; it adds no objects or exposure information.</p>
    <canvas className="photo-preview" ref={preview} role="img" aria-label={`Frozen photograph: ${frame.source}. ${frame.conditions}`} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, a: x, b: y }; }} onPointerMove={e => { if (!drag.current || zoom === 1) return; const r = e.currentTarget.getBoundingClientRect(); setX(Math.max(0, Math.min(1, drag.current.a - (e.clientX - drag.current.x) / r.width))); setY(Math.max(0, Math.min(1, drag.current.b - (e.clientY - drag.current.y) / r.height))); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
    <div className="photo-controls">
      <label>Crop zoom<input aria-label="Photo crop zoom" type="range" min={1} max={3} step={.05} value={zoom} onChange={e => setZoom(e.target.valueAsNumber)} /></label>
      <label>Horizontal framing<input aria-label="Photo horizontal framing" disabled={zoom === 1} type="range" min={0} max={1} step={.01} value={x} onChange={e => setX(e.target.valueAsNumber)} /></label>
      <label>Vertical framing<input aria-label="Photo vertical framing" disabled={zoom === 1} type="range" min={0} max={1} step={.01} value={y} onChange={e => setY(e.target.valueAsNumber)} /></label>
    </div>
    <label className="field">Journal caption<input maxLength={180} value={caption} onChange={e => setCaption(e.target.value)} placeholder="What made you stop and look?" /></label>
    <label className="row"><input type="checkbox" checked={stamp} onChange={e => setStamp(e.target.checked)} />Include caption and location in the image</label>
    <div className="row cruise-wrap"><button className="btn primary" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save photograph'}</button><button className="btn" onClick={onClose}>Return to the expedition</button></div>
    <p role="status">{status}</p>
    <JournalButton />
  </Modal>;
}
