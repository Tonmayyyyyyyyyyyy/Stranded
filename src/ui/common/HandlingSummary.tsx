import { useGame } from '../../game/store';
export function HandlingSummary({kind}:{kind?:string}) {
 const medals=useGame(s=>s.memories.medals).filter(m=>!kind||m.kind===kind).slice(-3);
 if(!medals.length)return null;
 return <details className="handling-summary panel panel-pad"><summary>Latest handling record · {medals.at(-1)!.tier} {medals.at(-1)!.kind}</summary><p className="faint">Physical handling, separate from navigation accuracy. Records and comparable personal bests are kept in your Journal; repeats add no campaign points.</p>{medals.map(m=><div className="activity-record" key={m.id}><b>{m.tier} · {m.kind} · {m.assisted?'with assistance':'manual'}</b><p>{m.detail}</p><p className="faint">Next time: {m.next}</p></div>)}</details>;
}
