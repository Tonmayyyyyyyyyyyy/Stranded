import { useEffect, useState } from 'react';
import { useGame, type GameState } from '../../game/store';
import { CREW, crewReviewer, crewAwake, type Voice } from '../../game/narrativeState';
import { PRIMARY_KEYS, QUANTITY_INFO, keysFor, labelFor, type PrimaryKey } from '../../engine/chain';
import { variantOf } from '../../engine/chapters';
import { currentWorld } from '../../game/sim';
import { discoverySwell } from '../../game/audio';
import { CrewPortrait } from './CrewPortrait';

interface Moment { id: string; symbol: string; title: string; who: Voice; line: string; progress?: string }

// What each crewmate says when a value they care about first reaches the Sheet.
// ECHO speaks while the crew is still in cryo.
const LINES: Partial<Record<PrimaryKey | 'identify', { crew: string; echo: string }>> = {
  g: { crew: 'There it is. This world’s pull, in your own numbers. Everything else on the Sheet hangs off that.', echo: 'Gravity logged. Every other number on the Sheet hangs from this one.' },
  R1: { crew: 'Now we know how big this world is. The ground under our feet, measured.', echo: 'Planet radius logged. We know the size of the world we are standing on.' },
  P1: { crew: 'A year here, timed. That’s our calendar for getting home.', echo: 'Year length logged. The route home now has a calendar.' },
  dPar: { crew: 'Distance to the blue planet. We can finally say how far it is.', echo: 'Distance to the blue planet logged. The gap is measured.' },
  identify: { crew: 'That’s it. A world, not a star. The blue planet.', echo: 'Confirmed. The steady light is the blue planet.' },
};

function momentFor(s: GameState, key: PrimaryKey): Moment {
  const variant = variantOf(currentWorld().system.features);
  const keys = keysFor(variant);
  const logged = keys.filter(k => s.sheet[k]).length;
  const who = crewReviewer(s, key);
  const words = LINES[key];
  const line = words ? (who === 'echo' ? words.echo : words.crew) : `${labelFor(key, variant)} is on the Sheet. The route home is a little clearer.`;
  return { id: key, symbol: QUANTITY_INFO[key].symbol, title: `${labelFor(key, variant)} measured`, who, line, progress: `${logged} of ${keys.length} values on the Sheet` };
}

/** A short celebration when a value first reaches the Sheet or the blue planet is confirmed. */
export function DiscoveryMomentHost() {
  const [moment, setMoment] = useState<Moment | null>(null);
  useEffect(() => useGame.subscribe((s, before) => {
    if (s.phase !== 'play' || s.tutorial.active || s.runId !== before.runId) return;
    let next: Moment | null = null;
    if (s.identified && !before.identified && !s.momentsSeen.includes('identify')) {
      const who: Voice = crewAwake(s, 'june') ? 'june' : 'echo';
      next = { id: 'identify', symbol: '●', title: 'The blue planet', who, line: who === 'echo' ? LINES.identify!.echo : LINES.identify!.crew };
    } else if (s.sheet !== before.sheet) {
      const fresh = (PRIMARY_KEYS as readonly PrimaryKey[]).find(k => s.sheet[k] && !before.sheet[k] && !s.momentsSeen.includes(k));
      if (fresh) next = momentFor(s, fresh);
    }
    if (!next) return;
    useGame.setState({ momentsSeen: [...s.momentsSeen, next.id] });
    setMoment(next);
    discoverySwell();
  }), []);
  useEffect(() => {
    if (!moment) return;
    const timer = setTimeout(() => setMoment(null), 6500);
    return () => clearTimeout(timer);
  }, [moment]);
  if (!moment) return null;
  const name = moment.who === 'echo' ? 'ECHO' : CREW[moment.who].name.split(' ')[0];
  return <div className="discovery-moment" role="status" aria-live="polite" onClick={() => setMoment(null)}>
    <div className="discovery-moment-card">
      <div className="discovery-moment-star" aria-hidden="true"><span>{moment.symbol}</span></div>
      <div className="meter-label">Discovery</div>
      <h2>{moment.title}</h2>
      {moment.progress && <div className="discovery-moment-progress">{moment.progress}</div>}
      <div className="discovery-moment-voice"><CrewPortrait who={moment.who} size={40} /><p><b>{name}</b> {moment.line}</p></div>
      <div className="faint">Tap to continue</div>
    </div>
  </div>;
}
