import { useEffect, useState, type ReactNode } from 'react';
import type { LessonId } from './tutorial/lessons';
import { LESSONS } from './tutorial/lessons';

/** A five-minute walk through the whole game for players new to astronomy. */

const TAU = Math.PI * 2;
const W = 400, H = 240;
const STAR = '#ffd27a', HOME = '#e0684f', BLUE = '#6fb7ff', LINE = 'rgba(200,220,240,0.35)', TEXT = '#cbdce7';

function useTime() {
  const [t, setT] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setT(3); return; }
    let id = 0; const t0 = performance.now();
    const tick = (now: number) => { setT((now - t0) / 1000); id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return t;
}

const Bg = () => <g>{Array.from({ length: 40 }, (_, i) => <circle key={i} cx={(i * 97) % W} cy={(i * 53) % H} r={i % 5 ? 0.7 : 1.1} fill="#8fa3b8" opacity={0.5} />)}</g>;
const Label = ({ x, y, children, c = TEXT, a = 'middle' }: { x: number; y: number; children: ReactNode; c?: string; a?: 'start' | 'middle' | 'end' }) =>
  <text x={x} y={y} fill={c} fontSize={11} textAnchor={a} fontFamily="inherit">{children}</text>;

/* ---------- one small animation per page ---------- */

function Where({ t }: { t: number }) {
  const cx = 200, cy = 120, a1 = 55, a2 = 95;
  const p1 = t * 0.5, p2 = t * 0.5 / 2.2;
  const hx = cx + a1 * Math.cos(p1), hy = cy + a1 * 0.6 * Math.sin(p1);
  const bx = cx + a2 * Math.cos(p2 + 2), by = cy + a2 * 0.6 * Math.sin(p2 + 2);
  const pulse = (t % 1.6) / 1.6;
  return <svg viewBox={`0 0 ${W} ${H}`}><Bg />
    <ellipse cx={cx} cy={cy} rx={a1} ry={a1 * 0.6} fill="none" stroke={LINE} />
    <ellipse cx={cx} cy={cy} rx={a2} ry={a2 * 0.6} fill="none" stroke={LINE} />
    <circle cx={cx} cy={cy} r={9} fill={STAR} />
    <circle cx={bx} cy={by} r={4 + pulse * 22} fill="none" stroke={BLUE} opacity={1 - pulse} />
    <circle cx={bx} cy={by} r={6} fill={BLUE} />
    <circle cx={hx} cy={hy} r={5} fill={HOME} />
    <Label x={hx} y={hy - 10} c={HOME}>you</Label><Label x={bx} y={by - 12} c={BLUE}>blue planet · beacon</Label>
  </svg>;
}

function Sheet({ t }: { t: number }) {
  const pts = [[70, 60], [130, 40], [200, 70], [270, 45], [330, 80], [300, 150], [220, 175], [140, 160], [80, 130]];
  const n = Math.min(pts.length, Math.floor(t * 1.5) % (pts.length + 4));
  return <svg viewBox={`0 0 ${W} ${H}`}><Bg />
    {pts.slice(0, Math.max(0, n - 1)).map((p, i) => <line key={i} x1={p[0]} y1={p[1]} x2={pts[i + 1][0]} y2={pts[i + 1][1]} stroke={STAR} strokeOpacity={0.5} />)}
    {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i < n ? 6 : 4} fill={i < n ? STAR : 'none'} stroke={STAR} strokeOpacity={i < n ? 1 : 0.4} />)}
    <Label x={200} y={222}>{n >= pts.length ? 'All 9 measured. ECHO can plan the trip.' : `${n} of 9 measured`}</Label>
  </svg>;
}

