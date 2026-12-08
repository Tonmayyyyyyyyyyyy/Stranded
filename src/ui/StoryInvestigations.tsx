import './storyVisual.css';
import { ViewLabel } from './common/ViewLabel';
import { automaticFitsAllowed } from '../game/challenges';
import { useRef, useState } from 'react';
import { DAY, DEG } from '../engine/constants';
import { deriveAll } from '../engine/chain';
import { useGame } from '../game/store';
import { currentWorld } from '../game/sim';
import { clock } from '../game/clock';
import { CREW, type Voice } from '../game/narrativeState';
import { recordFinding } from '../game/narrative';
import { unlockLog } from '../game/story';
import { BEACON_EDGES, DEBRIS, PLATE, angleGap, beaconResidual, debrisAge, exposeStage, fitPlate, flareComparison, investigationReady, stagePrediction, relayHypothesis } from '../game/storyInvestigations';
import { CrewPortrait } from './common/CrewPortrait';
import { MotionControl } from './tools/ResourceWorkshop';

const CASES = [
 ['The moving light','tomas','Use the narrow-field telescope to capture the relay’s registration.'],
 ['A date with limits','tomas','Receive and save the probe’s closest-approach speed, or reach the cache.'],
 ['Two columns of scratches','june','Record a synchronized pair of noon shadows at the two stations.'],
 ['The moving star plate','ada','Record at least four target positions before comparing the recovered plate.'],
 ['A separate clock','tomas','Record two planet-transit samples before opening the beacon receiver packet.'],
 ['A warning worth checking','ada','Save a flare-monitor observing session.'],
 ['Where the stage should be','tomas','Complete the measured system model used by the launch planner.'],
 ['The independent origin','echo','Confirm the uniquely supported three-star location in the stellar workspace.'],
 ['The unfinished column','june','Visit Mira’s last camp and retain her originals.'],
] as const;

