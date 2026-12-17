import { useGame } from '../../game/store';
import { CrewPop } from './CrewPop';
import { sheetStepActive } from '../../game/journeyGuide';

export function CampDiscovery() {
  const s = useGame();
  // While ECHO is pointing at the Sheet, the camp stays quiet.
  if (sheetStepActive(s)) return null;
  const measured = s.readings.some(r => r.key === 'g' && r.kept);
  if (s.echo.length) return null;
  return <CrewPop name="Saquibus" title={measured ? 'Gravity measured ✓' : 'First discovery'} done={measured}
    text={measured ? 'Send it to the Sheet to finish your first discovery.' : 'Measure this world’s gravity at the pendulum rig.'}
    actions={<button className="btn primary small" onClick={() => s.go('pendulum')}>{measured ? 'Back to the pendulum' : 'Go to the pendulum'}</button>}
    onClose={() => s.set({ journeyDiscovery: false })} />;
}
