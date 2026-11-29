import { useId } from 'react';
/** An illustrated orbital horizon. The photograph view uses the actual arrival sky. */
export function HomeSky() {
  const id=useId().replace(/:/g,'');
  return <svg className="homecoming-sky" viewBox="0 0 800 270" role="img" aria-label="Illustrated Earth horizon, thin blue atmosphere and sunlit cloud systems">
    <defs>
      <linearGradient id={`${id}-space`} x2="0" y2="1"><stop stopColor="#060d1c"/><stop offset="1" stopColor="#152e49"/></linearGradient>
      <linearGradient id={`${id}-ocean`} x1=".2" y1="0" x2=".7" y2="1"><stop stopColor="#32708b"/><stop offset=".45" stopColor="#184362"/><stop offset="1" stopColor="#081b37"/></linearGradient>
      <linearGradient id={`${id}-shade`}><stop stopColor="#122a43" stopOpacity="0"/><stop offset=".55" stopColor="#061126" stopOpacity=".1"/><stop offset="1" stopColor="#020813" stopOpacity=".87"/></linearGradient>
      <radialGradient id={`${id}-sun`}><stop stopColor="#b0d7d9" stopOpacity=".3"/><stop offset="1" stopColor="#87c4da" stopOpacity="0"/></radialGradient>
      <clipPath id={`${id}-disc`}><circle cx="370" cy="824" r="738"/></clipPath>
    </defs>
    <path d="M0 0H800V270H0Z" fill={`url(#${id}-space)`}/>
    {[[57,42],[141,18],[213,53],[330,29],[465,53],[537,16],[692,41],[753,19],[612,73]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i%3===0?1.1:.65} fill="#c2d2de" opacity={.25+i%4*.13}/>)}
    <ellipse cx="184" cy="96" rx="250" ry="140" fill={`url(#${id}-sun)`}/>
    <circle cx="370" cy="824" r="742" fill="none" stroke="#7db6d0" strokeOpacity=".22" strokeWidth="5"/>
    <circle cx="370" cy="824" r="739" fill={`url(#${id}-ocean)`} stroke="#b3dae4" strokeWidth="2"/>
    <g clipPath={`url(#${id}-disc)`}>
      <path d="M77 164L132 147L177 149L195 158L233 159L260 178L274 205L251 215L239 235L211 243L183 268L123 273L100 240L67 221Z" fill="#416c66" opacity=".9"/>
      <path d="M109 169L159 157L188 170L220 173L238 192L210 201L195 230L162 240L139 227L114 219Z" fill="#8a8971" opacity=".34"/>
      <path d="M244 224L265 215L286 224L294 252L310 267L293 283L264 268Z" fill="#628378" opacity=".66"/>
      <g fill="none" stroke="#d4e4df" strokeLinecap="round">
        <path d="M-30 183Q74 116 219 111T504 116Q604 126 730 154" strokeWidth="3" opacity=".5"/>
        <path d="M-20 207Q70 162 162 158T302 144Q398 119 476 143T612 168" strokeWidth="7" opacity=".5"/>
        <path d="M-18 216Q94 170 155 174Q203 180 225 168M252 161Q314 143 380 146" strokeWidth="3" opacity=".75"/>
        <path d="M340 206Q406 153 483 182Q551 207 489 240Q438 258 416 228Q400 205 441 197Q472 191 478 208Q481 219 458 223" strokeWidth="9" opacity=".68"/>
        <path d="M328 214Q412 162 476 186Q535 209 486 235Q450 250 425 232" strokeWidth="3" opacity=".8"/>
        <path d="M598 212Q649 167 738 194T844 230M548 262Q643 224 724 250" strokeWidth="12" opacity=".4"/>
        <path d="M-10 262Q91 218 159 246T248 270" strokeWidth="8" opacity=".63"/>
      </g>
      <path d="M0 0H800V270H0Z" fill={`url(#${id}-shade)`}/>
    </g>
    <path d="M0 0H800V270H0Z" fill="none" stroke="#9ab6c4" strokeOpacity=".3"/>
  </svg>;
}
