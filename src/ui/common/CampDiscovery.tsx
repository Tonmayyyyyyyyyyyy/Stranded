import { useGame } from '../../game/store';
import { sheetStepActive } from '../../game/journeyGuide';

export function CampDiscovery() {
  const s = useGame();
  // While ECHO is pointing at the Sheet, the camp stays quiet.
  if (sheetStepActive(s)) return null;
  return <section className="missions camp-discovery panel" aria-label="First field discovery">
    <div className="camp-discovery-text">
      <h3>First discovery</h3>
      <p>Measure this world’s gravity at the pendulum rig.</p>
    </div>
    <button className="btn primary camp-discovery-go" onClick={() => s.go('pendulum')}>Begin first discovery</button>
    <button className="btn small ghost camp-discovery-skip" onClick={() => s.set({ journeyDiscovery: false })}>Skip guide</button>
  </section>;
}
