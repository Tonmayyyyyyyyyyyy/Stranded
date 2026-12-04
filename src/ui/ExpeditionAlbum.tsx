import './storyVisual.css';
import { measurementMethodLabel } from '../game/accessibility';
import { sketchTint } from '../game/constellationSketch';
import { useEffect, useState } from 'react';
import type { AtlasCard } from '../game/atlas';
import { calibration, type Coverage } from '../game/atlas';
import { useGame } from '../game/store';
import { journalDay, personalBests, preserveExpedition, scoreBests, updateRecord } from '../game/expeditionRecords';
import { holdPresentation } from '../game/presentationPause';
import { ACCENTS } from '../game/expeditionRecord';
import { downloadBlob, escaped, readPhotoAsset } from '../game/recordAssets';
import { expeditionLink } from '../game/shareExpedition';
import { Modal } from './common/widgets';
import { QUANTITY_INFO } from '../engine/chain';
import { sig, toDisplay } from '../game/format';

export function ExpeditionMark({seed=1,color='#8fc8ec',patch='orbit'}:{seed?:number;color?:string;patch?:string}) {
  return <svg viewBox="0 0 160 160" className="expedition-mark" role="img" aria-label={`${patch} expedition insignia`}>
    <path d="M80 5L141 39V113L80 151L19 113V39Z" fill="#102630" stroke={color}/><path d="M80 15L132 45V108L80 139L28 108V45Z" fill="none" stroke={color} opacity=".3"/>
    {[0,1,2,3,4,5].map(i=><circle key={i} cx={35+(seed*(i+3)*17%90)} cy={29+(seed*(i+5)*11%70)} r={i%2?1:2} fill="#e9e9da"/>)}
    {patch==='horizon'?<><path d="M30 100Q80 64 130 100" fill="none" stroke={color}/><path d="M46 105H114" stroke={color}/><circle cx="80" cy="68" r="14" fill="#e9b989"/></>:patch==='field'?<><path d="M30 108L62 65L78 85L96 54L131 108Z" fill="#4a6b67"/><path d="M62 65L78 85L96 54" fill="none" stroke={color}/></>:patch==='home'?<><circle cx="80" cy="80" r="32" fill="#456d79"/><path d="M52 71Q80 43 95 69T105 99L80 110L69 83Z" fill="#a4bfa9"/></>:<><ellipse cx="80" cy="78" rx="51" ry="24" transform="rotate(-28 80 78)" fill="none" stroke={color}/><circle cx="80" cy="78" r="18" fill="#e9b989"/><circle cx="123" cy="55" r="6" fill={color}/></>}
    <path d="M47 120H113" stroke={color}/><text x="80" y="133" textAnchor="middle" fill={color} fontSize="8" letterSpacing="3">KESTREL</text>
  </svg>;
}
export function Photograph({id,title,featured=false}:{id:string;title:string;featured?:boolean}) {
  const [photo,setPhoto]=useState<{id:string;url:string|null}|null>(null);
  useEffect(()=>{let active=true,local:string|undefined;readPhotoAsset(id).then(b=>{if(!active)return;if(b)local=URL.createObjectURL(b);setPhoto({id,url:local??null});}).catch(()=>{if(active)setPhoto({id,url:null});});return()=>{active=false;if(local)URL.revokeObjectURL(local);};},[id]);
  // Never display another record's pixels while this ID is loading.
  const loaded=photo?.id===id;
  return loaded&&photo.url?<img className={`memory-photo ${featured?'featured':''}`} src={photo.url} alt={title}/>:<div className="memory-missing" role="status">{title} · {loaded?'photo file unavailable on this device':'loading recorded photograph…'}</div>;
}
function CoverageBar({c}:{c:Coverage}) {
  return <div className="coverage-track" aria-label={`Coverage ${(c.frac*100).toFixed(1)} percent; interval ${(c.low*100).toFixed(1)} to ${(c.high*100).toFixed(1)} percent`}>
    <i className="coverage-interval" style={{left:`${c.low*100}%`,width:`${(c.high-c.low)*100}%`}}/><b className="coverage-target" style={{left:'68.268949%'}}/><em className="coverage-point" style={{left:`${c.frac*100}%`}}/>
  </div>;
}
const feedback=(c:Coverage)=>c.verdict==='too few'?'Keep exploring: this is a small sample.':c.verdict==='overconfident'?'Your ranges have missed more often than the one-sigma reference. Look for shared errors or underestimated uncertainty.':c.verdict==='underconfident'?'Your ranges contain the comparisons more often than the reference. Check whether your uncertainty estimates can be better justified.':'This sample does not establish a departure from the one-sigma reference.';
export function CalibrationProfile() {
  const atlas=useGame(s=>s.atlas),c=calibration(atlas);
  return <section className="panel panel-pad stack calibration-profile"><div className="meter-label">Your observing record</div><h2>Ranges that tell a story</h2>
    <div className="coverage-number">{c.runs?`${(c.frac*100).toFixed(1)}%`:'—'}<small>mean coverage across {c.runs} distinct systems</small></div><CoverageBar c={c}/><p>{feedback(c)}</p>
    <p className="faint">{c.n} primary estimates · shaded interval {Math.round(c.low*100)}–{Math.round(c.high*100)}%. The reference is approximately 68% for a suitable normal, one-standard-deviation model.</p>
    <details><summary>Methods, sample size and assumptions</summary><p>Each system has equal weight; related estimates within it may share errors. The conservative 95% interval uses Hoeffding’s bound, assuming independent systems. At least twelve distinct systems are needed before directional feedback. Repeated attempts at the same seed/chapter contribute only their first finished record; all Solar System replays form one system.</p><p>Derived values, unfinished journeys, practice, assisted runs and older records without the necessary provenance are excluded ({c.excluded} records). Their original Atlas cards remain available. This describes the evidence, not your personality.</p>
      {c.perTool.map(t=><div className="coverage-tool" key={t.tool}><strong>{t.tool}</strong><span>{t.n} values · {t.runs} systems</span><CoverageBar c={t}/><p>{feedback(t)}</p></div>)}
    </details></section>;
}
async function imageCard(card:AtlasCard) {
  const r=card.record;if(!r)return;
  const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=720;const c=canvas.getContext('2d')!;
  const bg=c.createLinearGradient(0,0,1200,720);bg.addColorStop(0,'#091820');bg.addColorStop(1,'#203e48');c.fillStyle=bg;c.fillRect(0,0,1200,720);
  c.strokeStyle=r.accent;c.lineWidth=2;c.strokeRect(28,28,1144,664);
  for(let i=0;i<60;i++){c.fillStyle=`rgba(240,235,218,${.15+(i%4)*.12})`;c.beginPath();c.arc(40+(i*97+r.identity.seed)%1120,40+(i*53)%520,i%3===0?2:1,0,Math.PI*2);c.fill();}
  c.fillStyle=r.accent;c.font='18px sans-serif';c.fillText('STRANDED  /  EXPEDITION RECORD',65,85);
  c.fillStyle='#f0ead9';c.font='bold 49px sans-serif';c.fillText(r.title,65,160,1060);
  c.font='24px sans-serif';c.fillText(`${r.navigator} aboard ${r.ship}`,65,208,1060);
  c.font='20px sans-serif';c.fillStyle='#bbced0';c.fillText(`System ${r.identity.seed} · ${r.identity.mode} · ${card.status==='unfinished'?'Field record':card.assisted?'Assisted journey':card.outcome}`,65,258,1060);
  // Decorative mission emblem, not a plotted scientific orbit.
  c.save();c.translate(940,410);c.strokeStyle=r.accent;c.lineWidth=3;c.beginPath();c.ellipse(0,0,145,68,-.4,0,Math.PI*2);c.stroke();c.fillStyle='#e4b48b';c.beginPath();c.arc(0,0,43,0,Math.PI*2);c.fill();c.restore();
  const facts=[`${r.inputCount} worksheet inputs recorded`,`${r.medals.length} handling records`,`${r.sketches.length} personal star patterns`,`${r.photos.length} photographs kept`];
  c.font='26px sans-serif';c.fillStyle='#eee8d7';facts.forEach((f,i)=>c.fillText(f,65,350+i*53,680));
  c.fillStyle=r.accent;c.font='18px sans-serif';c.fillText(`Rules ${r.identity.rules} · scoring ${r.identity.scoring} · ${r.identity.challenges.join(', ')||'standard conditions'}`,65,637,1070);
  c.font='15px sans-serif';c.fillStyle='#a9bfc0';c.fillText('A personal journey. Numerical answers and story discoveries are omitted.',65,669);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));if(blob)downloadBlob(blob,`stranded-${r.identity.seed}-expedition.png`);
}
async function printJournal(card:AtlasCard) {
  const r=card.record;if(!r)return;
  const page=window.open('','_blank');if(!page)throw new Error('Allow the print window, then try again.');
  const photos=await Promise.all(r.photos.map(async p=>{try{const b=await readPhotoAsset(p.id);if(!b)return '';const data=await new Promise<string>(resolve=>{const f=new FileReader();f.onload=()=>resolve(String(f.result));f.readAsDataURL(b);});return `<figure><img src="${data}"/><figcaption>${escaped(p.title+' · '+p.location+(p.caption?' · '+p.caption:''))}</figcaption></figure>`;}catch{return '';}}));
  const entries=r.entries.filter(e=>!r.edits.hidden.includes(e.id));
  const skies=r.sketches.map(sk=>`<figure><svg viewBox="0 0 400 220" style="width:100%;background:#10232d">${sk.links.filter(([a,b])=>sk.stars[a]&&sk.stars[b]).map(([a,b])=>`<line x1="${sk.stars[a].x*400}" y1="${sk.stars[a].y*220}" x2="${sk.stars[b].x*400}" y2="${sk.stars[b].y*220}" stroke="#adc9c8"/>`).join('')}${sk.stars.map(star=>`<circle cx="${star.x*400}" cy="${star.y*220}" r="2" fill="${sketchTint(star.tint)}"/>`).join('')}</svg><figcaption>${escaped(sk.name)} · ${escaped(journalDay(sk.at))}</figcaption></figure>`).join('');
  page.document.write(`<!doctype html><html><head><title>Navigator’s Journal</title><style>body{font:16px Georgia,serif;line-height:1.55;color:#253d44;background:#f5f1e6;max-width:800px;margin:40px auto;padding:24px}h1{font-size:48px;line-height:1.1}header{border-bottom:3px solid #8da9ad;padding-bottom:30px}small{font:12px sans-serif;text-transform:uppercase;letter-spacing:2px}article,figure{break-inside:avoid;margin:28px 0}h2{font-size:24px}img{max-width:100%;border-radius:8px}.caption{border-left:3px solid #a68561;padding-left:16px}footer{border-top:1px solid #8da9ad;padding-top:18px;font-size:13px}button{padding:12px 18px}@media print{body{background:white;margin:0;max-width:none}button{display:none}header{break-after:page}@page{margin:18mm}}</style></head><body><button id="print">Print / Save as PDF</button><header><small>Stranded · a personal expedition</small><h1>Navigator’s<br>Journal</h1><h2>${escaped(r.title)}</h2><p>${escaped(r.navigator)} aboard ${escaped(r.ship)}</p><p>${escaped(r.chapterName)} · ${escaped(journalDay(r.elapsed))}</p><p>${r.identity.practice?'Unscored field notes, preserved.':card.status==='unfinished'?'An unfinished journey, preserved.':escaped(card.outcome)}</p></header>${photos.join('')}${skies}${entries.map(e=>`<article><small>${escaped(journalDay(e.at))}${e.author?' · '+escaped(e.author):''}</small><h2>${escaped(e.title)}</h2><p>${escaped(e.text).replaceAll('\n','<br>')}</p>${r.edits.captions[e.id]?`<p class="caption">Your note: ${escaped(r.edits.captions[e.id])}</p>`:''}</article>`).join('')}<footer>Original expedition records and player annotations. Mira’s authored writings remain in the Halcyon archive. Rules ${r.identity.rules}; scoring ${r.identity.scoring}. This is a personal record, not a scientific qualification.</footer></body></html>`);
  page.document.close();page.document.getElementById('print')!.onclick=()=>page.print();
}
export function JournalButton() {
  const [open,setOpen]=useState<number|null>(null), [notice,setNotice]=useState('');
  const card=useGame(s=>s.atlas.find(c=>c.id===open));
  return <><button className="btn" onClick={()=>{const c=preserveExpedition(true);if(c)setOpen(c.id);else setNotice('The Journal becomes available in your expedition. Finish or leave the active Flight School exercise first.');}}>Open Navigator’s Journal</button>
    {notice&&<p role="status">{notice}</p>}{card&&<ExpeditionNotebook card={card} onClose={()=>setOpen(null)}/>}</>;
}
export function ExpeditionNotebook({card,onClose}:{card:AtlasCard;onClose:()=>void}) {
  useEffect(()=>holdPresentation(),[]);
  const live=useGame(s=>s.atlas.find(c=>c.id===card.id))??card,r=live.record;
  const [message,setMessage]=useState(''),[section,setSection]=useState<'journal'|'edit'|'export'|'data'>('journal');
  if(!r)return <Modal onClose={onClose}><h2>Historical expedition</h2><p>This card predates the illustrated archive. Its recorded grade and measurements are preserved; no photographs, route or crew memories have been invented.</p><p>{live.grade} · {live.score} points</p><Measurements card={live}/></Modal>;
  const run=async(action:()=>Promise<void>|void)=>{try{await action();}catch(e){setMessage(e instanceof Error?e.message:'Export could not be completed.');}};
  return <Modal onClose={onClose} className="notebook-modal"><article className="expedition-notebook" style={{'--memory-accent':r.accent} as React.CSSProperties}>
    <header className="notebook-cover"><div><div className="meter-label">Navigator’s Journal · {r.identity.practice?'unscored field notes':live.status==='unfinished'?'in progress':'preserved'}</div><h1>{r.title}</h1><p>{r.navigator} aboard {r.ship}</p><span>{r.chapterName} · {journalDay(r.elapsed)}</span></div><ExpeditionMark seed={r.identity.seed} color={r.accent}/></header>
    <nav className="journal-workspaces" aria-label="Journal workspace"><button className="btn" aria-pressed={section==='journal'} onClick={()=>setSection('journal')}>Memories</button><button className="btn" aria-pressed={section==='edit'} onClick={()=>setSection('edit')}>Edit selected notes</button><button className="btn" aria-pressed={section==='data'} onClick={()=>setSection('data')}>Measurements and flight records</button><button className="btn" aria-pressed={section==='export'} onClick={()=>setSection('export')}>Share and export</button></nav>
    {r.route&&<p className="journal-route">Committed flight plan · {r.route.family} route · planned departure {journalDay(r.route.depart)} · planned coast {(r.route.duration/86400).toFixed(1)} Earth days. The arrival entry retains the actual landing record.</p>}
    {message&&<p role="status" className="callout tip memory-export-message">{message}</p>}
    {section==='export'&&<section aria-label="Journal export options"><h2>Keep or share this journey</h2>
    <div className="row surface-wrap notebook-actions"><button className="btn" onClick={()=>run(()=>imageCard(live))}>Save share image</button><button className="btn" onClick={()=>run(()=>printJournal(live))}>Print / PDF journal</button><button className="btn" onClick={()=>{const data=JSON.stringify(live,null,2);downloadBlob(new Blob([data],{type:'application/json'}),`stranded-${live.seed}-record.json`);setMessage('Field record exported. Photographs are separate local assets; the PDF includes those available on this device.');}}>Export record JSON</button><button className="btn" onClick={()=>run(async()=>{const url=expeditionLink(r.identity,location.href);try{await navigator.clipboard.writeText(url);setMessage('Expedition setup link copied. It contains no answers or discoveries.');}catch{setMessage(url);}})}>Copy expedition link</button></div>
    <p className="faint">Share image and setup link omit numerical answers and story discoveries. Journal/PDF contain selected notes; JSON contains the full field record; review them before sharing.</p>
    </section>}
    {(section==='journal'||section==='edit')&&<><div className="memory-gallery">{r.photos.map(p=><figure key={p.id}><Photograph id={p.id} title={p.title}/><figcaption>{p.title} · {p.location}{p.caption && <p>{p.caption}</p>}</figcaption></figure>)}</div>
      {r.sketches.length>0&&<section className="memory-sketches"><h2>Your named skies</h2>{r.sketches.map(sk=><figure key={sk.id}><svg viewBox="0 0 400 220" role="img" aria-label={sk.name}><rect width="400" height="220" fill="#0a1b29"/>{sk.links.map(([a,b],i)=><line key={i} x1={sk.stars[a].x*400} y1={sk.stars[a].y*220} x2={sk.stars[b].x*400} y2={sk.stars[b].y*220} stroke={r.accent}/>) }{sk.stars.map((p,i)=><circle key={i} cx={p.x*400} cy={p.y*220} r="2" fill={sketchTint(p.tint)}/>)}</svg><figcaption>{sk.favorite?'★ ':''}{sk.name} · {journalDay(sk.at)}</figcaption></figure>)}</section>}
      <h2>Selected field notes</h2><p className="faint">{section==='edit'?'Choose what goes into your printed journal. Originals stay in the expedition record.':'Your observations and selected memories. Edit selected notes to add an annotation or choose what appears in print.'}</p>
      {r.entries.length===0&&<p>Your first observation or discovery will begin this journal.</p>}
      {r.entries.filter(e=>section==='edit'||!r.edits.hidden.includes(e.id)).map(e=><section key={e.id} className={`journal-leaf ${r.edits.hidden.includes(e.id)?'leaf-muted':''}`}><div className="meter-label">{journalDay(e.at)}{e.author&&` · ${e.author}`}</div><h3>{e.title}</h3><p>{e.text}</p>{section==='edit'?<><label className="journal-include"><input type="checkbox" checked={!r.edits.hidden.includes(e.id)} onChange={v=>updateRecord(live.id,x=>({...x,edits:{...x.edits,hidden:v.target.checked?x.edits.hidden.filter(id=>id!==e.id):[...x.edits.hidden,e.id]}}))}/>Include in printed journal</label><label className="field">Your annotation<textarea className="input" maxLength={280} value={r.edits.captions[e.id]??''} onChange={v=>updateRecord(live.id,x=>({...x,edits:{...x.edits,captions:{...x.edits.captions,[e.id]:v.target.value}}}))}/></label></>:r.edits.captions[e.id]?<blockquote>Your note: {r.edits.captions[e.id]}</blockquote>:null}</section>)}
    </>}{section==='data'&&<><p>Rules {r.identity.rules} · scoring {r.identity.scoring} · {r.identity.mode} · {r.identity.challenges.join(', ')||'standard modifiers'} · {r.identity.assisted?'assisted':'standard assistance policy'}</p><p>Recorded measurement methods: {r.identity.methods?.map(measurementMethodLabel).join(', ') || 'manual counting / standard timing'}.</p><Measurements card={live}/><h2>Handling records</h2>{r.medals.map(m=><div className="activity-record" key={m.id}><b>{m.tier} · {m.kind} · {m.assisted?'assisted':'manual'}</b><p>{m.detail}</p><p className="faint">Next attempt: {m.next}</p></div>)}{!r.medals.length&&<p>No handling record was captured for this journey.</p>}</>}
  </article></Modal>;
}
function Measurements({card}:{card:AtlasCard}) {
  if(card.status==='unfinished'||card.record&&!card.record.revealed)return <p>Numerical truth remains sealed until the final debrief. Your entered estimates are retained in the journal.</p>;
  return <div className="record-table"><table className="log"><thead><tr><th>Quantity</th><th>Your estimate</th><th>Comparison</th></tr></thead><tbody>{card.rows.map(r=><tr key={r.k}><td>{QUANTITY_INFO[r.k].symbol}</td><td>{sig(toDisplay(r.k,r.value),4)} ± {sig(toDisplay(r.k,r.sigma),2)}</td><td>{sig(toDisplay(r.k,r.truth),4)} · {r.z.toFixed(1)}σ</td></tr>)}</tbody></table></div>;
}
export function ExpeditionCollection({query=''}:{query?:string}) {
  const atlas=useGame(s=>s.atlas),[open,setOpen]=useState<number|null>(null),[filter,setFilter]=useState('all');
  const best=personalBests(atlas);
  const counts={observer:atlas.filter(c=>c.record?.inputCount).length,explorer:atlas.filter(c=>c.record?.entries.some(e=>e.id.startsWith('field-'))).length,story:atlas.filter(c=>c.record?.crew.length).length};
  return <section className="stack"><div className="expedition-identity"><span>{counts.observer} observing journeys</span><span>{counts.explorer} field expeditions</span><span>{counts.story} shared crew records</span></div>
    <label className="field">Your collection<select className="input" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Every expedition</option><option value="unfinished">Unfinished journeys</option><option value="success">Successful arrivals</option><option value="other">Other outcomes</option></select></label>
    <div className="memory-grid">{[...atlas].reverse().filter(c=>`${c.record?.title??''} ${c.record?.chapterName??''} ${c.seed} ${c.mode} ${c.outcome}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).filter(c=>filter==='all'||filter==='unfinished'&&c.status==='unfinished'||filter==='success'&&c.outcome==='success'||filter==='other'&&c.outcome!=='success'&&c.status!=='unfinished').map(c=><button className="memory-card" key={c.id} onClick={()=>setOpen(c.id)} style={{'--memory-accent':c.record?.accent??ACCENTS.blue} as React.CSSProperties}><>{c.record?.photos.length?<Photograph id={c.record.photos[c.record.photos.length-1].id} title={c.record.photos[c.record.photos.length-1].title}/>:<ExpeditionMark seed={c.seed} color={c.record?.accent}/>}</><div className="meter-label">{c.record?.chapterName??'Historical expedition'}</div><h3>{c.record?.title??c.names.star??`System ${c.seed}`}</h3><p>{c.record?.identity.practice?'Unscored · field journal':c.status==='unfinished'?'Unfinished · field record':c.record&&!c.record.revealed?'Arrived · numerical debrief unopened':c.assisted?'Assisted journey':c.outcome.replaceAll('-',' ')}</p><div className="faint">{c.mode} · {new Date(c.date).toLocaleDateString()}</div>{c.status!=='unfinished'&&!c.assisted&&(!c.record||c.record.revealed)&&<span className="memory-grade">{c.grade} · {c.score} pts</span>}</button>)}</div>
    {!atlas.length&&<p className="faint">Open Navigator’s Journal to keep a field record, or finish an expedition, to begin your collection.</p>}
    {scoreBests(atlas).length>0&&<details><summary>Expedition bests · matching setups</summary><p className="faint">Scores compare only within the same seed, chapter, difficulty, survival setting, modifiers, assistance and rules/scoring version.</p>{scoreBests(atlas).map(c=><button className="btn activity-record" key={c.id} onClick={()=>setOpen(c.id)}>{c.grade} · {c.score} pts · system {c.seed} · {c.mode} · rules {c.record!.identity.rules} · {c.record!.identity.challenges.join(', ')||'standard'}</button>)}</details>}
    {best.length>0&&<details><summary>Personal bests · {best.length} comparable records</summary><p className="faint">Grouped by seed, chapter, mode, rules, scoring version, modifiers, assistance and activity conditions. Records from different conditions remain separate.</p>{best.map(({card,medal})=><button className="btn activity-record" key={medal.context+medal.assisted} onClick={()=>setOpen(card.id)}>{medal.tier} · {medal.kind} · system {card.seed} · {medal.assisted?'assisted':'manual'}</button>)}</details>}
    {open!==null&&atlas.find(c=>c.id===open)&&<ExpeditionNotebook card={atlas.find(c=>c.id===open)!} onClose={()=>setOpen(null)}/>}
  </section>;
}
