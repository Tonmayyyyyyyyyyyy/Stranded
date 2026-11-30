import { useSyncExternalStore } from 'react';
import { applyOfflineUpdate, checkOffline, installOffline, offlineState, subscribeOffline } from '../../game/offline';
import { useGame } from '../../game/store';
import { clock } from '../../game/clock';

export function OfflineSettings() {
  const o = useSyncExternalStore(subscribeOffline, offlineState);
  const s = useGame();
  const safe = ['title', 'play', 'results'].includes(s.phase) && s.screen !== 'drive' && !s.surface.manualDriving && !clock.realtime;
  return <div className="stack">
    <b>Take the expedition offline</b>
    <p role="status">{import.meta.env.DEV ? 'Offline caching is enabled in the published build, not the development server.' : !o.supported ? 'This browser does not support offline installation.' : o.ready ? 'Offline ready · this version’s game files are stored on this device.' : 'Downloading the offline game files… keep this tab connected until ready.'}</p>
    {o.error && <p role="status">{o.error}</p>}
    <div className="row cruise-wrap">
      {o.install && <button className="btn" onClick={() => void installOffline()}>Install Stranded</button>}
      {import.meta.env.PROD && o.supported && <button className="btn small" onClick={() => void checkOffline()}>Check for update</button>}
      {o.update && <button className="btn primary" disabled={!safe} onClick={applyOfflineUpdate}>Save backup & update</button>}
    </div>
    {o.update && !safe && <p>Finish or leave the active flight/instrument session before updating.</p>}
    <p className="faint">You can use your browser’s Install or Add to Home Screen command. After “Offline ready”, closing and reopening works without a connection. Clearing site storage removes local saves and photographs; keep Journal downloads. Updates wait for you. Simulation events do not send wall-clock notifications.</p>
  </div>;
}
