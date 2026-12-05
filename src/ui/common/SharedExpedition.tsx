import { useEffect, useState } from 'react';
import { measurementMethodLabel } from '../../game/accessibility';
import { chapterUnlocked } from '../../game/campaign';
import { challengesUnlocked } from '../../game/challenges';
import { holdPresentation } from '../../game/presentationPause';
import { readExpeditionLink } from '../../game/shareExpedition';
import { useGame } from '../../game/store';
import { okToReplace } from './replaceExpedition';
import { Modal, startRun } from './widgets';

/** Incoming links must be reviewable even when a saved flight or camp restores. */
export function SharedExpeditionHost() {
  const s = useGame();
  const [shared, setShared] = useState(() => readExpeditionLink(location.search));
  useEffect(() => shared ? holdPresentation() : undefined, [shared]);
  if (!shared) return null;
  const { identity: i, compatible } = shared;
  const chapterReady = chapterUnlocked(s, i.chapter);
  const modifiersReady = !i.challenges.length || challengesUnlocked(s);
  return <Modal label="A shared expedition" onClose={() => setShared(null)}>
    <h2>A shared expedition</h2>
    <p>System {i.seed} · chapter {i.chapter} · {i.mode}. Rules {i.rules}, scoring {i.scoring}.</p>
    <p>Modifiers: {i.challenges.join(', ') || 'none'} · survival {i.survival ? 'on' : 'off'}. Sender’s assistance: {i.assisted ? 'assisted' : 'standard'}. Your assistance is recorded from your own flight.</p>
    <p>Sender’s recorded measurement methods: {i.methods?.map(measurementMethodLabel).join(', ') || 'Standard manual methods'}. Your methods are recorded when you keep your own readings.</p>
    <p>No numerical answers or story discoveries are included.</p>
    {!compatible && <p className="callout warn">This setup uses a different engine/scoring version. It cannot be reproduced by this build.</p>}
    {!chapterReady && <p>Complete the preceding campaign chapters to unlock this system.</p>}
    {!modifiersReady && <p>Unlock Astronomer modifiers before launching this setup.</p>}
    <button className="btn primary" disabled={!compatible || !chapterReady || !modifiersReady} onClick={async () => {
      if (await okToReplace()) {
        startRun(i.seed, { ...s.settings, difficulty: i.mode, survival: i.survival, challenges: i.challenges, freeRoam: false, showTruth: false, campaignRun: false, flightPractice: undefined }, i.chapter);
        setShared(null);
      }
    }}>Launch this setup</button>
  </Modal>;
}