function Horizon({ t }: { t: number }) {
  const R = 230, cx = 200, cy = 105 + R, hill = 30 + 12 * Math.sin(t * 0.8);
  const ex = 120, top = cy - Math.sqrt(R * R - (ex - cx) ** 2);
  const ey = top - hill, dx = ex - cx, dy = ey - cy, d2 = dx * dx + dy * dy;
  // tangent point from the eye to the circle, on the far (right) side
  const k = R * R / d2, h = R * Math.sqrt(d2 - R * R) / d2;
  const tx = cx + k * dx - h * dy, ty = cy + k * dy + h * dx;
  const ux = (tx - ex), uy = (ty - ey), L = Math.hypot(ux, uy);
  return <svg viewBox={`0 0 ${W} ${H}`}><Bg />
    <circle cx={cx} cy={cy} r={R} fill="#2a1d16" stroke="#7a5a44" />
    <line x1={ex} y1={ey} x2={ex} y2={top} stroke="#7a5a44" strokeWidth={3} />
    <line x1={ex} y1={ey} x2={380} y2={ey} stroke={LINE} strokeDasharray="4 4" />
    <line x1={ex} y1={ey} x2={ex + ux / L * 290} y2={ey + uy / L * 290} stroke={STAR} />
    <circle cx={tx} cy={ty} r={3} fill={STAR} />
    <circle cx={ex} cy={ey} r={4} fill={TEXT} />
    <Label x={378} y={ey - 6} a="end">level</Label><Label x={tx} y={ty - 10} c={STAR}>horizon</Label>
    <Label x={ex - 8} y={ey + 4} a="end">you</Label>
    <Label x={200} y={228}>Higher hill or smaller planet: bigger dip</Label>
  </svg>;
}

function Pendulum({ t }: { t: number }) {
  const g = [9.8, 4]; const L = 110;
  return <svg viewBox={`0 0 ${W} ${H}`}><Bg />
    {g.map((gg, i) => {
      const x0 = i ? 290 : 110, a = 0.35 * Math.cos(Math.sqrt(gg / 2.4) * t);
      const bx = x0 + L * Math.sin(a), by = 30 + L * Math.cos(a);
      return <g key={i}>
        <line x1={x0 - 30} y1={30} x2={x0 + 30} y2={30} stroke={TEXT} strokeWidth={2} />
        <line x1={x0} y1={30} x2={bx} y2={by} stroke={TEXT} />
        <circle cx={bx} cy={by} r={9} fill={STAR} />
        <Label x={x0} y={190}>{i ? 'weak gravity: slow' : 'strong gravity: fast'}</Label>
      </g>;
    })}
    <Label x={200} y={222}>Same string length, different planets</Label>
  </svg>;
}

function Year({ t }: { t: number }) {
  const cx = 200, cy = 120, r = 45, ring = 105, a = t * 0.45;
  const px = cx + r * Math.cos(a), py = cy + r * 0.62 * Math.sin(a);
  const sx = cx - ring * Math.cos(a), sy = cy - ring * 0.62 * Math.sin(a);
  return <svg viewBox={`0 0 ${W} ${H}`}>
    <ellipse cx={cx} cy={cy} rx={ring} ry={ring * 0.62} fill="none" stroke="rgba(143,163,184,0.25)" strokeWidth={14} />
    {Array.from({ length: 24 }, (_, i) => <circle key={i} cx={cx + ring * Math.cos(i / 24 * TAU)} cy={cy + ring * 0.62 * Math.sin(i / 24 * TAU)} r={1.5} fill="#c8d2ea" />)}
    <ellipse cx={cx} cy={cy} rx={r} ry={r * 0.62} fill="none" stroke={LINE} />
    <line x1={px} y1={py} x2={sx} y2={sy} stroke={STAR} strokeOpacity={0.5} strokeDasharray="3 4" />
    <circle cx={cx} cy={cy} r={8} fill={STAR} /><circle cx={px} cy={py} r={5} fill={HOME} />
    <circle cx={sx} cy={sy} r={6} fill="none" stroke={STAR} strokeWidth={2} />
    <Label x={sx} y={sy - 12} c={STAR}>where you see the star</Label>
    <Label x={200} y={232}>One full lap past the background stars = one year</Label>
  </svg>;
}

