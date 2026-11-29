import { useMemo, useState } from 'react';
import { DAY } from '../../../engine/constants';
import { fitNavigation, fixEllipse, logSighting, type OpticalSighting } from '../../../engine/cruiseNavigation';
import { trainingNavigationModel as model, trainingOpticalSource, trainingWatches } from '../../../engine/cruiseTraining';
import { bodyName, opticalPlate } from '../../../game/cruiseNavigation';
import { fmt } from '../../../game/format';
import { CruiseFixView, CruiseScope } from '../../launch/CruiseInstruments';
import { useLessonArtifact } from '../lessonArtifact';

const tasks = [
  { title: 'Take your first bearing', instruction: 'Mark the centre of the departure planet and log the bearing. The measured direction puts the ship somewhere along a line from that planet. The departure estimate supplies the starting guess for position and velocity.' },
  { title: 'Repeat from nearly the same place', instruction: 'Only 2.4 hours have passed. Aim at the departure planet again and log the new bearing. Its sight line is nearly parallel to the first. Look for the long axis that remains.' },
  { title: 'Wait and change sight lines', instruction: 'This watch is 80 days after your first. Aim at the destination planet and log its bearing. Blue shows what the first two readings predict at this same time. Compare the long axes. The new line approaches from a different direction, and the later date helps constrain velocity.' },
  { title: 'Use apparent size to estimate range', instruction: 'Reopen the last exposure here. Check “Measure the disk too”, mark its left and right edges, and revise the sighting. A known diameter looks smaller from farther away. The log still contains three sightings because you refined the same image.' },
] as const;

const uncertainModel = {
  ...model, radius: { ...model.radius, target: { ...model.radius.target, sigma: 0.35 * model.radius.target.value } },
};

export function CruiseNavigationLesson() {
  const [stage, setStage] = useState(0);
  const [log, setLog] = useState<OpticalSighting[]>([]);
  const [geometryAnswer, setGeometryAnswer] = useState<boolean>();
  const [radiusAnswer, setRadiusAnswer] = useState<boolean>();
  const watch = trainingWatches[Math.min(stage, 2)];
  const task = tasks[stage];
  const saved = log.find((s) => s.at === watch.at);
  const ready = !!saved && (stage !== 3 || !!saved.disk);
  const comparison = useMemo(() => {
    if (stage >= 3 && saved?.disk) return { fix: fitNavigation(uncertainModel, log, watch.at), label: 'Same sightings, uncertain radius' };
    if (stage === 2) return { fix: fitNavigation(model, log.slice(0, 2), watch.at), label: 'First two bearings only' };
    if (stage === 3) return { fix: fitNavigation(model, log, watch.at), label: 'Before the disk measurement' };
    return undefined;
  }, [stage, log, watch, saved]);
  const artifact = useMemo(() => {
    if (stage !== 4 || !geometryAnswer || !radiusAnswer) return undefined;
    const ellipse = fixEllipse(fitNavigation(model, log, watch.at));
    return { summary: [
      { label: 'Cruise practice', value: 'Three dated bearings and one apparent diameter' },
      { label: 'Final position uncertainty', value: `${fmt(ellipse.major / 1000, 0)} × ${fmt(ellipse.minor / 1000, 0)} km (1σ axes)` },
    ] };
  }, [stage, geometryAnswer, radiusAnswer, log, watch]);
  useLessonArtifact(artifact);

  return <div className="stack">
    <h2>Cruise navigation by starlight</h2>
    <p>Before a correction, use the telescope to check the ship’s course. You’ll take two almost parallel bearings, then sight a different planet later in the trip. The training ship uses the same controls and estimator as a flight.</p>
    {task ? <>
      <div className="callout tip stack" role="status">
        <strong>{task.title}</strong>
        <div>{task.instruction}</div>
        {stage !== 3 && <div>{bodyName(watch.body)} · {fmt(watch.at / DAY, 1)} days since escape</div>}
      </div>
      <div className="cruise-grid">
        <CruiseScope key={stage} at={watch.at} body={watch.body} plate={opticalPlate(trainingOpticalSource, watch.at, watch.body, 195)} saved={saved} radius={model.radius[watch.body]} allowDisk={stage === 3}
          onSave={(sighting) => setLog((previous) => logSighting(previous, sighting))} />
        <CruiseFixView model={model} at={watch.at} log={log} comparison={comparison} />
      </div>
      {ready && <div className="stack">
        {stage === 0 && <p>The ellipse’s axes show one standard deviation in position. It narrows across the line of sight and stays long along it. A bearing alone leaves distance and the ship’s full velocity uncertain.</p>}
        {stage === 1 && <p>Two timestamps help, but the nearly parallel bearings still leave a long region of plausible positions.</p>}
        {stage === 2 && <p>The later, differently angled bearing reduces the long axis. The new estimate may predict a bigger miss and still be more precise.</p>}
        {stage === 3 && <p>With the measured radius, the disk narrows the range. If the radius were poorly known, a small nearby disk and a large distant disk could look alike. Compare the gold and blue ellipses.</p>}
        <div className="row"><button className="btn primary" onClick={() => setStage(stage + 1)}>{stage === 3 ? 'Check your understanding' : 'Go to next step →'}</button></div>
      </div>}
    </> : <div className="stack">
      <h3>Choose your next observation</h3>
      <p>Two bearings were taken almost back-to-back, looking in nearly the same direction. What would help constrain the course?</p>
      <div className="row cruise-wrap">
        <button className="btn" aria-pressed={geometryAnswer === false} onClick={() => setGeometryAnswer(false)}>Mark the first exposure again</button>
        <button className="btn" aria-pressed={geometryAnswer === true} onClick={() => setGeometryAnswer(true)}>Wait and take a different sight line</button>
      </div>
      {geometryAnswer !== undefined && <p role="status">{geometryAnswer ? 'Yes. A later observation with a different angle adds information about position and velocity.' : 'Re-marking replaces the old reading. Try a new exposure with more time and a different angle.'}</p>}
      <p>What helps turn apparent diameter into a useful range measurement?</p>
      <div className="row cruise-wrap">
        <button className="btn" aria-pressed={radiusAnswer === true} onClick={() => setRadiusAnswer(true)}>A well-measured planet radius</button>
        <button className="btn" aria-pressed={radiusAnswer === false} onClick={() => setRadiusAnswer(false)}>A wider telescope view</button>
      </div>
      {radiusAnswer !== undefined && <p role="status">{radiusAnswer ? 'Yes. With a known physical size, a smaller apparent disk means a greater distance.' : 'A wider view changes how the image is displayed. The conversion to distance still depends on the planet’s physical size.'}</p>}
      {artifact && <p role="status">Practice complete. In flight, check the remaining uncertainty and uncorrected separation before handing the cruise back to ECHO.</p>}
    </div>}
    {stage > 0 && <div className="row"><button className="btn small" onClick={() => { setStage(0); setLog([]); setGeometryAnswer(undefined); setRadiusAnswer(undefined); }}>Restart practice</button></div>}
  </div>;
}
