import { useMemo, useState, type PointerEvent } from 'react';
import { angleDifference } from '../../engine/attitude';
import { ARCSEC, DEG } from '../../engine/constants';
import { fitNavigation, fixEllipse, type CruiseBody, type NavigationFix, type NavigationModel, type OpticalSighting } from '../../engine/cruiseNavigation';
import { propagate } from '../../engine/orbits';
import type { Vec3 } from '../../engine/vec';
import { fmt } from '../../game/format';
import { bodyName, type OpticalPlate } from '../../game/cruiseNavigation';
import { wireDiameter } from '../../game/micrometer';
import { CanvasView } from '../common/CanvasView';
import { drawOpticalPlanet } from '../../render/telescope';
import './flightVisual.css';

const km = (m: number) => `${fmt(m / 1000, 0)} km`;

export function CruiseScope({ at, body, plate, saved, radius, onSave, allowDisk = true }: {
  at: number;
  body: CruiseBody;
  plate: OpticalPlate;
  saved?: OpticalSighting;
  radius: NavigationModel['radius'][CruiseBody];
  allowDisk?: boolean;
  onSave: (sighting: OpticalSighting) => void;
}) {
  const [reticle, setReticle] = useState(() => saved ? angleDifference(saved.bearing, plate.center) : 0);
  const [marked, setMarked] = useState(!!saved);
  const [disk, setDisk] = useState(!!saved?.disk);
  const [tool, setTool] = useState<'bearing' | 'left' | 'right'>('bearing');
  const [left, setLeft] = useState(saved?.disk?.wires?.[0] ?? reticle - (saved?.disk?.angle ?? plate.field / 2) / 2);
  const [right, setRight] = useState(saved?.disk?.wires?.[1] ?? reticle + (saved?.disk?.angle ?? plate.field / 2) / 2);
  const [leftMarked, setLeftMarked] = useState(!!saved?.disk);
  const [rightMarked, setRightMarked] = useState(!!saved?.disk);
  const half = plate.field / 2;
  const percent = (a: number) => 50 + (100 * Math.tan(a)) / (2 * Math.tan(half));
  const arc = (a: number) => fmt(a / ARCSEC, 1);
  const diameter = disk && leftMarked && rightMarked && left < right ? wireDiameter(Math.tan(left), Math.tan(right)) : null;
  const canSave = marked && (!disk || (diameter !== null && diameter > plate.diskSigma));
  function aimLeft(angle: number) { setLeft(angle); setLeftMarked(true); }
  function aimRight(angle: number) { setRight(angle); setRightMarked(true); }
  function aim(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    const angle = Math.atan(x * Math.tan(half));
    if (disk && tool === 'left') aimLeft(angle);
    else if (disk && tool === 'right') aimRight(angle);
    else { setReticle(angle); setMarked(true); }
  }
  function slider(label: string, value: number, setValue: (n: number) => void) {
    return <label className="field cruise-slider">{label}<input type="range" aria-label={label} aria-valuetext={`${arc(value)} arcseconds from plate centre`}
      min={-half} max={half} step={plate.field / 2000} value={value} onChange={(e) => setValue(e.currentTarget.valueAsNumber)} /></label>;
  }
  function save() {
    if (!canSave) return;
    onSave({
      at, body, bearing: angleDifference(plate.center + reticle, 0), bearingSigma: plate.bearingSigma,
      ...(diameter !== null && diameter > plate.diskSigma && { disk: { angle: diameter, sigma: plate.diskSigma, wires: [left, right] } }),
    });
  }
  return <section className="panel panel-pad stack cruise-scope" aria-label="Optical scope">
    <div className="row between"><strong>{bodyName(body)}</strong><span className="muted">Recorded optical plate · {arc(plate.field)}″ field</span></div>
    <div className="cruise-plate" onPointerDown={aim} aria-hidden="true">
      <span className="cruise-axis" />
      {[10, 30, 50, 70, 90].map((x) => <i className="cruise-tick" key={x} style={{ left: `${x}%` }} />)}
      <CanvasView className="cruise-optical-field" role="img" aria-label="Recorded spacecraft optical field with phase and instrumental blur" maxFps={12}
        draw={({ctx,w,h,dpr,now})=>{
          ctx.fillStyle='#050b16';ctx.fillRect(0,0,w,h);
          const project=(angle:number)=>w*percent(angle)/100;
          const leftEdge=project(plate.bodyOffset-plate.diameter/2),rightEdge=project(plate.bodyOffset+plate.diameter/2);
          const pixelScale=w/(2*Math.tan(half));
          drawOpticalPlanet(ctx,{phase:{...plate.phase,limbX:-plate.phase.limbX},x:(leftEdge+rightEdge)/2,y:h/2,
            radius:Math.max(.1,(rightEdge-leftEdge)/2),seeingPx:Math.tan(plate.resolutionFwhm)*pixelScale,
            now,paused:true,style:'blue',dpr,background:'#050b16'});
        }}/>
      <i className="cruise-wire bearing" style={{ left: `${percent(reticle)}%` }} />
      {disk && <><i className="cruise-wire" style={{ left: `${percent(left)}%` }} /><i className="cruise-wire" style={{ left: `${percent(right)}%` }} /></>}
    </div>
    <p className="muted">Mark the disk’s geometric centre with the blue line, or use the Bearing reticle slider. This frozen plate measures bearing in a fixed star frame; increasing bearing is to the right, north is up.</p>
    <p className="faint">Instrument blur {arc(plate.resolutionFwhm)}″ FWHM. Illumination follows the star and observer; the unlit limb may be difficult to judge. Surface texture is illustrative.</p>
    {slider('Bearing reticle', reticle, (angle) => { setReticle(angle); setMarked(true); })}
    {allowDisk && (plate.resolved ? <label className="row"><input type="checkbox" checked={disk} onChange={(e) => { setDisk(e.currentTarget.checked); setTool('bearing'); }} /> Measure the disk too</label>
      : <p className="muted">Disk unresolved at this distance. You can still log its bearing.</p>)}
    {disk && <div className="stack">
      <p className="muted">Place the amber wires on opposite edges. Their spacing gives the apparent diameter. The fit uses a worksheet radius of {km(radius.value)} ± {km(radius.sigma)}.</p>
      <div className="row cruise-wrap" aria-label="Scope pointer tool">
        {(['bearing', 'left', 'right'] as const).map((item) => <button className={`btn small ${tool === item ? 'primary' : ''}`} aria-pressed={tool === item} key={item} onClick={() => setTool(item)}>
          {item === 'bearing' ? 'Centre' : item === 'left' ? 'Left edge' : 'Right edge'}
        </button>)}
      </div>
      {slider('Left wire', left, aimLeft)}
      {slider('Right wire', right, aimRight)}
    </div>}
    <div className="row cruise-wrap between">
      <span className="muted">{marked ? `Bearing ${fmt(angleDifference(plate.center + reticle, 0) / DEG, 4)}°` : 'Aim to mark a bearing'}{diameter !== null && ` · disk ${arc(diameter)}″`}</span>
      <button className="btn primary" onClick={save} disabled={!canSave}>{saved ? 'Revise sighting' : 'Log sighting'}</button>
    </div>
  </section>;
}