function Synodic({ t }: { t: number }) {
  const cx = 200, cy = 120, a1 = 26, a2 = 60, sq = 0.62, RX = 178, RY = 104;
  const w1 = 0.7, w2 = 0.7 / 3.5;
  const at = (tt: number) => {
    const p1 = tt * w1, p2 = tt * w2 + 0.4;
    const h = [cx + a1 * Math.cos(p1), cy + a1 * sq * Math.sin(p1)], b = [cx + a2 * Math.cos(p2), cy + a2 * sq * Math.sin(p2)];
    // extend the you→blue line until it meets the band of background stars
    const dx = b[0] - h[0], dy = b[1] - h[1], ox = h[0] - cx, oy = h[1] - cy;
    const A = dx * dx / (RX * RX) + dy * dy / (RY * RY), B = 2 * (ox * dx / (RX * RX) + oy * dy / (RY * RY)), C = ox * ox / (RX * RX) + oy * oy / (RY * RY) - 1;
    const k = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
    const q = [h[0] + k * dx, h[1] + k * dy];
    return { h, b, q, ang: Math.atan2((q[1] - cy) / RY, (q[0] - cx) / RX), lined: Math.cos(p1 - p2) > 0.99 };
  };
  const now = at(t), prev = at(t - 0.05);
  let dA = now.ang - prev.ang; if (dA > Math.PI) dA -= 2 * Math.PI; if (dA < -Math.PI) dA += 2 * Math.PI;
  const back = dA < 0;
  const trail = Array.from({ length: 48 }, (_, i) => { const a = at(t - i * 0.1), b0 = at(t - i * 0.1 - 0.05); let d = a.ang - b0.ang; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return { q: a.q, back: d < 0 }; });
  return <svg viewBox={`0 0 ${W} ${H}`}>
    <ellipse cx={cx} cy={cy} rx={RX} ry={RY} fill="none" stroke="rgba(143,163,184,0.18)" strokeWidth={14} />
    {Array.from({ length: 30 }, (_, i) => <circle key={i} cx={cx + RX * Math.cos(i / 30 * TAU)} cy={cy + RY * Math.sin(i / 30 * TAU)} r={1.4} fill="#c8d2ea" />)}
    {trail.map((p, i) => <circle key={i} cx={p.q[0]} cy={p.q[1]} r={p.back ? 2.8 : 2.2} fill={p.back ? STAR : BLUE} opacity={(1 - i / 48) * 0.9} />)}
    <ellipse cx={cx} cy={cy} rx={a1} ry={a1 * sq} fill="none" stroke={LINE} />
    <ellipse cx={cx} cy={cy} rx={a2} ry={a2 * sq} fill="none" stroke={LINE} />
    <line x1={now.h[0]} y1={now.h[1]} x2={now.q[0]} y2={now.q[1]} stroke={back ? STAR : TEXT} strokeOpacity={0.7} strokeDasharray="3 4" />
    <circle cx={cx} cy={cy} r={7} fill={STAR} />
    <circle cx={now.h[0]} cy={now.h[1]} r={5} fill={HOME} /><circle cx={now.b[0]} cy={now.b[1]} r={5.5} fill={BLUE} />
    <circle cx={now.q[0]} cy={now.q[1]} r={6} fill="none" stroke={BLUE} strokeWidth={2} />
    {(() => { const far = at(t - 0.4).q, ux = now.q[0] - far[0], uy = now.q[1] - far[1], L = Math.hypot(ux, uy) || 1, nx = (now.q[0] - cx) / RX, ny = (now.q[1] - cy) / RY, nl = Math.hypot(nx, ny);
      const ox = now.q[0] + nx / nl * -20, oy = now.q[1] + ny / nl * -20, dx = ux / L * 14, dy = uy / L * 14;
      return <g stroke={back ? STAR : BLUE} strokeWidth={2.5} fill="none" strokeLinecap="round"><line x1={ox - dx} y1={oy - dy} x2={ox + dx} y2={oy + dy} /><path d={`M ${ox + dx - dx * 0.5 - dy * 0.4} ${oy + dy - dy * 0.5 + dx * 0.4} L ${ox + dx} ${oy + dy} L ${ox + dx - dx * 0.5 + dy * 0.4} ${oy + dy - dy * 0.5 - dx * 0.4}`} /></g>; })()}
    <Label x={200} y={234} c={back ? STAR : TEXT}>{back ? 'You overtake it: it seems to move backwards' : 'Where you see the blue planet, against the stars'}</Label>
  </svg>;
}

