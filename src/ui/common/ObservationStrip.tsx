import { DAY } from '../../engine/constants';
import './scienceVisual.css';

/** Only kept events appear. Spacing means elapsed time, never interpolation. */
export function ObservationStrip({ entries, label }: { entries: { at:number; label:string }[]; label:string }) {
  const rows=entries.filter(e=>Number.isFinite(e.at)).sort((a,b)=>a.at-b.at).slice(-8);
  if(!rows.length)return null;
  const first=rows[0].at,last=rows.at(-1)!.at,span=Math.max(1,last-first),X=(at:number)=>24+(at-first)/span*552;
  return <figure className="observation-strip"><figcaption>{label} · {rows.length} kept events</figcaption><svg viewBox="0 0 600 40" role="img" aria-label={`${label}. ${rows.map(e=>`Day ${(e.at/DAY+1).toFixed(3)}: ${e.label}`).join('; ')}`}><path d="M24 24H576" stroke="#596d7f" strokeDasharray="2 5"/>{rows.map((r,i)=><g key={`${r.at}:${i}`}><circle cx={X(r.at)} cy="24" r="5" fill="#d1dfdf"/><title>Day {(r.at/DAY+1).toFixed(3)} · {r.label}</title></g>)}</svg><div className="observation-strip-dates"><span>Day {(first/DAY+1).toFixed(2)}</span><span>Day {(last/DAY+1).toFixed(2)}</span></div><span className="faint">Dots are your records; nothing between them was observed here.</span></figure>;
}
