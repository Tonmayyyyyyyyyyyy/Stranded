import type { Speaker } from '../../game/story';
import { CREW } from '../../game/narrativeState';
import portraits from '../../assets/crew-atlas.webp';

const TILES = { vale: [0, 0], ada: [1, 0], tomas: [0, 1], june: [1, 1], mira: [0, 2], echo: [1, 2] } as const;
/** One naturalistic portrait atlas keeps lighting and identity consistent at
 * every size. Mira remains a physical journal; ECHO remains an instrument. */
export function CrewPortrait({ who, size = 64 }: { who: Speaker; size?: number }) {
  if (who === 'navigator') return <svg className="crew-portrait" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Navigator’s marker"><rect width="100" height="100" rx="10" fill="#111c26"/><g stroke="#b0c6d3" fill="none"><circle cx="50" cy="50" r="31"/><path d="M50 12V25M50 75V88M12 50H25M75 50H88M50 30L39 67L50 59L61 67Z"/></g></svg>;
  const identity = who === 'note' ? 'mira' : who;
  const [column, row] = TILES[identity];
  const label = who === 'note' ? 'Field record' : who === 'mira' ? 'Mira’s archived notebook with a stitched bird' : who === 'echo' ? 'ECHO signal display' : `${CREW[who].name} portrait`;
  const color = identity === 'mira' ? '#c6b398' : identity === 'echo' ? 'var(--personal-accent, #8fc8ec)' : CREW[identity].color;
  return <svg className={`crew-portrait portrait-${who}`} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={label}>
    <rect width="100" height="100" rx="10" fill="#0b1118" />
    <svg x="2" y="2" width="96" height="96" viewBox={`${column * 512} ${row * 512} 512 512`} overflow="hidden">
      <image href={portraits} width="1024" height="1536" />
    </svg>
    <rect x="1" y="1" width="98" height="98" rx="10" fill="none" stroke={color} strokeOpacity=".55" />
  </svg>;
}
