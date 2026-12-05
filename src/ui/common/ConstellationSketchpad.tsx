import { useEffect, useMemo, useRef, useState } from 'react';
import { confirmAction } from './confirmAction';
import { DEG } from '../../engine/constants';
import { clock } from '../../game/clock';
import { connectStars, observedSketch, sketchTint, sketchStars, SKETCH_LIMIT, type ConstellationSketch, type SketchField, type SketchLink } from '../../game/constellationSketch';
import { opticalWeather } from '../../game/observing';
import { currentObservationSite, currentWorld } from '../../game/sim';
import { visibleSkyLights } from '../../game/skyObservation';
import { useGame } from '../../game/store';
import { dayNumber } from '../../game/time';
import { makeLandscape } from '../../render/terrain';
import { sfx } from '../../game/audio';

const WIDTH = 320, HEIGHT = 200;
const VIEWS = ['North', 'East', 'South', 'West'] as const;

function SketchChart({ field, links, picked, onPick }: {
  field: SketchField;
  links: SketchLink[];
  picked?: number | null;
  onPick?: (index: number) => void;
}) {
  const stars = field.stars;
  return <div className="sketch-chart" role={onPick ? 'group' : 'img'} aria-label={onPick ? 'Stars in your captured field' : `Saved pattern with ${links.length} lines`}>
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
      {links.map(([a, b]) => stars[a] && stars[b] && <line key={`${a}:${b}`}
        x1={stars[a].x * WIDTH} y1={stars[a].y * HEIGHT}
        x2={stars[b].x * WIDTH} y2={stars[b].y * HEIGHT} />)}
      {!onPick && stars.map((star, index) => <circle key={index} cx={star.x * WIDTH} cy={star.y * HEIGHT} r={2} fill={sketchTint(star.tint)} />)}
    </svg>
    {onPick && stars.map((star, index) => <button key={index} type="button" className="sketch-star"
      style={{ left: `${100 * star.x}%`, top: `${100 * star.y}%` }}
      aria-label={`Star ${index + 1}, ${star.tint}`} aria-pressed={picked === index} onClick={() => onPick(index)} />)}
  </div>;
}

