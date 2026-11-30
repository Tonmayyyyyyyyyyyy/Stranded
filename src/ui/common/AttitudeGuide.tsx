import type { AttitudeHold } from '../../engine/attitude';

export function holdExplanation(hold: AttitudeHold, descent: boolean) {
  if (hold==='off') return 'You steer the nose yourself; normal rotational damping remains.';
  if (hold==='kill-rotation') return 'Stops the spin. Keeps the current tilt, even if it is sideways.';
  if (hold==='level') return 'Turns the nose upright. Does not cancel sideways drift.';
  return descent ? 'Points against your motion over the ground. Burn to brake.' : 'Points at the green braking marker. You start the burn.';
}

/** Shared by the cockpit and Flight School: an attitude hold is steering, not autopilot. */
export function AttitudeGuide({descent=false}:{descent?:boolean}) {
  return <section className="stack attitude-guide" aria-label="Nose direction explained">
    <h3>Nose direction · attitude holds</h3>
    <p>Attitude means the direction the ship points. This menu chooses how the steering jets turn the nose when you release the rotation controls. It does not choose your throttle, fire the main engine or land for you.</p>
    <dl>
      <dt>Off · steer yourself</dt><dd>Use left/right to turn. Normal rotational damping remains.</dd>
      <dt>Kill Rotation · stop spinning</dt><dd>Brakes the turning motion. A tilted ship stays tilted; this does not make it upright or stop it falling.</dd>
      <dt>Level · point upright</dt><dd>Available during powered descent. Turns toward zero tilt relative to the local vertical. Useful near touchdown, but an upright burn alone does not remove sideways drift.</dd>
      <dt>Retrograde · point against motion</dt><dd>{descent ? 'During descent, the nose points against your ground-relative velocity: both sideways drift and vertical motion. For example, falling while drifting right calls for an upward-left nose direction. Thrust then opposes that motion.' : 'For the approach burn, the nose follows the green marker opposite the orbital travel direction. Firing the engine there reduces orbital speed and lowers the path into the atmosphere.'} The hold turns the ship; you decide when and how strongly to burn.</dd>
    </dl>
    <p>In descent, Retrograde returns to Kill Rotation below 5 m/s or if its target is beyond the ship’s steering range. The cockpit shows the reason. You can then choose Level for an upright touchdown.</p>
    <p>Holding left/right temporarily overrides the selected hold; it resumes when you release. Scored Astronomer and Legend keep holds Off. Practice lets you try them without changing a saved expedition.</p>
    <h3>Try it in landing practice</h3>
    <ol><li>During powered descent, Cut the main engine briefly and choose Kill Rotation. Watch the spin settle while the tilt remains.</li><li>Choose Level and watch the tilt move toward 0°. Check whether sideways drift remains.</li><li>While falling with some drift, choose Retrograde. Compare the nose direction with the falling and drifting readings. Use a short burn and observe the speed change; switch upright as you slow near the ground.</li></ol>
    <p className="faint">Keep enough height for these comparisons. Pause whenever you want to read. Flight Controls reopens this explanation.</p>
  </section>;
}