function Dial({label,value,onChange,min=0,max=1,step=.01,unit=''}:{label:string;value:number;onChange:(v:number)=>void;min?:number;max?:number;step?:number;unit?:string}) {
  return <label className="story-dial"><span>{label} <b>{value.toFixed(Math.max(0,Math.ceil(-Math.log10(step))))}{unit}</b></span><input type="range" aria-label={label} value={value} min={min} max={max} step={step} onChange={e=>onChange(Number(e.target.value))}/></label>;
}
export function StoryInvestigations() {
  const s=useGame(), ch=s.chapter;
  const [a,A]=useState(ch===4?15:ch===5?5:0);
  const [b,B]=useState(0);
  const [c,C]=useState(0);
  const [note,N]=useState('');
  const [stage,S]=useState<ReturnType<typeof exposeStage>>(null);
  const [exposedAt,T]=useState<number|null>(null);
  const [exposureField,setExposureField]=useState({center:0,halfWidth:5});
  const [artifactTool,setArtifactTool]=useState<'brush'|'trace'>('brush');
  const drag=useRef<{x:number;y:number;b:number;c:number;a:number}|null>(null);
  const point=(e:React.PointerEvent<SVGSVGElement>)=>{const r=e.currentTarget.getBoundingClientRect();return {x:(e.clientX-r.left)*400/r.width,y:(e.clientY-r.top)*(ch===4?250:180)/r.height};};
  const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
  function brush(amount:number) {const next=Math.min(1,a+amount);A(next);if(ch===9&&next>=.95){unlockLog('mars-camp',false);unlockLog('mira9',false);}}
  const beginArtifact=(e:React.PointerEvent<SVGSVGElement>)=>{e.currentTarget.setPointerCapture(e.pointerId);const p=point(e);drag.current={...p,a,b,c};e.currentTarget.focus();};
  const moveArtifact=(e:React.PointerEvent<SVGSVGElement>)=>{if(!drag.current)return;const p=point(e),d=drag.current;
    if(ch===4){B(clamp(d.b+p.x-d.x,-8,8));C(clamp(d.c+p.y-d.y,-8,8));}
    if(ch===3){if(artifactTool==='brush'){brush(Math.hypot(p.x-d.x,p.y-d.y)/400);drag.current={...d,...p};}else B(clamp(Math.atan2(p.x-205,140-p.y)*180/Math.PI,-80,80));}
    if(ch===5)A(clamp(d.a+(p.x-d.x)/100,4,8));
  };
  const endArtifact=()=>{drag.current=null;};
  const [title,lead,gate]=CASES[ch-1]??CASES[0];
  const done=s.narrative.findings.some(f=>f.id===`case-${ch}`);
  const ready=investigationReady(s);
  const {system}=currentWorld();
  function save(observation:string,inference:string,question:string,observer:Voice=lead) {
    recordFinding({id:`case-${ch}`,observation,inference,question,observer});
    unlockLog(`mira-note-${ch}`,false);
    N('Filed with the observations, interpretation and open question. Mira’s related pages are in Logs.');
  }
  const age=debrisAge(DEBRIS.deployment,DEBRIS.observed,[a||.01,.016],DEBRIS.dated);
  const manual=!automaticFitsAllowed(s);
  const fit=manual?null:fitPlate();
  const plateResidual=PLATE.reduce((sum,p)=>sum+((p.dx-b-p.mux*a)**2+(p.dy-c-p.muy*a)**2)/(p.sigma**2),0);
  const flare=ch===6&&ready?flareComparison(s,system,clock.t):null;
  const prediction=ch===7&&ready?stagePrediction(s,exposedAt??clock.t):null;
  const relay=ch===1?relayHypothesis(s,system,a||2):null;
  const home=ch===9?deriveAll(s.sheet,'inner'):null;
  return <section className="panel panel-pad story-investigation stack" aria-label="Halcyon evidence bench">
    <div className="row"><CrewPortrait who={lead} size={54}/><div><div className="meter-label">Halcyon evidence bench · {CREW[lead].name}</div><h2>{title}</h2></div></div>
    <ViewLabel kind="recorded">Recovered Halcyon record · original retained</ViewLabel>
    <p className="muted">{done?'Your finding is saved. You can revisit the apparatus and its limits.':'Optional field work. Keep the original record and add your interpretation beside it.'}</p>
    {!ready?<div className="callout">{gate}<div className="row"><button className="btn small" onClick={()=>s.go(ch===3?'gnomon':ch===2?'probe':ch===7?'sheet':'observatory')}>Go to the instrument</button></div></div>:<>
      {ch===1&&<><p>The reflector capture reads <b>{s.relayTag?.mark??'HALCYON, in the recovered cache record'}</b>. Its moving arc and coded glint identify hardware. They do not measure a unique orbital period.</p>
        <p>{s.skySightings.filter(x=>x.key==='relay').length} relay sightings retained. Compare a later pass in the scope to see whether a proposed orbit predicts the next arc.</p>
        <button className="btn" onClick={()=>save('A coded glint identifies HALCYON. The observed object moves against the background stars.','The relay belongs to the Halcyon expedition.','A short arc does not fix range or period. A later pass would test proposed orbit models.')}>File the identification and its limits</button>
        <details><summary>Test a circular-orbit hypothesis on another pass</summary><p>Use your measured gravity and radius, the mount’s calibrated orientation, and the first two sight lines. Change the assumed orbital radius, then compare the predictions with later sightings. Circular motion is an assumption, not a result of the first arc.</p>
          <Dial label="Assumed orbital radius in planet radii" value={a||2} onChange={A} min={1.2} max={5} step={.02}/>
          {relay?<><p>Model period {(relay.period/3600).toFixed(2)} h · first-arc residual {relay.early.toFixed(3)}° · later-pass residual {relay.later===null?'awaiting a sighting at least 30 minutes after the first arc':`${relay.later.toFixed(3)}° across ${relay.laterCount} sightings`}. Pointing allowance about {relay.allowance.toFixed(3)}°; sheet uncertainty adds a shared limit.</p>
            <button className="btn" disabled={relay.later===null} onClick={()=>recordFinding({id:'relay-hypothesis',observer:'tomas',observation:`Circular model at ${(a||2).toFixed(2)} planet radii, period ${(relay.period/3600).toFixed(2)} h. First arc residual ${relay.early.toFixed(3)}°; later pass ${relay.later!.toFixed(3)}°.`,inference:relay.later!<3*relay.allowance?'The later pass is compatible with this hypothesis at the pointing scale.':'The later pass does not support this circular hypothesis at the pointing scale.',question:'Other orbits and the shared gravity/radius uncertainty still need testing. This is not a unique orbit determination.'})}>Keep this later-pass test</button></>:<p>Enter measured gravity and radius and retain at least three scope sightings first.</p>}
        </details></>}
      {ch===2&&<><p className="faint">Recovered deployment telemetry and probe ranging association · heights in km, time in Earth years. The archive’s average loss envelope includes atmospheric and ballistic assumptions over the whole interval.</p>
        <div className="debris-band" role="img" aria-label="Deployment altitude 835 to 885 kilometres, present altitude 675 to 705 kilometres"><span>Deployment · 835–885 km</span><i/><span>Present · 675–705 km</span></div>
        <p>The dated packet independently limits the elapsed age to 38–44 years. A present decay rate cannot date an orbit by itself.</p>
        <Dial label="Test the lower average altitude-loss bound" value={a||.01} onChange={A} min={.006} max={.016} step={.001} unit=" km/day"/>
        <p>{age?`Intersected age interval ${age.lower.toFixed(1)}–${age.upper.toFixed(1)} years.`:'The two records do not agree under this assumption. Keep the disagreement.'}</p>
        <details><summary>Inspect the calculation</summary><p>Age bounds come from the smallest/largest altitude change divided by the largest/smallest mean loss, then intersect with the dated interval. The constant mean is a historical envelope, not a claim of constant atmosphere.</p></details>
        <button className="btn" disabled={!a} onClick={()=>save(`Deployment 835–885 km; tracked altitude 675–705 km. Tested average loss ${a.toFixed(3)}–0.016 km/day; dated interval 38–44 years.`,age?`These assumptions support ${age.lower.toFixed(1)}–${age.upper.toFixed(1)} years.`:'These assumptions conflict with the dated record.','How much would changing the atmospheric history widen the estimate?')}>Keep this age interpretation</button></>}
      {ch===3&&<><p>Brush the plate, then turn the tracing until the north line lies over the paired scratches. Compare the two station columns with your synchronized observations.</p>
        <MotionControl label="Brush dust from the cairn plate" onMotion={v=>A(Math.min(1,a+v))}/>
        <div className="row"><button className="btn" aria-pressed={artifactTool==='brush'} onClick={()=>setArtifactTool('brush')}>Brush plate</button><button className="btn" aria-pressed={artifactTool==='trace'} onClick={()=>setArtifactTool('trace')}>Turn tracing</button></div>
        <p className="artifact-instruction">{artifactTool==='brush'?'Sweep over the plate to remove dust. The brush control below also works by keyboard.':'Drag the blue tracing around its base. Left/right arrows turn it by one degree; the orientation slider gives the same control.'}</p>
        <svg viewBox="0 0 400 180" className="artifact-view direct-artifact" role="group" tabIndex={0} aria-label="Cairn plate with north line and two columns of dated noon marks" onPointerDown={beginArtifact} onPointerMove={moveArtifact} onPointerUp={endArtifact} onPointerCancel={endArtifact} onLostPointerCapture={endArtifact} onKeyDown={e=>{if(artifactTool==='brush'&&(e.key===' '||e.key==='Enter')){e.preventDefault();brush(.05);}if(artifactTool==='trace'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();B(v=>clamp(v+(e.key==='ArrowLeft'?-1:1),-80,80));}}}>
          <defs><linearGradient id="cairn-surface" x2=".8" y2="1"><stop stopColor="#77766d"/><stop offset=".4" stopColor="#494a49"/><stop offset="1" stopColor="#2e3539"/></linearGradient></defs>
          <path d="M40 15L350 27L378 155L28 165Z" fill="url(#cairn-surface)" stroke="#b0a38b"/>
          <g opacity={Math.min(1,a)} stroke="#e0cd9e" fill="#e0cd9e"><text x="65" y="48" stroke="none">Station A</text><text x="250" y="48" stroke="none">Station B</text>{[0,1,2].map(i=><g key={i}><path d={`M85 ${75+i*25}h${25+i*8}M270 ${75+i*25}h${40+i*8}`}/><text x="145" y={80+i*25} stroke="none" fontSize="12">Day {338+i} · noon</text></g>)}<path d="M205 20V155" strokeDasharray="4 5"/></g>
          <path d="M205 140V35L199 45M205 35L211 45" stroke="#8fc6d7" strokeWidth="3" transform={`rotate(${b} 205 140)`}/>
        </svg><Dial label="Tracing orientation" value={b} onChange={B} min={-80} max={80} step={1} unit="°"/>
        <p>{s.shadows.filter(x=>x.capture).length} dated shadow records in your log. Matching dates, a meridian baseline and paired measurements support a two-station survey. Scratches alone do not measure a planet.</p>
        <button className="btn" disabled={a<.9||Math.abs(b)>5} onClick={()=>save('Cleaning exposes paired noon columns and a north line. The tracing aligns with the meridian. Our instrument log retains synchronized station captures.','The cairn records a two-station shadow survey like the one we have performed.','Baseline length, simultaneous timing and refraction still matter when calculating radius.')}>Add Freyr’s field interpretation</button></>}
      {ch===4&&<><p>Use the beacon’s transmitted scan of Mira’s plate. Its fiducial fixes orientation. Register the two reference stars with the horizontal and vertical controls. Then move the epoch until all three fast stars agree. Circles are measured present positions; crosses are the advanced plate.</p>
        <p className="artifact-instruction">Drag the registration overlay; arrow keys shift it by 0.1 arcsecond. Change the epoch with its slider. Circles retain the measured positions; crosses are your advanced model.</p><ViewLabel kind="schematic">Registered plate · offset scale below</ViewLabel>
        <svg className="artifact-view star-plate direct-artifact" viewBox="0 0 400 250" role="group" tabIndex={0} aria-label="Reference stars and three proper-motion vectors on Mira’s metal star plate" onPointerDown={beginArtifact} onPointerMove={moveArtifact} onPointerUp={endArtifact} onPointerCancel={endArtifact} onLostPointerCapture={endArtifact} onKeyDown={e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='ArrowLeft'||e.key==='ArrowRight')B(v=>clamp(v+(e.key==='ArrowLeft'?-.1:.1),-8,8));else C(v=>clamp(v+(e.key==='ArrowUp'?-.1:.1),-8,8));}}}>
          <path d="M18 225h40m-40 -4v8m40 -8v8" stroke="#d2dde1"/><text x="18" y="244" fill="#d2dde1" fontSize="12">40″ offset scale · crosses: model · circles: observed</text>
          {PLATE.map(p=><g key={p.name}><path d={`M${p.x} ${p.y}l${p.dx} ${p.dy}`} stroke="#304657"/>
            <circle cx={p.x+p.dx} cy={p.y+p.dy} r={4+p.sigma} fill="none" stroke="#dbd9b7"/>
            <path d={`M${p.x+b+p.mux*a-4} ${p.y+c+p.muy*a}h8m-4 -4v8`} stroke="#83c7dd"/>
            <text x={p.x-20} y={p.y+23} fill="#b0bac3" fontSize="11">{p.name}</text></g>)}
        </svg><Dial label="Horizontal registration" value={b} onChange={B} min={-8} max={8} step={.1} unit=" arcsec"/>
        <Dial label="Vertical registration" value={c} onChange={C} min={-8} max={8} step={.1} unit=" arcsec"/>
        <Dial label="Elapsed epoch" value={a} onChange={A} min={0} max={70} step={.2} unit=" years"/>
        <details><summary>Inspect catalog motions and measurement error</summary><p>Axes are a registered tangent plane, in arcseconds. Proper motions are arcseconds per year. Reference translation has shared uncertainty. These are the Halcyon plate’s own instrument records. They do not supply your expedition’s navigation values.</p><table><thead><tr><th>Star</th><th>μx / μy</th><th>Position σ</th></tr></thead><tbody>{PLATE.map(p=><tr key={p.name}><td>{p.name}</td><td>{p.mux} / {p.muy}</td><td>{p.sigma}″</td></tr>)}</tbody></table></details>
        <button className="btn" disabled={manual?plateResidual>PLATE.length*4:!fit||Math.abs(b-fit.x)>.7||Math.abs(c-fit.y)>.7||Math.abs(a-fit.years)>2} onClick={()=>save(`Registered two reference stars and advanced three catalog motions. Manual epoch ${a.toFixed(1)} years; ${fit?`weighted fit ${fit.years.toFixed(1)} ± ${fit.sigma.toFixed(1)} years (1σ, including registration allowance).`:`manual alignment retained without an automatic fit.`}`,'Independent stellar motions support an approximate age around four decades.','Unmodeled plate distortion, parallax and catalog errors can widen this interval.')}>Retain the registered plate and age fit</button></>}
      {ch===5&&<><p className="faint">Beacon receiver packet · hours since its first retained frame. These radio occultation edges are separate from your solar-camera planet observations.</p>
        <p className="artifact-instruction">Drag the periodic overlay left/right to change its spacing; the period slider and arrow keys give the same adjustment. Gold marks are retained receiver edges.</p><svg viewBox="0 0 400 150" className="artifact-view direct-artifact" role="group" tabIndex={0} aria-label="Receiver occultation edges compared with a periodic overlay" onPointerDown={beginArtifact} onPointerMove={moveArtifact} onPointerUp={endArtifact} onPointerCancel={endArtifact} onLostPointerCapture={endArtifact} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();A(v=>clamp(v+(e.key==='ArrowLeft'?-.01:.01),4,8));}}}><path d="M20 45H380" stroke="#516875"/>{BEACON_EDGES.map(t=><path key={t} d={`M${20+t*10} 25V100`} stroke="#e4ca97" strokeWidth="3"/>)}{Array.from({length:7},(_,i)=><path key={i} d={`M${20+(BEACON_EDGES[0]+i*a)*10} 105V135`} stroke="#80c6d2"/>)}<text x="20" y="18" fill="#b5bdc4" fontSize="12">Independent receiver edges</text></svg>
        <p>Edges at {BEACON_EDGES.join(', ')} h. One missing cycle is retained as a gap.</p>
        <Dial label="Receiver period overlay" value={a} onChange={A} min={4} max={8} step={.01} unit=" h"/>
        <p>Edge residual {beaconResidual(a).toFixed(3)} h. The archive’s continuous coverage excludes shorter alias periods in this interval.</p>
        <button className="btn" disabled={beaconResidual(a)>.07} onClick={()=>save(`Independent receiver edges ${BEACON_EDGES.join(', ')} h support a repeat interval near ${a.toFixed(2)} h. Edge timing scatter is about 0.03 h. Coverage excludes missing events apart from the marked gap.`,'The beacon has a repeat occultation cycle consistent with an orbit around the planet. The planet’s stellar transit remains a separate measurement.','Timing alone does not give orbital size without a mass model and geometry.')}>File the two separate clocks</button></>}
      {ch===6&&flare&&<><p>Mira’s original tally records 18 onset events over 48 days of usable quiet exposure. Your log has {flare.evidence.onsetCount} onsets over {(flare.evidence.quietSeconds/DAY).toFixed(2)} usable days.</p>
        {flare.ours?<><div className="risk-comparison"><div>Mira · next-day risk {(flare.mira.lower*100).toFixed(0)}–{(flare.mira.upper*100).toFixed(0)}%</div><div>Your log · {(flare.ours.lower*100).toFixed(0)}–{(flare.ours.upper*100).toFixed(0)}%</div></div>
          <p>90% intervals under a constant-rate Poisson model. {flare.overlap?'The intervals overlap. Different point estimates can both be plausible.':'The intervals do not overlap. Keep the disagreement and investigate coverage or changing activity.'} No interval predicts the next flare’s time.</p>
          <button className="btn" onClick={()=>save(`${flare.evidence.onsetCount} observed onsets in ${(flare.evidence.quietSeconds/DAY).toFixed(2)} days of usable quiet exposure, compared with Mira’s 18 in 48 days.`,flare.overlap?'Rate-based next-day risk intervals overlap; a differing point estimate is not a contradiction.':'Risk intervals disagree under the constant-rate model; changing activity or coverage needs investigation.','A longer, consistently sampled observing record would test the model. Shelter protects against some exposure, not all radiation.')}>Keep the comparison, including disagreement</button></>:<p>Retain enough clear quiet exposure for a rate interval. An empty or wholly obscured session cannot supply one.</p>}</>}
      {ch===7&&<><p>The recovered maneuver record gives a coasting reference orbit with semi-major axis 1.27 times the giant’s, eccentricity 0.24, and its dated phase. Propagation uses your fitted stellar mass and distance scale.</p>
        {prediction?<><p>Predicted geocentric ecliptic bearing {(prediction.bearing/DEG).toFixed(1)}° · conservative search half-width {(prediction.halfWidth/DEG).toFixed(1)}°. The two-body approximation needs widening for later encounters.</p>
          <ViewLabel kind="schematic">Bearing plot · recorded scope result</ViewLabel>
          <svg viewBox="0 0 400 180" className="artifact-view" role="img" aria-label="Stage search telescope field">
            <path d="M30 115H370M200 40V120" stroke="#8198a8"/>
            {[0,1,2,3,4].map(i=><g key={i}><path d={`M${30+i*85} 111v8`} stroke="#b5c9d2"/><text x={30+i*85} y="141" textAnchor="middle" fill="#c5d6dd" fontSize="11">{(exposureField.center-exposureField.halfWidth+i*exposureField.halfWidth/2).toFixed(1)}°</text></g>)}
            {stage&&<g><circle cx={200+Math.atan2(Math.sin(stage.bearing-exposureField.center*DEG),Math.cos(stage.bearing-exposureField.center*DEG))/DEG/exposureField.halfWidth*170} cy="80" r="4" fill="#e3c791"/><path d={`M${200+(Math.atan2(Math.sin(stage.bearing-exposureField.center*DEG),Math.cos(stage.bearing-exposureField.center*DEG))-stage.sigma)/DEG/exposureField.halfWidth*170} 80h${stage.sigma/DEG/exposureField.halfWidth*340}`} stroke="#e3c791"/></g>}
            <text x="30" y="25" fill="#ced8dd" fontSize="12">{exposedAt===null?'No scope exposure retained':stage?'Observed bearing and 1σ interval':'No stage acquired in this field'}</text>
            <text x="30" y="167" fill="#b6cbd5" fontSize="11">Unwrapped ecliptic bearing · not an optical image</text>
          </svg>
          <Dial label="Scope search bearing" value={a} onChange={A} min={0} max={360} step={.1} unit="°"/>
          <Dial label="Scope search half-width" value={b||5} onChange={B} min={1} max={30} step={1} unit="°"/>
          <button className="btn" onClick={()=>{const at=clock.t;T(at);setExposureField({center:a,halfWidth:b||5});const found=exposeStage(system,at,a*DEG,(b||5)*DEG);S(found);N(found?'A tumbling stage crosses the field. Compare its measured bearing with the prediction.':'No stage in this exposure. Widen or shift the field. A miss is useful evidence about the search.');}}>Take a scope exposure</button>
          {stage&&<><p>Observed bearing {(stage.bearing/DEG).toFixed(1)}° ± {(stage.sigma/DEG).toFixed(2)}°. {angleGap(stage.bearing,prediction.bearing)<=prediction.halfWidth?'Inside the predicted search region.':'Outside the predicted region. Revisit the fit and historical assumptions.'}</p>
            <button className="btn" onClick={()=>save(`Scope exposure at day ${(stage.at/DAY+1).toFixed(2)} gives bearing ${(stage.bearing/DEG).toFixed(1)}° ± ${(stage.sigma/DEG).toFixed(2)}°. Predicted ${(prediction.bearing/DEG).toFixed(1)}° with ${(prediction.halfWidth/DEG).toFixed(1)}° search half-width.`,angleGap(stage.bearing,prediction.bearing)<=prediction.halfWidth?'The stage is compatible with the propagated archive orbit within the search limits.':'The observed stage disagrees with this predicted region. The discrepancy is retained.','Historical encounters, phase uncertainty and the fitted scale limit a decades-long extrapolation.')}>Keep the exposure and model comparison</button></>}</>:<p>Propagation needs a complete measured model and a saved solar longitude to register its orientation against the sky.</p>}</>}
      {ch===8&&<><p>The confirmed location is <b>{s.navFix??'retained in the fold record'}</b>. ECHO’s inherited archive and the beacon packet can now be registered in a frame established by your measurements.</p><p>Saquibus has disconnected automatic adoption of beacon frames. A readable reply is no longer permission to steer the fold.</p><button className="btn" onClick={()=>save(`The measured three-star fix selects ${s.navFix??'the recorded origin'} independently of the old beacon calibration.`,'The matching recorder strips show an automatic handshake admitted a stale frame during the first fold.','Future jumps require an independent origin and a verified frame. ECHO’s earlier memories came from the Halcyon core.')}>File the causal reconstruction</button></>}
      {ch===9&&<><p>Freyr records the site; Akeem checks the final medical telemetry. Brush the shelter plate to expose the name before opening the last record.</p>
        <MotionControl label="Brush the last camp plate" onMotion={v=>{const next=Math.min(1,a+v);A(next);if(next>=.95){unlockLog('mars-camp',false);unlockLog('mira9',false);}}}/>
        <div className="mars-memorial" role="group" tabIndex={0} aria-label="Shelter memorial plate; drag to brush the original inscription" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,a,b,c};}} onPointerMove={e=>{const d=drag.current;if(!d)return;brush(Math.hypot(e.clientX-d.x,e.clientY-d.y)/400);drag.current={...d,x:e.clientX,y:e.clientY};}} onPointerUp={endArtifact} onPointerCancel={endArtifact} onLostPointerCapture={endArtifact} onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();brush(.05);}}} style={{opacity:.2+.8*Math.min(1,a)}}>MIRA SATO<br/><span>HALCYON · NAVIGATOR</span><p>For whoever reads this next.</p></div>
        {a>=.95&&<><p>The dated telemetry and the sealed shelter confirm she died here after the CO₂ scrubber failed. Oxygen remained. There was no working replacement scrubber.</p><button className="btn" onClick={()=>save('The site, final journal and dated medical telemetry agree. Mira died at her last camp on Mars after losing carbon-dioxide scrubbing.','Stored oxygen could not remove accumulated CO₂. Her unfinished transfer column was left for another navigator.','The original observations remain hers. Our departure must use our own measured present geometry.')}>Keep the site record with her journal</button></>}
        <div className="return-table"><h3>The second column</h3><p className="faint">Mira’s original is preserved. These are your current estimates, not reference answers.</p><table><tbody><tr><th>Home year</th><td>{s.sheet.P1?`${(s.sheet.P1.value/DAY).toFixed(2)} ± ${(s.sheet.P1.sigma/DAY).toFixed(2)} d`:'Awaiting your observations'}</td></tr><tr><th>Earth orbit scale</th><td>{home?.a2?`${(home.a2.value/1e9).toFixed(2)} ± ${(home.a2.sigma/1e9).toFixed(2)} million km`:'Awaiting your measured model'}</td></tr><tr><th>Departure</th><td>{s.outcome?`Your selected expedition day ${(s.outcome.plan.departTime/DAY+1).toFixed(2)}`:'Recorded when you launch'}</td></tr></tbody></table></div></>}
    </>}
    {note&&<p role="status" className="hint">{note}</p>}
  </section>;
}
