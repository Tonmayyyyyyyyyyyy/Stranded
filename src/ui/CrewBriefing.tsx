import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/store';
import { CREW, type Voice } from '../game/narrativeState';
import { currentWorld } from '../game/sim';
import { presentation } from '../game/accessibility';
import { CanvasView } from './common/CanvasView';
import { CrewPortrait } from './common/CrewPortrait';
import { useTypewriter, beginPlay } from './Intro';

/** What the diagram shows while a line is on screen. */
type Beat = 'home' | 'beacon' | 'straight' | 'ellipse' | 'fly' | 'lead' | 'clock' | 'unknowns' | 'sheet';
const LINES: { who: Voice; text: string; beat: Beat }[] = [
  { who: 'echo', beat: 'home', text: 'Touchdown confirmed. The hull is holding. The fold drive isn’t. It needs parts we don’t carry.' },
  { who: 'vale', beat: 'home', text: 'Where exactly are we, ECHO?' },
  { who: 'echo', beat: 'beacon', text: 'Somewhere no chart covers. But something on the blue planet is transmitting.' },
  { who: 'june', beat: 'beacon', text: 'Transmitting? Out here?' },
  { who: 'echo', beat: 'beacon', text: 'A beacon. Halcyon format, forty years old.' },
  { who: 'ada', beat: 'beacon', text: 'Ei. The Halcyon. The ship that never came home.' },
  { who: 'vale', beat: 'beacon', text: 'Then whatever they left is there. Parts, maybe answers. We go.' },
  { who: 'tomas', beat: 'straight', text: 'Festina lente, Commander. Make haste slowly. Our fuel can’t afford a straight line.' },
  { who: 'echo', beat: 'ellipse', text: 'He’s right. The cheapest path is half an ellipse that touches both orbits: a Hohmann transfer.' },
  { who: 'tomas', beat: 'fly', text: 'One burn to leave, a long coast, one burn to arrive. And the blue planet must reach that point when we do.' },
  { who: 'echo', beat: 'lead', text: 'So we leave only when the blue planet is the right angle ahead of us. Those windows come and go.' },
  { who: 'ada', beat: 'clock', text: 'And the air? The food? I have four sleepers and a navigator to keep alive.' },
  { who: 'vale', beat: 'clock', text: 'Then our window comes before the supplies run out.' },
  { who: 'june', beat: 'unknowns', text: 'But to draw that ellipse we need numbers we don’t have. How big is this world? How strong is its pull? How long is its year? How far is the blue planet?' },
  { who: 'echo', beat: 'unknowns', text: 'Give me those, and I’ll calculate the rest: the masses, the orbits, the window, the burn.' },
  { who: 'vale', beat: 'sheet', text: 'Then that’s the plan. Navigator, this is everything we need. You take the measurements. ECHO works out the rest.' },
  { who: 'vale', beat: 'sheet', text: 'Everyone back in the pods. Four people awake burn through the air in weeks. Navigator, you have the watch.' },
  { who: 'echo', beat: 'sheet', text: 'Start with gravity. Saquibus left his notes at the pendulum.' },
  { who: 'vale', beat: 'sheet', text: 'Poyekhali.' },
];
const ORDER: Beat[] = ['home', 'beacon', 'straight', 'ellipse', 'fly', 'lead', 'clock', 'unknowns', 'sheet'];

/** Leave the briefing: start play and, on the guided first journey, open the Sheet. */
export function finishBriefing() {
  const g = useGame.getState();
  beginPlay();
  // The crew was met in person here; the recorded introductions stay in the Crew screen.
  g.set({ crewWelcome: { ...g.crewWelcome, offered: true } });
  if (useGame.getState().journeyDiscovery) useGame.getState().go('sheet');
}