function Parallax({ t }: { t: number }) {
  const site = Math.sin(t * 0.9) > 0 ? 0 : 1;
  const sites = [130, 270], px = 200, py = 95, far = 22;
  const hit = (x: number) => x + (px - x) * (200 - far) / (200 - py);
  return <svg viewBox={`0 0 ${W} ${H}`}>
    {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={30 + i * 26} cy={far - 8 + (i % 3) * 5} r={1.4} fill="#c8d2ea" />)}
    {sites.map((x, i) => <line key={x} x1={x} y1={196} x2={hit(x)} y2={far} stroke={i === site ? STAR : LINE} strokeOpacity={i === site ? 0.8 : 1} strokeDasharray="4 4" />)}
    {sites.map((x, i) => <circle key={x} cx={hit(x)} cy={far} r={5} fill={i === site ? BLUE : 'none'} stroke={BLUE} strokeOpacity={i === site ? 1 : 0.5} />)}
    <line x1={hit(sites[1])} y1={far + 12} x2={hit(sites[0])} y2={far + 12} stroke={BLUE} strokeOpacity={0.6} />
    <Label x={200} y={far + 26} c={BLUE}>the shift</Label>
    <circle cx={px} cy={py} r={7} fill={BLUE} /><Label x={px + 12} y={py + 4} c={BLUE} a="start">blue planet</Label>
    <rect x={110} y={200} width={180} height={3} fill="#7a5a44" />
    {sites.map((x, i) => <g key={x}><rect x={x - 8} y={190} width={16} height={9} rx={2} fill={i === site ? STAR : '#55606b'} /><Label x={x} y={220} c={i === site ? STAR : TEXT}>{i ? 'site B' : 'site A'}</Label></g>)}
  </svg>;
}

function Transfer({ t }: { t: number }) {
  const cx = 200, cy = 118, a1 = 48, a2 = 96, T = 6;
  const k = Math.min(1, (t % (T + 2)) / T), E = Math.PI * k;
  const a = (a1 + a2) / 2, c = (a2 - a1) / 2, ry = Math.sqrt(a1 * a2) * 0.62;
  const sx = cx - c + a * Math.cos(E), sy = cy - ry * Math.sin(E);
  const th = Math.PI - 1.1 * (1 - k);
  const bx = cx + a2 * Math.cos(th), by = cy - a2 * 0.62 * Math.sin(th);
  return <svg viewBox={`0 0 ${W} ${H}`}><Bg />
    <ellipse cx={cx} cy={cy} rx={a1} ry={a1 * 0.62} fill="none" stroke={LINE} />
    <ellipse cx={cx} cy={cy} rx={a2} ry={a2 * 0.62} fill="none" stroke={LINE} />
    <path d={`M ${cx + a1} ${cy} A ${a} ${ry} 0 0 0 ${cx - a2} ${cy}`} fill="none" stroke={STAR} strokeDasharray="5 4" />
    <circle cx={cx} cy={cy} r={8} fill={STAR} />
    <circle cx={bx} cy={by} r={6} fill={BLUE} />
    <circle cx={sx} cy={sy} r={4} fill="#fff" />
    <Label x={200} y={228} c={k >= 1 ? STAR : TEXT}>{k >= 1 ? 'You arrive just as the blue planet gets there' : 'Half an ellipse, from your orbit to theirs'}</Label>
  </svg>;
}

type Page = { title: string; body: string[]; Art: (p: { t: number }) => ReactNode; more?: LessonId[] };

