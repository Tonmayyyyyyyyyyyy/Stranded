import type { Speaker } from '../../game/story';
import { CREW } from '../../game/narrativeState';
/** One illustrated visual language, with distinct silhouettes, clothing and posture.
 * Mira is represented by her physical journal, never by a living portrait. */
export function CrewPortrait({ who, size = 64 }: { who: Speaker; size?: number }) {
  const color = who==='echo'?'var(--personal-accent, #8fc8ec)':who in CREW ? CREW[who as keyof typeof CREW].color : '#c6a4d8';
  const person = ['vale','ada','tomas','june'].includes(who);
  const skin = who === 'ada' ? '#965e48' : who === 'tomas' ? '#c28e6b' : who === 'june' ? '#c79877' : '#b7876a';
  return <svg className={`crew-portrait portrait-${who}`} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={person ? `${CREW[who as keyof typeof CREW].name} portrait` : who === 'mira' ? 'Mira’s archived notebook with a stitched bird' : 'ECHO signal display'}>
    <rect x="1" y="1" width="98" height="98" rx="22" fill="#111e29" stroke={color} strokeOpacity=".55" />
    <path d="M8 75L90 22M8 91L93 38" stroke={color} opacity=".08" strokeWidth="20" />
    {person ? <>
      <path d={who === 'vale' ? 'M12 100V82Q22 65 41 66H62Q84 69 90 85V100' : 'M12 100Q12 72 40 68H60Q87 71 89 100'} fill={who === 'ada' ? '#436e6c' : who === 'june' ? '#646a48' : who === 'tomas' ? '#876043' : '#445568'} />
      <path d="M40 60V73L50 81L60 72V60" fill={skin} />
      {who === 'ada' && <ellipse cx="70" cy="28" rx="14" ry="16" fill="#302d30" />}
      <path d="M28 33Q26 14 48 13Q74 13 75 34L70 55Q66 68 51 70Q35 65 31 53Z" fill={skin} />
      <path d={who === 'vale' ? 'M26 38Q20 8 50 10Q79 7 77 36L65 26L40 29L32 44Z' : who === 'ada' ? 'M26 38Q23 11 48 9Q74 7 77 34L65 23Q42 31 28 30Z' : who === 'tomas' ? 'M25 37L29 20L42 10L48 16L62 8L74 20L78 39L65 29L34 28Z' : 'M25 42Q18 11 47 11Q79 10 77 42L68 28L51 24L35 36L32 56Z'} fill={who === 'vale' ? '#697278' : who === 'june' ? '#655046' : '#302d30'} />
      {who === 'vale' && <path d="M27 26Q43 14 64 19" fill="none" stroke="#c1c1b8" strokeWidth="4" />}
      {who === 'june' && <path d="M26 26Q51 18 76 27L77 33Q50 28 25 35Z" fill="#a1a378" />}
      <path d="M35 41L44 40M58 40L67 42" stroke="#3c302d" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="40" cy="44" r="1.7" fill="#202c33" /><circle cx="62" cy="44" r="1.7" fill="#202c33" />
      <path d="M50 44L47 53L52 54" fill="none" stroke="#714d40" strokeWidth="1.5" />
      <path d={who === 'tomas' ? 'M42 59Q53 63 63 57' : 'M43 60Q51 62 58 59'} fill="none" stroke="#593c37" strokeWidth="1.7" strokeLinecap="round" />
      {who === 'ada' && <g fill="none" stroke="#bcd5ce" strokeWidth="1.4"><rect x="31" y="38" width="16" height="13" rx="4" /><rect x="55" y="38" width="16" height="13" rx="4" /><path d="M47 42H55" /></g>}
      <path d="M34 73L43 86L50 81L59 86L68 73M50 83V100" fill="none" stroke={color} strokeOpacity=".65" strokeWidth="2" />
      {who === 'tomas' && <path d="M70 80V97M75 83V97M67 91H79" stroke="#d7b99a" strokeWidth="3" />}
      {who === 'june' && <path d="M18 83L30 79L34 95L22 98Z" fill="#c6bd9a" />}
      {who === 'ada' && <path d="M74 83V94M69 88H79" stroke="#dce6d3" strokeWidth="3" />}
      {who === 'vale' && <path d="M69 84L76 81M69 89L76 86" stroke={color} strokeWidth="3" />}
    </> : who === 'mira' ? <>
      <path d="M24 18L77 24L72 84L19 77Z" fill="#c3b498" /><path d="M29 19L24 78M34 36L66 39M33 45L64 48M32 54L53 57" stroke="#786959" strokeWidth="2" />
      <path d="M46 66Q53 57 61 66L68 63L65 69L56 72L49 76L50 70Z" fill="#596d77" />
    </> : <g stroke={color} fill="none"><circle cx="50" cy="50" r="26" opacity=".35" /><path d="M13 50H27L35 36L43 64L50 28L58 67L65 45L72 50H87" strokeWidth="2" /><circle cx="50" cy="50" r="38" strokeDasharray="2 8" opacity=".4" /></g>}
  </svg>;
}
