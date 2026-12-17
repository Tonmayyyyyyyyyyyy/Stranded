// The waking cabin for devices without 3D: the pods as one picture with the light
// moving over it, then the window with the planet sliding past.
import still from '../../assets/cabin/pods-still.webp';
import { DARK, wrap, type WakeState } from '../../game/wakeCabin';

let pods: HTMLImageElement | null = null;
const clamp = (x: number) => Math.max(0, Math.min(1, x));

export function drawWake2D(ctx: CanvasRenderingContext2D, w: number, h: number, now: number, s: WakeState, planet: [string, string, string], stars: { x: number; y: number; b: number }[]) {
  ctx.fillStyle = '#020305'; ctx.fillRect(0, 0, w, h);
  const u = wrap(s.turn), light = clamp((1.45 - Math.abs(u)) / 0.8);
  if (s.phase === 'dark') {
    if (!pods) { pods = new Image(); pods.src = still; }
    if (!pods.complete || !pods.naturalWidth) return;
    const back = clamp((s.t - DARK.back) / 3.6), k = back * back * (3 - 2 * back), fit = Math.max(w / 1280, h / 720), z = fit * (1.7 - 0.7 * k), cx = w / h < 1.15 ? 330 + 560 * k : 400 + 240 * k;
    const x0 = Math.min(0, Math.max(w - 1280 * z, w / 2 - cx * z)), y0 = Math.min(0, Math.max(h - 720 * z, h / 2 - 350 * z));
    ctx.drawImage(pods, x0, y0, 1280 * z, 720 * z);
    const at = x0 + (640 + u * 620) * z, g = ctx.createLinearGradient(at - 420 * z, 0, at + 420 * z, 0), d = (a: number) => `rgba(2,3,6,${a})`;
    g.addColorStop(0, d(0.78)); g.addColorStop(0.5, d(0.78 * (1 - light))); g.addColorStop(1, d(0.78)); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (s.t < DARK.lamp) { ctx.fillStyle = 'rgba(2,3,6,.72)'; ctx.fillRect(x0 + 230 * z, 0, 205 * z, h); }
    const fade = clamp((s.t - 0.5) / 1.6) * (1 - clamp((s.t - DARK.cut + 0.55) / 0.5)); ctx.fillStyle = `rgba(0,0,0,${1 - fade})`; ctx.fillRect(0, 0, w, h);
    return;
  }
  const ww = Math.min(w * 0.82, h), wh = ww * 0.58, x = (w - ww) / 2, y = h * 0.43 - wh / 2, c = ww * 0.11;
  const frame = (e: number) => { ctx.beginPath(); const a = x - e, b = y - e, r = x + ww + e, q = y + wh + e; ctx.moveTo(a + c, b); ctx.lineTo(r - c, b); ctx.lineTo(r, b + c); ctx.lineTo(r, q - c); ctx.lineTo(r - c, q); ctx.lineTo(a + c, q); ctx.lineTo(a, q - c); ctx.lineTo(a, b + c); ctx.closePath(); };
  const room = ctx.createRadialGradient(w / 2 - u * w * 0.4, h * 0.5, 0, w / 2, h / 2, Math.max(w, h) * 0.7); room.addColorStop(0, `rgba(${40 + 70 * light},${38 + 55 * light},${42 + 36 * light},1)`); room.addColorStop(1, '#08090c'); ctx.fillStyle = room; ctx.fillRect(0, 0, w, h);
  frame(ww * 0.05); ctx.fillStyle = '#15181d'; ctx.fill(); frame(ww * 0.018); ctx.fillStyle = '#4b525b'; ctx.fill();
  ctx.save(); frame(0); ctx.clip(); ctx.fillStyle = '#010206'; ctx.fillRect(x, y, ww, wh);
  ctx.fillStyle = '#fff'; for (const q of stars) { const sx = (((q.x - u / (2 * Math.PI)) % 1) + 1) % 1; ctx.globalAlpha = q.b * 0.8; ctx.fillRect(x + sx * ww, y + q.y * wh, 1.6, 1.6); } ctx.globalAlpha = 1;
  const R = ww * 1.25, px = x + ww / 2 - Math.sin(u) * ww * 1.9, py = y + wh * 0.5 + R * 0.72; // a disc far wider than the window
  if (Math.cos(u) > -0.1) { const g = ctx.createRadialGradient(px - R * 0.3, py - R * 0.45, R * 0.1, px, py, R); g.addColorStop(0, planet[0]); g.addColorStop(0.75, planet[1]); g.addColorStop(1, planet[2]); ctx.fillStyle = 'rgba(120,184,255,.28)'; ctx.beginPath(); ctx.arc(px, py, R * 1.025, 0, 7); ctx.fill(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, R, 0, 7); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = '#ffb45a'; ctx.fillRect(w / 2 - 1, y - ww * 0.035, 2, ww * 0.02); ctx.fillRect(w / 2 - 1, y + wh + ww * 0.015, 2, ww * 0.02);
  const red = ctx.createLinearGradient(0, 0, w * 0.5, 0); red.addColorStop(0, `rgba(255,40,30,${0.16 + 0.05 * Math.cos(now / 312)})`); red.addColorStop(1, 'rgba(255,40,30,0)'); ctx.fillStyle = red; ctx.fillRect(0, 0, w * 0.5, h);
}
