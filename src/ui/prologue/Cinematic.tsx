// Overlays for the opening sequence: the cold open, the crew pod monitor,
// the entry blackout and the Day 1 card. All of them read the flight
// clock; none of them change the flight physics.

export const COLD = { log1: 0.6, echo1: 3, log2: 8, echo2: 10.5, flash: 12.5, title: 15, titleEnd: 17.4, end: 19 };

const LOG1 = 'FOLD TRANSIT · T+00:41:12 · CRYO 4/4 · NAV: ECHO';
const LOG2 = 'BEACON HANDSHAKE · AUTOMATIC FRAME ACCEPTED';

const typed = (text: string, since: number) => text.slice(0, Math.max(0, Math.floor(since * 42)));

/** Letterbox, telemetry log, subtitles, the white flash and the title card. */
export function ColdOpen({ t, onSkip, reducedMotion = false }: { t: number; onSkip: () => void; reducedMotion?: boolean }) {
  const flash = (t >= COLD.flash && t < COLD.flash + 0.9 ? 1 - (t - COLD.flash) / 0.9 : 0) * (reducedMotion ? 0.2 : 1);
  const title = t >= COLD.title && t < COLD.titleEnd;
  const sub = t >= COLD.echo1 && t < COLD.echo1 + 4.6 ? 'Fold exit in twenty seconds. Nothing for you to do, Navigator.'
    : t >= COLD.echo2 && t < COLD.flash ? '…That isn’t our frame.' : '';
  const bars = t < COLD.end - 0.8 ? 1 : Math.max(0, (COLD.end - t) / 0.8);
  return (
    <div className="cold-open" aria-live="polite">
      <div className="letterbox top" style={{ transform: `scaleY(${bars})` }} />
      <div className="letterbox bottom" style={{ transform: `scaleY(${bars})` }} />
      {t < COLD.flash && (
        <div className="cold-log mono" aria-label="Ship log">
          {t >= COLD.log1 && <div>{typed(LOG1, t - COLD.log1)}</div>}
          {t >= COLD.log2 && <div className="cold-log-warn">{typed(LOG2, t - COLD.log2)}</div>}
        </div>
      )}
      {sub && <p className="cold-sub"><span className="mono">ECHO</span>{sub}</p>}
      {flash > 0 && <div className="cold-flash" style={{ opacity: flash }} />}
      {title && (
        <div className="cold-title" style={{ opacity: Math.min(1, (t - COLD.title) / 0.15, (COLD.titleEnd - t) / 0.5) }}>
          <h1>STRANDED</h1>
        </div>
      )}
      <button className="btn small ghost cold-skip" onClick={onSkip}>Skip intro</button>
    </div>
  );
}

const PODS = [
  { name: 'VALE', base: 54, gain: 30 },
  { name: 'OKOYE', base: 61, gain: 44 },
  { name: 'RHEE', base: 49, gain: 22 },
  { name: 'HALVERSON', base: 57, gain: 36 },
];

/** Four cryo pods. Stress 0..1 raises the rates; it is presentation only. */
export function PodMonitor({ stress, cold }: { stress: number; cold?: boolean }) {
  return (
    <div className="pod-monitor" role="img" aria-label={`Crew cryo pods: four heartbeats${stress > 0.5 ? ', elevated' : ', steady'}`}>
      {PODS.map((p, i) => {
        const bpm = Math.round(p.base + p.gain * stress + (stress > 0.2 ? Math.sin(Date.now() / 900 + i) * 3 * stress : 0));
        return (
          <div key={p.name} className={`pod ${stress > 0.6 ? 'hot' : ''} ${cold ? 'chill' : ''}`}>
            <span className="pod-name">{p.name}</span>
            <svg viewBox="0 0 60 14" aria-hidden="true"><path style={{ animationDuration: `${60 / bpm}s` }} d="M0 8 H20 L23 3 L26 12 L29 6 L31 8 H60" /></svg>
            <span className="pod-bpm mono">{bpm}</span>
          </div>
        );
      })}
    </div>
  );
}

export function Blackout() {
  return (
    <div className="blackout" aria-hidden="true">
      <div className="blackout-noise" />
      <span className="mono blackout-label">SIGNAL LOST</span>
    </div>
  );
}

export function DayOne({ t }: { t: number }) {
  return (
    <div className="day-one" style={{ opacity: Math.min(1, t / 0.8, Math.max(0, (3.2 - t) / 0.8)) }}>
      <span>DAY 1</span>
    </div>
  );
}

/** The fold tunnel, seen through the cabin window, before the misfire. */
export function drawFold(ctx: CanvasRenderingContext2D, w: number, h: number, now: number, t: number) {
  ctx.fillStyle = '#010208';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.47, R = Math.hypot(w, h) * 0.6;
  const fade = Math.min(1, Math.max(0, (t - 1.2) / 2.5));
  const unrest = Math.max(0, (t - 8) / 4.5); // the frame goes wrong
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 220; i++) {
    const seed = Math.sin(i * 91.7) * 43758.5;
    const a = (seed - Math.floor(seed)) * Math.PI * 2 + unrest * 0.04 * Math.sin(now / 300 + i);
    const speed = 0.08 + ((i * 37) % 17) / 60;
    const p = ((now / 1000) * speed * (1 + unrest * 1.5) + i * 0.137) % 1;
    const r0 = R * p * p, r1 = R * Math.min(1, (p + 0.05 + speed * 0.2) ** 2);
    const hue = unrest > 0.3 && i % 7 === 0 ? '255,170,120' : i % 3 ? '150,190,255' : '220,230,255';
    ctx.strokeStyle = `rgba(${hue},${(0.08 + 0.5 * p) * fade})`;
    ctx.lineWidth = 0.6 + 1.8 * p;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.25);
  core.addColorStop(0, `rgba(200,220,255,${0.35 * fade})`);
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  // The cabin window: dark frame, rounded opening, faint reflections on the glass.
  ctx.save();
  const ww = Math.min(w * 0.86, h * 1.5), wh = Math.min(h * 0.72, ww * 0.62);
  const x = cx - ww / 2, y = cy - wh / 2, rr = Math.min(ww, wh) * 0.18;
  ctx.beginPath();
  ctx.rect(-10, -10, w + 20, h + 20);
  ctx.roundRect(x, y, ww, wh, rr);
  ctx.fillStyle = '#05070b';
  ctx.fill('evenodd');
  ctx.lineWidth = Math.max(6, ww * 0.012);
  ctx.strokeStyle = '#1a2028';
  ctx.beginPath(); ctx.roundRect(x, y, ww, wh, rr); ctx.stroke();
  const glare = ctx.createLinearGradient(x, y, x + ww, y + wh);
  glare.addColorStop(0, 'rgba(255,255,255,0.05)'); glare.addColorStop(0.4, 'rgba(255,255,255,0)');
  ctx.fillStyle = glare; ctx.beginPath(); ctx.roundRect(x, y, ww, wh, rr); ctx.fill();
  ctx.restore();
}
