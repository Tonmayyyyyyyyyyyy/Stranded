import { useMemo, useState } from 'react';
import { estimateIce, sampleIce, type IceCore } from '../../../engine/iceProspecting';
import { fmt } from '../../../game/format';
import { IceCoreReadout } from '../../tools/SurfaceField';
import { useLessonArtifact } from '../lessonArtifact';

const trainingSeam = { id: 'training', x: 0, width: 1000, exposed: false, depth: .64, purity: .58, loads: 5 };

export function IceProspectingLesson() {
  const [cores,setCores] = useState<IceCore[]>([]);
  const [guess,setGuess] = useState(35);
  const [answer,setAnswer] = useState<number>();
  const estimate = estimateIce(cores);
  const artifact = useMemo(() => estimate && cores.length >= 3 && answer === 60 ? { summary: [
    { label:'Training sample water fraction', value:`${fmt(estimate.fraction * 100,1)} ± ${fmt(estimate.fractionSigma*100,1)}%` },
    { label:'Core depths', value:`${fmt(estimate.depth,2)} ± ${fmt(estimate.depthSigma,2)} m` },
  ] } : undefined,[cores,answer]);
  useLessonArtifact(artifact);
  return <div className="stack">
    <h2>Read an ice core</h2>
    <p>Find the top of the ice in a core, then weigh the same sample wet and dry. The lost mass estimates water if drying removes only water. Sample several positions to see how the deposit varies.</p>
    <button className="btn small" disabled={cores.length >= 5} onClick={() => setCores([...cores,sampleIce(trainingSeam,316,cores.length)])}>{cores.length ? 'Take a core at another spot' : 'Take the first core'}</button>
    <IceCoreReadout cores={cores} />
    {!!cores.length && <p>Water fraction is (wet mass − dry mass) ÷ wet mass. The ± values estimate uncertainty in the mean. They combine scatter between cores and instrument resolution. Closely spaced cores can share a bias.</p>}
    {cores.length >= 3 && <section className="stack">
      <p>The deepest sampled ice starts at {fmt(Math.max(...cores.map(core => core.depth)),2)} m. Plan to drill a little beyond that depth and check a fresh spot if your extraction area extends past the samples.</p>
      <p>A separate core weighs 250 g before drying and 100 g afterward. What fraction was water?</p>
      <label className="field">Water fraction · {guess}%<input type="range" aria-label="Estimated water fraction" min="0" max="100" step="1" value={guess} onChange={e=>setGuess(e.target.valueAsNumber)} /></label>
      <button className="btn small" onClick={()=>setAnswer(guess)}>Check estimate</button>
      {answer !== undefined && <p role="status">{answer === 60 ? 'Correct. The sample lost 150 g, or 60% of the wet mass. At that fraction, 20 kg of raw material contains about 12 kg of water.' : 'The loss was 150 g. Divide by the original 250 g, multiply by 100, then revise your estimate.'}</p>}
    </section>}
  </div>;
}