export const CRASH_PAGES: Page[] = [
  { title: 'Where you are', Art: Where, body: [
    'You’re stranded on a planet circling an unknown star. The rescue beacon is on the blue planet, farther out.',
    'To fly there you need two answers: when to leave, and how much fuel it takes.'] },
  { title: 'You measure, ECHO calculates', Art: Sheet, body: [
    'Those answers come from nine measurements of this system. You take them with the camp’s instruments.',
    'Each one goes on the Sheet. ECHO, the ship’s computer, works out everything that follows from them.'] },
  { title: 'How big is your planet?', Art: Horizon, more: ['horizon'], body: [
    'Climb a hill and look at the horizon. On a round planet it sits a little below level.',
    'The size of that dip tells you the planet’s radius. People measured Earth this way long before rockets.'] },
  { title: 'How strong is its gravity?', Art: Pendulum, more: ['pendulum', 'mass', 'moon'], body: [
    'A pendulum swings slower where gravity is weaker. Measure the string, time the swings, and you have the gravity.',
    'Size and gravity together give the planet’s mass. Your moon’s orbit is a second way to check it.'] },
  { title: 'How long is a year?', Art: Year, more: ['year'], body: [
    'As your planet circles the star, the star seems to slide past the background stars, a little each night.',
    'Track it. One full lap around the sky is one year.'] },
  { title: 'How far out is the blue planet?', Art: Synodic, more: ['retrograde', 'synodic', 'kepler'], body: [
    'You go round the star faster than the blue planet, so you keep overtaking it. While you pass it, it seems to slide backwards across the sky. Time how long between two of these loops.',
    'From that and your own year, ECHO finds the blue planet’s year. A longer year means a bigger orbit, so now you know how the two orbits compare.'] },
  { title: 'How far in kilometres?', Art: Parallax, more: ['parallax', 'angular'], body: [
    'Comparing orbits isn’t enough. You need one real distance.',
    'Look at the blue planet from two places at once. It shifts a little against the far stars, and that shift gives its distance. Every orbit then gets a real size.'] },
  { title: 'The trip', Art: Transfer, more: ['hohmann', 'deltav'], body: [
    'The cheapest path is half an ellipse that touches both orbits. Leave when the blue planet is the right distance ahead, and you arrive together.',
    'ECHO plans the date and fuel from your Sheet. Better measurements mean a safer flight.'] },
];

export function CrashCourse({ onClose, onFinish, onLesson, finishLabel = 'Done' }: { onClose: () => void; onFinish?: () => void; onLesson?: (id: LessonId) => void; finishLabel?: string }) {
  const [i, setI] = useState(0);
  const t = useTime();
  const p = CRASH_PAGES[i];
  const last = i === CRASH_PAGES.length - 1;
  return <section className="crash" aria-label="Crash course">
    <div className="crash-top"><span className="eyebrow">Crash course · {i + 1} of {CRASH_PAGES.length}</span>
      <div className="crash-dots" aria-hidden>{CRASH_PAGES.map((_, k) => <span key={k} className={k === i ? 'on' : k < i ? 'seen' : ''} />)}</div></div>
    <h2>{p.title}</h2>
    <div className="crash-art"><p.Art t={t} /></div>
    {p.body.map((b) => <p key={b}>{b}</p>)}
    {last && <p className="crash-sum">That’s the whole game: measure, fill the Sheet, launch.</p>}
    {p.more && onLesson && <div className="crash-more"><span className="muted">To learn more:</span>{p.more.map((id) => <button key={id} className="btn link" onClick={() => onLesson(id)}>{LESSONS[id].title} →</button>)}</div>}
    <div className="row between crash-nav">
      <button className="btn" onClick={() => i ? setI(i - 1) : onClose()}>{i ? 'Back' : 'Close'}</button>
      <button className="btn primary" onClick={() => last ? (onFinish ?? onClose)() : setI(i + 1)}>{last ? finishLabel : 'Next'}</button>
    </div>
  </section>;
}
