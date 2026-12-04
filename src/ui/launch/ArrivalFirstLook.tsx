import { useMemo, useRef, useState } from 'react';
import { useGame } from '../../game/store';
import { savePhotoAsset, downloadBlob } from '../../game/recordAssets';
import { DEG } from '../../engine/constants';
import { skyAtDestination, type ObservationSite } from '../../engine/flightSites';
import type { StarSystem } from '../../engine/types';
import type { CatalogStar } from '../../engine/sky';
import type { SystemNames } from '../../game/atlas';
import { fmt } from '../../game/format';
import { LOGS } from '../../game/story';
import { surfaceLighting } from '../../render/lighting';
import { drawSky } from '../../render/skyDraw';
import { buildScene } from '../../render/scene';
import { starRGB } from '../../render/paint';
import { makeLandscape } from '../../render/terrain';
import { CanvasView } from '../common/CanvasView';
import { Modal } from '../common/widgets';

export function ArrivalFirstLook({ sys, catalog, site, at, logs, names, onClose }: {
  sys: StarSystem; catalog: CatalogStar[]; site: ObservationSite; at: number; logs: string[];
  names: SystemNames; onClose: () => void;
}) {
  const sky = useMemo(() => skyAtDestination(sys, at, site), [sys, at, site]);
  const initialAz = (sky.home.alt > 0 ? sky.home.az : sky.sun.az) / DEG;
  const [az, setAz] = useState(initialAz);
  const [alt, setAlt] = useState(Math.max(12, Math.min(65, (sky.home.alt > 0 ? sky.home.alt : sky.sun.alt) / DEG)));
  const [status, setStatus] = useState('');
  const photo = useRef<HTMLDivElement>(null);
  const terrain = useMemo(() => makeLandscape(sys.seed + 101, sys.hillHeight * .7), [sys]);
  const journals = logs.filter(id => LOGS[id]?.kind === 'journal');
  const namesByBody = { home: names.home ?? 'The departure planet', target: names.target ?? 'the destination', star: names.star ?? 'The star' };
  function capture() {
    const canvas = photo.current?.querySelector('canvas');
    canvas?.toBlob(async blob => {
      if (!blob) { setStatus('The camera could not encode this frame. Please try again.'); return; }
      downloadBlob(blob, `stranded-arrival-${sys.seed}.png`);
      const g=useGame.getState(), id=`${g.runId}:arrival:${Date.now()}`;
      try {
        await savePhotoAsset(id,blob);
        const current=useGame.getState();
        const photoRecord={id,at,title:`First look from ${namesByBody.target}`,location};
        if(current.runId===g.runId)useGame.setState({memories:{...current.memories,photos:[...current.memories.photos,photoRecord]}});
        useGame.setState({atlas:useGame.getState().atlas.map(c=>c.id===g.runId&&c.record?{...c,record:{...c.record,photos:[...c.record.photos,photoRecord]}}:c)});
        setStatus('Photograph downloaded and kept in your Navigator’s Journal on this device.');
      } catch { setStatus('Photograph downloaded. Browser storage could not keep a journal copy; retain the downloaded image.'); }
    }, 'image/png');
  }
  const location = `${fmt(Math.abs(site.lat / DEG), 2)}° ${site.lat < 0 ? 'S' : 'N'} · ${fmt(Math.abs(site.lon / DEG), 2)}° ${site.lon < 0 ? 'W' : 'E'}`;
  return <Modal onClose={onClose} className="first-look-modal">
    <section className="arrival-first-look stack" aria-label="First look from the landing site">
      <div><h2>First look from {namesByBody.target}</h2><span className="mono muted">{location}</span></div>
      <div className="arrival-photo" ref={photo}>
        <CanvasView className="first-look-canvas" role="img" aria-label="The sky from the confirmed landing coordinates and touchdown time"
          draw={({ ctx, w, h, dpr }) => {
            const scene = buildScene(sky.view, catalog, at, site);
            drawSky(ctx, { az: az * DEG, alt: alt * DEG, fov: 86 * DEG, w, h },
              scene, catalog, terrain, { realTime: 0, lighting: surfaceLighting(sky.view, scene, az * DEG, site.height ?? 0, true), starColor: starRGB(sys), starAngularRadius: sky.starRadius, targetColor: sys.features.real ? [239, 177, 130] : [255, 204, 164], targetMagnitude: sky.homeMagnitude, dpr, reduceFlicker: true });
          }} />
      </div>
      <div className="row cruise-wrap">
        <button className="btn small" onClick={() => { setAz(sky.sun.az / DEG); setAlt(Math.max(12, sky.sun.alt / DEG)); }}>{sky.sun.alt > 0 ? 'Frame the star' : 'Frame the star’s horizon'}</button>
        {sky.home.alt > 0 && <button className="btn small" onClick={() => { setAz(sky.home.az / DEG); setAlt(Math.max(12, sky.home.alt / DEG)); }}>Frame the departure planet</button>}
      </div>
      <div className="row cruise-wrap first-look-inputs">
        <label className="field">Bearing<input aria-label="Camera bearing" type="range" min="-180" max="180" value={az} onChange={e => setAz(e.target.valueAsNumber)} /></label>
        <label className="field">Elevation<input aria-label="Camera elevation" type="range" min="0" max="90" value={alt} onChange={e => setAlt(e.target.valueAsNumber)} /></label>
      </div>
      <div className="row cruise-wrap between"><p className="muted">{namesByBody.home} {sky.home.alt < 0 ? 'is below the local horizon' : `is ${fmt(sky.home.alt / DEG, 1)}° above the local horizon`}. {namesByBody.star} is {fmt(Math.abs(sky.sun.alt / DEG), 1)}° {sky.sun.alt >= 0 ? 'above' : 'below'} the horizon.</p>
        <button className="btn primary" onClick={capture}>Save arrival photo</button></div>
      {status && <span className="muted" role="status">{status}</span>}
      <div className="callout tip"><strong>ECHO</strong><p>{sky.home.alt > 0 ? 'The departure planet is above this horizon. I’ve marked its direction in our landing log.' : 'Our departure planet is below the horizon now. I’ve saved the landing coordinates in our log.'}</p></div>
      {journals.length > 0 && <details><summary>Read the collected journal</summary>
        {journals.map(id => <details key={id}><summary>{LOGS[id].title}</summary>{LOGS[id].lines.map((line, i) => <p key={i}>{line.text}</p>)}</details>)}
      </details>}
    </section>
  </Modal>;
}
