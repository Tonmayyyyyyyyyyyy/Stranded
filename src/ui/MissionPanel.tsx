import { CampDiscovery } from './common/CampDiscovery';
import { JourneyOptions } from './common/JourneyOptions';
import { useId, useState } from 'react';
import { activeMission, missionsFor } from '../game/missions';
import { useMode } from '../game/modes';
import { currentAct } from '../game/acts';
import { useGame } from '../game/store';
import { isCadetExpedition } from '../game/cadetGuidance';
import { CadetGoal } from './CadetGoal';

export function MissionPanel() {
  const s = useGame();
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 860);
  const listId = useId();
  const mode = useMode();
  const MISSIONS = missionsFor(s);
  const cur = activeMission(s);
  if (s.firstDiscovery || s.settings.freeRoam && !s.settings.freeRoamGuidance) return null;
  if (s.journeyDiscovery) return <CampDiscovery />;
  if (isCadetExpedition(s)) return <CadetGoal />;
  if (mode.missions === 'off') return null;
  const coach = mode.missions === 'coach';
  const curIdx = cur ? MISSIONS.indexOf(cur) : -1;
  return (
    <div className={`missions panel panel-pad ${collapsed ? 'collapsed' : ''}`}>
      <button type="button" className="mission-disclosure row between" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-controls={listId}>
        <span className="meter-label">
          Act {currentAct(s).n} · {currentAct(s).name} — mission {Math.min(MISSIONS.length, s.missionsDone.length + 1)}/{MISSIONS.length}
        </span>
        <span className="muted" style={{ fontSize: 12 }}>
          {collapsed ? '▼ show' : '▲ hide'}
        </span>
      </button>
      {cur ? (
        <button type="button" className="mission-active mission-current-action" onClick={() => cur.screen && s.go(cur.screen)} disabled={!cur.screen}>
          <span className="mission-title">{cur.title}</span>
          <span style={{ fontSize: 14 }}>{coach ? cur.goal : cur.short}</span>
          {coach && (
            <span className="mission-why hint" style={{ marginTop: 8 }}>
              {cur.why}
            </span>
          )}
        </button>
      ) : (
        <div className="mission-active">
          <h3>Ready to launch</h3>
          <div style={{ fontSize: 14 }}>Open the launch planner and choose your moment.</div>
        </div>
      )}
      <ul id={listId} className="mission-list" hidden={collapsed}>
        {MISSIONS.map((m, i) => {
          const done = s.missionsDone.includes(m.id) || m.done(s);
          // Coach mode keeps the list short: what's done, now, and next.
          if (coach && !done && curIdx >= 0 && i > curIdx + 1) return null;
          return (
            <li key={m.id} className={done ? 'done' : m === cur ? 'current' : ''}>
              {m.screen ? <button type="button" className="mission-link" onClick={() => s.go(m.screen!)}><span className="dot" aria-hidden="true"/>{m.title}<span className="sr-only">{done ? ' · completed' : m === cur ? ' · current' : ''}</span></button> : <span className="mission-link"><span className="dot" aria-hidden="true"/>{m.title}</span>}
            </li>
          );
        })}
      </ul><JourneyOptions />
    </div>
  );
}
