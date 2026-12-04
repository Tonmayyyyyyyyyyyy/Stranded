// The Atlas of every system you've measured, your calibration profile, and
// the naming dialog. Names are private: only you see them.

import { useState } from 'react';
import { DEFAULT_NAMES, type SystemNames, suggestName } from '../game/atlas';
import { useGame } from '../game/store';
import { Modal } from './common/widgets';
import { CalibrationProfile, ExpeditionCollection } from './ExpeditionAlbum';

export function CalibrationPanel() { return <CalibrationProfile/>; }
export function AtlasGrid({query=''}:{query?:string}) { return <ExpeditionCollection query={query}/>; }

/** Name the star, the planets and the moon. Private to this device. */
export function NamesDialog({ onClose }: { onClose: () => void }) {
  const real = useGame(s=>s.chapter===9);
  const names = useGame((s) => s.names);
  const [draft, setDraft] = useState<SystemNames>({ ...names });
  const FIELDS: { k: keyof SystemNames; label: string }[] = [
    { k: 'star', label: 'The star' },
    { k: 'home', label: 'Your planet (where you landed)' },
    { k: 'target', label: 'The blue planet' },
    { k: 'moon', label: 'Its moon' },
  ];
  return (
    <Modal onClose={onClose}>
      <h2>Name this system</h2>
      {real&&<p>The Sun, Mars, Earth and Moon retain their astronomical names. Your call sign and ship nickname are available in Crew.</p>}
      <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
        Nobody has named these worlds. Your names are used in your Atlas and debrief, and only you see them.
      </div>
      {FIELDS.map((f) => (
        <div key={f.k} className="field" style={{ marginBottom: 8 }}>
          <label>{f.label}</label>
          <div className="row" style={{ gap: 6 }}>
            <input
              className="input"
              disabled={real}
              maxLength={24}
              placeholder={DEFAULT_NAMES[f.k]}
              value={draft[f.k] ?? ''}
              onChange={(e) => setDraft({ ...draft, [f.k]: e.target.value })}
              style={{ flex: 1 }}
            />
            <button disabled={real} className="btn small" title="Suggest a name" onClick={() => setDraft({ ...draft, [f.k]: suggestName() })}>
              🎲
            </button>
          </div>
        </div>
      ))}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button
          disabled={real}
          className="btn primary"
          onClick={() => {
            const clean: SystemNames = {};
            for (const f of FIELDS) if (draft[f.k]?.trim()) clean[f.k] = draft[f.k]!.trim();
            useGame.setState({ names: clean });
            onClose();
          }}
        >
          Save names
        </button>
      </div>
    </Modal>
  );
}