export function ConstellationSketchpad() {
  const saved = useGame(s => s.constellationSketches);
  const removal = useRef<AbortController|null>(null);
  useEffect(()=>()=>removal.current?.abort(),[]);
  const [recognition,setRecognition]=useState<{name:string;field:SketchField;links:SketchLink[]}[]>([]);
  const { system, catalog } = currentWorld();
  const land = useMemo(() => makeLandscape(system.seed, system.hillHeight), [system.seed, system.hillHeight]);
  const [view, setView] = useState(2);
  const [field, setField] = useState<SketchField | null>(null);
  const [links, setLinks] = useState<SketchLink[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const [lastSaved, setLastSaved] = useState<{ field: SketchField; links: SketchLink[]; name: string } | null>(null);

  function capture() {
    const state = useGame.getState(), at = clock.t;
    const weather = opticalWeather(system, state, at);
    const sky = visibleSkyLights(system, catalog, at, { az: view * 90 * DEG, alt: 43 * DEG, fov: 95 * DEG, w: WIDTH, h: HEIGHT },
      land, weather.cloudy || weather.flare);
    const stars = sketchStars(sky, WIDTH, HEIGHT);
    if (stars.length < 2) {
      setNotice(weather.cloudy ? 'Clouds cover the field.' : weather.flare ? 'Flare glare covers the field.' : 'Too few bright stars here. Try another direction or a darker sky.');
      return;
    }
    setRecognition(saved.flatMap(sk=>{const current=observedSketch(sk,sky,system.seed,state.chapter,WIDTH,HEIGHT);return current?[{name:sk.name,field:current,links:sk.links}]:[];}));
    setField({ at, view: VIEWS[view], stars, seed:system.seed, chapter:state.chapter, observer:currentObservationSite() });
    setLinks([]);
    setPicked(null);
    setName('');
    setNotice('Field captured. Choose two stars to draw a line.');
    sfx('shutter');
  }

  function pick(index: number) {
    if (picked === null) { setPicked(index); setNotice(`Star ${index + 1} selected. Choose another star.`); return; }
    const next = connectStars(links, picked, index, field?.stars.length ?? 0);
    setLinks(next);
    setPicked(null);
    setNotice(next !== links ? 'Line added.' : picked === index ? 'Selection cleared.' : 'That line is already drawn.');
  }

  function keep() {
    if (!field || !links.length) return;
    if(useGame.getState().constellationSketches.length>=SKETCH_LIMIT){setNotice('This expedition has 32 sketches. Preserve them in Crew’s Journal, then remove an unwanted sketch before drawing another.');return;}
    const label = name.trim() || 'Untitled constellation';
    const state = useGame.getState();
    const record: ConstellationSketch = { ...field, links, name: label, id: `${state.runId}:${Date.now()}` };
    state.set({ constellationSketches: [record, ...state.constellationSketches].slice(0, SKETCH_LIMIT) });
    setLastSaved({ field, links, name });
    setNotice(`Saved “${label}”.`);
    sfx('log');
  }

  async function remove(sketch:ConstellationSketch) {
    if(removal.current)return;
    const runId=useGame.getState().runId;
    const controller=new AbortController();removal.current=controller;
    const unsubscribe=useGame.subscribe(current=>{
      if(current.runId!==runId||current.phase!=='play')controller.abort();
    });
    try {
      if(await confirmAction('Remove this sketch?',`Remove “${sketch.name}” from the active expedition? Existing Atlas snapshots remain.`, 'Remove sketch',{cancelLabel:'Keep sketch',destructive:true,signal:controller.signal})){
        const current=useGame.getState();
        if(controller.signal.aborted||current.runId!==runId)return;
        useGame.setState({constellationSketches:current.constellationSketches.filter(x=>x.id!==sketch.id)});
        setNotice(`Removed “${sketch.name}” from this expedition.`);
      }
    } finally {unsubscribe();removal.current=null;}
  }

  return <section className="stack" aria-label="Constellation sketchpad">
    <p className="muted timeline-intro">Capture bright stars from the sky, connect a few, and give your pattern a name. The captured field stays still while expedition time passes.</p>
    <div className="row sketch-capture">
      <label className="field">Look toward<select className="input" value={view} onChange={e => setView(Number(e.target.value))}>
        {VIEWS.map((label, index) => <option key={label} value={index}>{label}</option>)}
      </select></label>
      <button className="btn primary" onClick={capture}>{field ? 'Capture new field' : 'Capture star field'}</button>
    </div>
    {field && <>
      <span className="muted">Day {dayNumber(field.at)} · {field.view.toLowerCase()} field · {field.stars.length} bright stars</span>
      <SketchChart field={field} links={links} picked={picked} onPick={pick} />
      <div className="row between">
        <button className="btn small" disabled={!links.length} onClick={() => {
          setLinks(links.slice(0, -1)); setPicked(null); setNotice('Last line removed.');
        }}>Undo line</button>
        <span className="mono">{links.length} {links.length === 1 ? 'line' : 'lines'}</span>
      </div>
      <label className="field">Sketch name<input className="input" value={name} maxLength={48} onChange={e => setName(e.target.value)} /></label>
      <button className="btn small" disabled={!links.length || lastSaved?.field === field && lastSaved.links === links && lastSaved.name === name} onClick={keep}>Save sketch</button>
    </>}
    {recognition.length>0&&<div className="callout tip"><b>Recognized in this captured sky</b>{recognition.map(r=><div key={r.name}><p>ECHO · “{r.name}” is visible in this field at Day {dayNumber(field?.at??0)}.</p><SketchChart field={r.field} links={r.links}/></div>)}</div>}
    {notice && <span className="muted" role="status">{notice}</span>}
    {saved.length > 0 && <details className="measurement-help"><summary>Saved sketches ({saved.length})</summary>
      <p>Your sketches stay with this expedition and its Atlas record. A captured image is historical; recognition below checks the actual sky at each new capture.</p>
      <div className="stack">{saved.map(sketch => <details className="panel-inset" key={sketch.id}>
        <summary>{sketch.name} · Day {dayNumber(sketch.at)}</summary>
        <SketchChart field={sketch} links={sketch.links} />
        <div className="row"><button className="btn small" aria-pressed={!!sketch.favorite} onClick={()=>useGame.setState({constellationSketches:saved.map(x=>x.id===sketch.id?{...x,favorite:!x.favorite}:x)})}>{sketch.favorite?'★ Favourite':'☆ Keep as favourite'}</button><button className="btn small" onClick={()=>void remove(sketch)}>Remove</button></div>
      </details>)}</div>
    </details>}
  </section>;
}