/** After the opening landing: the crew wakes for the post-landing check and makes the plan. */
export function CrewBriefing() {
  const [step, setStep] = useState<'talk' | 'name' | 'welcome'>('talk');
  const [i, setI] = useState(0);
  const line = LINES[i];
  const tw = useTypewriter(line.text, 60);
  const beatAt = useRef({ beat: line.beat, since: performance.now() });
  useEffect(() => { if (beatAt.current.beat !== line.beat) beatAt.current = { beat: line.beat, since: performance.now() }; }, [line.beat]);
  const inner = !!currentWorld().system.features.inner;
  const next = () => {
    if (!tw.done) return tw.finish();
    if (i < LINES.length - 1) setI(i + 1); else setStep('name');
  };
  if (step !== 'talk') return <div className="screen crew-briefing welcome-screen">{step === 'name' ? <NameStep onDone={() => setStep('welcome')} /> : <DevWelcome />}</div>;
  const name = line.who === 'echo' ? 'ECHO' : CREW[line.who as Exclude<Voice, 'echo'>].name.split(' ')[0];
  return (
    <div className="screen crew-briefing" onClick={next}>
      <CanvasView className="fill-canvas crew-briefing-canvas" role="img" aria-label={`Plan diagram: ${line.beat}`}
        draw={({ ctx, w, h, dpr, now }) => drawPlan(ctx, w, h, dpr, now, beatAt.current.beat, (now - beatAt.current.since) / 1000, inner)} />
      <div className="crew-briefing-top">
        <span className="meter-label">After touchdown · the crew wakes for the post-landing check</span>
        <button className="btn small ghost" onClick={(e) => { e.stopPropagation(); setStep('name'); }}>Skip</button>
      </div>
      <div className="crew-briefing-line panel" role="dialog" aria-live="polite" aria-label="Crew conversation">
        <CrewPortrait who={line.who} size={64} />
        <div className="crew-briefing-words">
          <div className="crew-briefing-name">{name}</div>
          <p><span aria-hidden="true" className="message-size">{line.text}</span><span>{tw.shown}</span></p>
          <div className="row between">
            <span className="faint">{i + 1} / {LINES.length}</span>
            <button className="btn primary small" onClick={(e) => { e.stopPropagation(); next(); }}>{i < LINES.length - 1 ? 'Next' : 'Step outside'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- The animated plan ----

const ease = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

function drawPlan(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, now: number, beat: Beat, bt: number, inner: boolean) {
  const still = presentation.reducedMotion;
  const t = still ? 0 : now / 1000;
  const reach = ORDER.indexOf(beat);
  const has = (b: Beat) => reach >= ORDER.indexOf(b);
  ctx.fillStyle = '#04070f'; ctx.fillRect(0, 0, w, h);
  // A few fixed background stars.
  for (let k = 0; k < 140; k++) {
    const a = Math.sin(k * 12.9898) * 43758.5453, b = Math.sin(k * 78.233) * 12345.678;
    ctx.fillStyle = `rgba(200,215,240,${0.15 + 0.35 * ((k * 37) % 10) / 10})`;
    ctx.fillRect((a - Math.floor(a)) * w, (b - Math.floor(b)) * h * 0.72, dpr, dpr);
  }
  const panelTop = h * 0.66; // keep the diagram above the dialogue box
  const cx = w / 2, cy = Math.min(h * 0.36, panelTop / 2 + 10 * dpr), m = Math.min(w * 0.9, panelTop * 0.92) / 2;
  const rIn = m * 0.45, rOut = m * 0.86;
  const r1 = inner ? rOut : rIn, r2 = inner ? rIn : rOut; // our orbit, the blue planet's orbit
  const font = (px: number, weight = 600) => `${weight} ${px * dpr}px Inter, sans-serif`;
  const label = (text: string, x: number, y: number, color = '#c9d6e6', px = 12, align: CanvasTextAlign = 'center') => {
    ctx.font = font(px); ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(text, x, y);
  };
  const fadeOutForSheet = beat === 'sheet' ? 1 - ease(bt / 0.9) : 1;
  ctx.globalAlpha = fadeOutForSheet;

  // Star.
  const sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, m * 0.16);
  sg.addColorStop(0, '#fff6e0'); sg.addColorStop(0.25, '#ffd58a'); sg.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(cx, cy, m * 0.16, 0, Math.PI * 2); ctx.fill();
  // Orbits.
  ctx.lineWidth = dpr; ctx.strokeStyle = 'rgba(160,190,230,.35)';
  ctx.beginPath(); ctx.arc(cx, cy, r1, 0, Math.PI * 2); ctx.stroke();
  const showBlue = has('beacon') ? ease(beat === 'beacon' ? bt / 0.8 : 1) : 0;
  if (showBlue > 0) { ctx.globalAlpha = fadeOutForSheet * showBlue; ctx.beginPath(); ctx.arc(cx, cy, r2, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = fadeOutForSheet; }

  // Geometry of the transfer: depart at angle phi0 from our orbit, arrive opposite on theirs.
  const phi0 = Math.PI * 0.85;
  const a = (r1 + r2) / 2, e = Math.abs(r2 - r1) / (r1 + r2);
  const T = 4; // seconds for the flight in the animation
  const lead = Math.PI * (1 - Math.pow((r1 + r2) / (2 * r2), 1.5)); // Hohmann phase angle (target ahead when > 0)
  const w2 = (Math.PI - lead) / T, w1 = w2 * Math.pow(r2 / r1, 1.5);
  const ellipsePoint = (nu: number) => { // nu from 0 (departure) to pi (arrival)
    const r = inner ? a * (1 - e * e) / (1 - e * Math.cos(nu)) : a * (1 - e * e) / (1 + e * Math.cos(nu));
    return [cx + r * Math.cos(phi0 + nu), cy - r * Math.sin(phi0 + nu)] as const;
  };
  const flying = beat === 'fly';
  const cycle = flying && !still ? (bt % (T + 1.2)) : 0;
  const prog = flying ? Math.min(1, cycle / T) : 0;
  // Planet positions: during 'fly' they move with the ship; otherwise they sit at departure geometry
  // (blue planet ahead by the lead angle) or drift slowly before that.
  const preDrift = has('ellipse') ? 0 : t * 0.08;
  const our = phi0 + (flying ? w1 * prog * T : 0) + preDrift;
  const blue = phi0 + lead + (flying ? w2 * prog * T : 0) + preDrift * Math.pow(r1 / r2, 1.5);
  const P1 = [cx + r1 * Math.cos(our), cy - r1 * Math.sin(our)] as const;
  const P2 = [cx + r2 * Math.cos(blue), cy - r2 * Math.sin(blue)] as const;

  // Straight line (rejected).
  if (beat === 'straight') {
    const k = ease(bt / 0.8);
    ctx.setLineDash([6 * dpr, 6 * dpr]); ctx.strokeStyle = 'rgba(255,140,110,.85)'; ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath(); ctx.moveTo(P1[0], P1[1]); ctx.lineTo(P1[0] + (P2[0] - P1[0]) * k, P1[1] + (P2[1] - P1[1]) * k); ctx.stroke(); ctx.setLineDash([]);
    if (bt > 0.9) {
      const mx = (P1[0] + P2[0]) / 2, my = (P1[1] + P2[1]) / 2, s = 9 * dpr;
      ctx.strokeStyle = '#ff7a66'; ctx.lineWidth = 2.5 * dpr;
      ctx.beginPath(); ctx.moveTo(mx - s, my - s); ctx.lineTo(mx + s, my + s); ctx.moveTo(mx + s, my - s); ctx.lineTo(mx - s, my + s); ctx.stroke();
      const dx = P2[0] - P1[0], dy = P2[1] - P1[1], len = Math.hypot(dx, dy) || 1;
      label('too much fuel', mx + (dy / len) * 52 * dpr, my - (dx / len) * 52 * dpr, '#ffb3a6');
    }
  }
  // Transfer ellipse.
  if (has('ellipse') && beat !== 'straight') {
    const k = beat === 'ellipse' ? ease(bt / 1.6) : 1;
    ctx.strokeStyle = 'rgba(255,196,107,.9)'; ctx.lineWidth = 2 * dpr; ctx.beginPath();
    for (let s = 0; s <= 64 * k; s++) { const [x, y] = ellipsePoint(Math.PI * s / 64); if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    if (beat === 'ellipse' && bt > 1.2) label('Hohmann transfer', ...ellipsePoint(Math.PI / 2), '#ffd79a', 13);
  }
  // Lead angle at departure.
  if (beat === 'lead' && lead > 0.02) {
    const k = ease(bt / 1);
    ctx.strokeStyle = 'rgba(120,220,170,.9)'; ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(P1[0], P1[1]); ctx.moveTo(cx, cy); ctx.lineTo(P2[0], P2[1]); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, m * 0.3, -phi0, -(phi0 + lead * k), true); ctx.stroke();
    label('the right angle ahead', cx + m * 0.62 * Math.cos(phi0 + lead / 2), cy - m * 0.62 * Math.sin(phi0 + lead / 2), '#9ff0c6');
  }
  // Ship on the transfer.
  if (flying) {
    const [x, y] = ellipsePoint(Math.PI * prog);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 3.2 * dpr, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(x, y, 0, x, y, 12 * dpr); g.addColorStop(0, 'rgba(255,210,150,.7)'); g.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 12 * dpr, y - 12 * dpr, 24 * dpr, 24 * dpr);
    if (prog >= 1) label('we meet it here', x, y - 14 * dpr, '#ffd79a');
  }
  // Our world, with the camp.
  ctx.fillStyle = '#c99a6b'; ctx.beginPath(); ctx.arc(P1[0], P1[1], 7 * dpr, 0, Math.PI * 2); ctx.fill();
  if (beat === 'home' || beat === 'beacon' || beat === 'unknowns') label('our world · camp', P1[0], P1[1] + 22 * dpr, '#e2c9a8');
  // The blue planet and its beacon.
  if (showBlue > 0) {
    ctx.globalAlpha = fadeOutForSheet * showBlue;
    ctx.fillStyle = '#6cc4ff'; ctx.beginPath(); ctx.arc(P2[0], P2[1], 8 * dpr, 0, Math.PI * 2); ctx.fill();
    if (beat === 'beacon' && !still) for (let k = 0; k < 3; k++) {
      const p = ((t * 0.8 + k / 3) % 1);
      ctx.strokeStyle = `rgba(140,210,255,${0.7 * (1 - p)})`; ctx.lineWidth = 1.5 * dpr;
      ctx.beginPath(); ctx.arc(P2[0], P2[1], 10 * dpr + p * 40 * dpr, 0, Math.PI * 2); ctx.stroke();
    }
    if (beat === 'beacon') label('beacon · Halcyon', P2[0], P2[1] - 24 * dpr, '#a8dcff');
    ctx.globalAlpha = fadeOutForSheet;
  }
  // Supplies against the next windows.
  if (beat === 'clock') {
    const k = ease(bt / 0.8), bw = Math.min(w * 0.7, 420 * dpr), bx = cx - bw / 2, by = cy + m + 18 * dpr;
    ctx.globalAlpha = fadeOutForSheet * k;
    ctx.fillStyle = 'rgba(120,220,170,.25)'; ctx.fillRect(bx, by, bw, 6 * dpr);
    ctx.fillStyle = '#ff7a66'; ctx.fillRect(bx + bw * 0.82, by - 6 * dpr, 2 * dpr, 18 * dpr);
    label('supplies run out', bx + bw * 0.82, by - 10 * dpr, '#ffb3a6', 11);
    for (const f of [0.18, 0.55, 0.92]) { ctx.fillStyle = '#ffd79a'; ctx.beginPath(); ctx.arc(bx + bw * f, by + 3 * dpr, 4 * dpr, 0, Math.PI * 2); ctx.fill(); }
    label('launch windows', bx + bw * 0.36, by + 22 * dpr, '#ffd79a', 11);
    ctx.globalAlpha = fadeOutForSheet;
  }
  // What we don't know yet.
  if (beat === 'unknowns') {
    const items: [string, number, number][] = [
      ['size? gravity?', P1[0], P1[1] - 16 * dpr],
      ['year?', cx + r1 * Math.cos(phi0 + 1.6), cy - r1 * Math.sin(phi0 + 1.6) - 8 * dpr],
      ['distance?', (P1[0] + P2[0]) / 2, (P1[1] + P2[1]) / 2],
      ['how heavy?', cx, cy + m * 0.22],
    ];
    items.forEach(([text, x, y], n) => { if (bt > n * 0.45) label(text, x, y, '#ffd79a', 13); });
  }
  ctx.globalAlpha = 1;

  // The Sheet: the constellation of numbers we need.
  if (beat === 'sheet') {
    const k = ease((bt - 0.5) / 1);
    if (k > 0) {
      ctx.globalAlpha = k;
      const top = cy - m * 0.55, gap = Math.min(w * 0.85, 560 * dpr) / 8, left = cx - gap * 4;
      const tops = ['g', 'R', 'P', 'S', 't', 'd', 'α', 'θ', 'P'];
      const mids: [number, number][] = [[0.6, 0.38], [2.4, 0.5], [4, 0.62], [5.6, 0.5], [7.3, 0.4]];
      const launch = [cx, top + m * 1.1] as const;
      ctx.strokeStyle = 'rgba(140,200,255,.35)'; ctx.lineWidth = dpr;
      mids.forEach(([mx, my], n) => {
        const x = left + mx * gap, y = top + my * m * 1.3;
        for (const j of [Math.floor(mx), Math.ceil(mx)]) { ctx.beginPath(); ctx.moveTo(left + j * gap, top); ctx.lineTo(x, y); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(255,196,107,.4)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(launch[0], launch[1]); ctx.stroke(); ctx.strokeStyle = 'rgba(140,200,255,.35)';
        ctx.fillStyle = 'rgba(190,205,230,.7)'; ctx.beginPath(); ctx.arc(x, y, 4 * dpr, 0, Math.PI * 2); ctx.fill();
        if (n === 2) label('ECHO calculates', x, y + 20 * dpr, '#c9d6e6', 12);
      });
      tops.forEach((sym, n) => { const x = left + n * gap; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, top, 5 * dpr, 0, Math.PI * 2); ctx.fill(); label(sym, x, top - 12 * dpr, '#e8eefc', 13); });
      label('you measure', cx, top - 32 * dpr, '#ffd79a', 13);
      ctx.fillStyle = '#ffc46b'; ctx.beginPath(); ctx.arc(launch[0], launch[1], 7 * dpr, 0, Math.PI * 2); ctx.fill();
      label('LAUNCH', launch[0], launch[1] + 24 * dpr, '#ffc46b', 13);
      ctx.globalAlpha = 1;
    }
  }
}

// ---- Name, then a note from the developers ----

function NameStep({ onDone }: { onDone: () => void }) {
  const [v, setV] = useState(useGame.getState().navigatorName);
  const save = (name: string) => { useGame.setState({ navigatorName: name.trim().slice(0, 32) }); onDone(); };
  return <form className="panel welcome-card" onSubmit={(e) => { e.preventDefault(); save(v); }}>
    <span className="eyebrow">Navigator</span>
    <h2>What should the crew call you?</h2>
    <input className="input" autoFocus maxLength={32} value={v} placeholder="Your name" aria-label="Your name" onChange={(e) => setV(e.target.value)} />
    <div className="row between"><button type="button" className="btn ghost" onClick={() => save('')}>Skip</button><button type="submit" className="btn primary" disabled={!v.trim()}>Continue</button></div>
  </form>;
}

function DevWelcome() {
  const name = useGame((s) => s.navigatorName.trim()) || 'Navigator';
  const start = (crash: boolean) => { finishBriefing(); if (crash) useGame.setState({ schoolOpen: { crash: true } }); };
  return <section className="panel welcome-card welcome-letter" aria-label="A note from the developers">
    <span className="eyebrow">A note from the developers</span>
    <h2>Hi {name},</h2>
    <p>Welcome aboard. We’re really glad you’re here.</p>
    <p>We made this game to celebrate one of the most amazing things people have ever done: going from sticks and stones to space. Long ago someone measured the size of the Earth with nothing but a stick and its shadow. Centuries later we were landing rovers on Mars. In this game you get to walk that same road yourself, one measurement at a time.</p>
    <p>Knowing a bit of astronomy will make the journey smoother. But if you’re completely new to it, don’t worry, we’ve got you covered. The crash course shows how everything works in a few minutes, in plain words.</p>
    <p>Take your time, get things wrong, try again. That’s how every one of those discoveries happened too.</p>
    <p>Have fun out there.</p>
    <p className="welcome-sign">— Tonmay &amp; Mahir</p>
    <div className="row welcome-actions"><button className="btn" onClick={() => start(true)}>Take the crash course first</button><button className="btn primary" autoFocus onClick={() => start(false)}>Start the mission</button></div>
  </section>;
}