export function CruiseFixView({ model, at, log, comparison }: {
  model: NavigationModel; at: number; log: OpticalSighting[]; comparison?: { fix: NavigationFix; label: string };
}) {
  const [zoom, setZoom] = useState(false);
  const prior = useMemo(() => fitNavigation(model, [], at), [model, at]);
  const posterior = useMemo(() => fitNavigation(model, log, at), [model, log, at]);
  const fit = fixEllipse(posterior);
  const original = fixEllipse(prior);
  const comparisonEllipse = comparison && fixEllipse(comparison.fix);
  const available = log.filter((sighting) => sighting.at <= at);
  const map = useMemo(() => {
    const times = Array.from({ length: 49 }, (_, i) => model.departure.at + (model.arrivalAt - model.departure.at) * i / 48);
    const course = (fix: NavigationFix) => times.map((t) => propagate(fix.position, fix.velocity, t - fix.at, model.mu)[0]);
    const sightLines = log.filter((sighting) => sighting.at <= at).map((s) => {
      const body = model.positionAt(s.body, s.at);
      const estimate = propagate(posterior.position, posterior.velocity, s.at - at, model.mu)[0];
      const distance = Math.hypot(body[0] - estimate[0], body[1] - estimate[1]);
      const far: Vec3 = [body[0] - distance * 1.15 * Math.cos(s.bearing), body[1] - distance * 1.15 * Math.sin(s.bearing), 0];
      return [body, far];
    });
    return { before: course(prior), after: course(posterior), destination: times.map((t) => model.positionAt('target', t)), ship: posterior.position, sightLines };
  }, [model, at, log, prior, posterior]);
  return <section className="panel panel-pad stack cruise-fix" aria-label="Navigation estimate">
    <strong>Navigation estimate</strong>
    <CanvasView className="cruise-map" role="img" aria-label="Transfer map with the departure prediction, updated ship course, and destination track" draw={({ ctx, w, h, dpr }) => {
      ctx.fillStyle = '#080e19';
      ctx.fillRect(0, 0, w, h);
      const values = [...map.before, ...map.after, ...map.destination, [0, 0, 0] as Vec3];
      const xs = values.map((p) => p[0]), ys = values.map((p) => p[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const s = Math.min((w - 30 * dpr) / (maxX - minX || 1), (h - 30 * dpr) / (maxY - minY || 1));
      const x = (p: Vec3) => w / 2 + (p[0] - (maxX + minX) / 2) * s;
      const y = (p: Vec3) => h / 2 - (p[1] - (maxY + minY) / 2) * s;
      function path(points: Vec3[], color: string, dashed = false) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6 * dpr;
        ctx.setLineDash(dashed ? [5 * dpr, 4 * dpr] : []);
        ctx.beginPath();
        points.forEach((p, i) => i === 0 ? ctx.moveTo(x(p), y(p)) : ctx.lineTo(x(p), y(p)));
        ctx.stroke();
      }
      path(map.destination, '#5295cc');
      map.sightLines.forEach((line) => path(line, '#79c4ff90', true));
      path(map.before, '#bc9ef2', true);
      if (available.length) path(map.after, '#ffc46b');
      for (const [p, color] of [[map.ship, '#ffc46b'], [model.positionAt('target', at), '#79c4ff'], [[0, 0, 0], '#fff3bc']] as [Vec3, string][]) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(x(p), y(p), 3 * dpr, 0, 2 * Math.PI); ctx.fill();
      }
    }} />
    <div className="cruise-key"><span className="cruise-prior">Dashed · departure course</span><span className="cruise-fit-key">Gold · updated estimate</span><span className="cruise-target">Blue · destination{available.length > 0 && ' and sight lines'}</span></div>
    {available.length > 0 && <div className="row">
      <button className="btn small" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>Zoom to updated ellipse</button>
    </div>}
    <CanvasView className="cruise-ellipse" role="img" aria-label="One-sigma position uncertainty ellipses, centered together for comparison" draw={({ ctx, w, h, dpr }) => {
      ctx.fillStyle = '#080e19';
      ctx.fillRect(0, 0, w, h);
      const major = zoom && available.length ? fit.major : Math.max(original.major, fit.major, comparisonEllipse?.major ?? 0);
      const s = Math.min(w, h) * 0.43 / (major || 1);
      for (const [ellipse, color] of [[original, '#bc9ef2'], ...(comparisonEllipse ? [[comparisonEllipse, '#79c4ff']] : []), [fit, '#ffc46b']] as [typeof fit, string][]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, Math.max(.65, ellipse.major * s), Math.max(.65, ellipse.minor * s), -ellipse.heading, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }} />
    <p className="muted">{zoom && available.length ? 'Zoomed to the updated ellipse. Larger ellipses may extend outside the view.' : 'Position uncertainty at this watch, compared at the same scale and centre.'} The long axis shows where the ship’s position is least certain.{comparison && ` Blue · ${comparison.label}.`}</p>
    <dl className="kv">
      <dt className="cruise-prior">Departure only · 1σ axes</dt><dd>{km(original.major)} × {km(original.minor)}</dd>
      <dt className="cruise-fit-key">Updated · 1σ axes</dt><dd data-testid="cruise-fix-axes">{km(fit.major)} × {km(fit.minor)}</dd>
      {comparisonEllipse && <><dt className="cruise-target">{comparison?.label} · 1σ axes</dt><dd>{km(comparisonEllipse.major)} × {km(comparisonEllipse.minor)}</dd></>}
      <dt>Uncorrected separation at planned arrival</dt><dd data-testid="cruise-arrival">{km(prior.arrivalSeparation)} → {km(posterior.arrivalSeparation)}</dd>
      <dt>Ship position spread at arrival (RMS)</dt><dd>{km(prior.arrivalPositionSigma)} → {km(posterior.arrivalPositionSigma)}</dd>
    </dl>
    <p className="muted">These uncertainties assume the worksheet’s orbital paths and stellar gravity. The disk fit includes the stated radius uncertainty.</p>
  </section>;
}
