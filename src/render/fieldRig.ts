// The pendulum rig and the solar array at camp, built as small 3D models and
// projected through the camp camera, so their faces and shadows follow the star.
// Scenery only: the pendulum instrument and the power model own their numbers.
import { css, mix, type RGB } from './color';
import type { SurfaceLighting } from './lighting';
import { dirFromAltAz, type Projector } from './projection';

type V = [number, number, number];
/** Eye height above the plain, m; the same as the camp ground uses. */
const EYE = 4;
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

interface Pt { x: number; y: number }
interface Item { depth: number; draw: () => void }

/** Collects the parts of one model, then paints its shadow and the parts from back to front. */
class Model {
  private items: Item[] = []; private shadows: Pt[][] = [];
  readonly sun: V; readonly lit: boolean; readonly night: number;
  constructor(private ctx: CanvasRenderingContext2D, private P: Projector, readonly at: V, private L: SurfaceLighting | undefined, sunAlt: number, private lamp: V | null) {
    this.sun = L ? [...L.sun] as V : [0.4, -0.5, 0.75]; this.lit = this.sun[2] > 0.02; this.night = clamp((-3 - sunAlt) / 6);
  }
  point(p: V): Pt | null { const d = unit([this.at[0] + p[0], this.at[1] + p[1], this.at[2] + p[2] - EYE]); const q = this.P.project(d); return q && q.z > 0.1 ? q : null; }
  depth(p: V) { return Math.hypot(this.at[0] + p[0], this.at[1] + p[1], this.at[2] + p[2] - EYE); }
  /** Pixels per metre at a point. */
  px(p: V) { return this.P.scale / this.depth(p); }
  private toEye(p: V): V { return unit([-this.at[0] - p[0], -this.at[1] - p[1], EYE - this.at[2] - p[2]]); }
  shade(c: RGB, n: V, p: V, gloss = 0): RGB {
    const direct = this.L?.direct ?? 0.8, amb = (this.L?.ambient ?? 0.3) * (1.05 + 0.35 * n[2]) + 0.02, key = this.L?.keyColor ?? [255, 255, 255], k = this.lit ? Math.max(0, dot(n, this.sun)) * direct : 0;
    const eye = this.toEye(p), half = unit(add(eye, this.sun)), shine = this.lit ? gloss * direct * Math.max(0, dot(n, half)) ** 40 : 0;
    let warm = 0; if (this.night && this.lamp) { const to = add(this.lamp, p, -1), d2 = dot(to, to); warm = this.night * Math.max(0, dot(n, unit(to)) * 0.75 + 0.25) / (1 + d2 / 12) * 1.15; }
    return c.map((v, i) => Math.min(255, v * (amb + k * 0.92 * (key[i] / 255)) + 255 * shine + v * warm * [1, 0.74, 0.46][i])) as RGB;
  }
  private cast(pts: V[]) {
    if (!this.lit) return; const s = this.sun, out: Pt[] = [];
    for (const p of pts) { const t = Math.min(p[2] / s[2], 30 / Math.max(0.05, Math.hypot(s[0], s[1]))); const q = this.point([p[0] - s[0] * t, p[1] - s[1] * t, 0]); if (!q) return; out.push(q); }
    let area = 0; out.forEach((q, i) => { const r = out[(i + 1) % out.length]; area += q.x * r.y - r.x * q.y; }); this.shadows.push(area < 0 ? out.reverse() : out); // one winding, so overlaps never cancel
  }
  face(pts: V[], color: RGB, opts: { gloss?: number; normal?: V; shadow?: boolean; edge?: RGB; paint?: (q: Pt[]) => void } = {}) {
    let n = opts.normal ?? unit(cross(add(pts[1], pts[0], -1), add(pts[2], pts[0], -1))); const mid = pts.reduce<V>((a, p) => add(a, p, 1 / pts.length), [0, 0, 0]);
    if (opts.shadow !== false) this.cast(pts);
    if (dot(n, this.toEye(mid)) < 0) { if (opts.normal) return; n = [-n[0], -n[1], -n[2]]; }
    const q = pts.map((p) => this.point(p)); if (q.some((v) => !v)) return; const s = q as Pt[], fill = css(this.shade(color, n, mid, opts.gloss));
    this.items.push({ depth: this.depth(mid), draw: () => { const c = this.ctx; c.beginPath(); s.forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y))); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = opts.edge ? css(this.shade(opts.edge, n, mid)) : fill; c.lineWidth = opts.edge ? Math.max(0.8, this.px(mid) * 0.03) : 0.6; c.stroke(); opts.paint?.(s); } });
  }
  box(center: V, half: V, color: RGB, axes: [V, V, V] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], gloss = 0) {
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const n = axes[a].map((v) => v * s) as V, u = axes[(a + 1) % 3], v = axes[(a + 2) % 3], hu = half[(a + 1) % 3], hv = half[(a + 2) % 3], o = add(center, n, half[a]); this.face([add(add(o, u, -hu), v, -hv), add(add(o, u, hu), v, -hv), add(add(o, u, hu), v, hv), add(add(o, u, -hu), v, hv)], color, { normal: n, gloss }); }
  }
  /** A round bar: three tones across it, worked out from the light. */
  bar(a: V, b: V, r: number, color: RGB, gloss = 0, least = 1) {
    const mid = add(add([0, 0, 0], a, 0.5), b, 0.5), axis = unit(add(b, a, -1)), eye = this.toEye(mid), side = unit(cross(axis, eye)), front = unit(cross(side, axis));
    const A = this.point(a), B = this.point(b); if (!A || !B) return; this.cast([add(a, side, r), add(b, side, r), add(b, side, -r), add(a, side, -r)]); const s0 = this.sun, across = unit(cross(axis, s0)); this.cast([add(a, across, r), add(b, across, r), add(b, across, -r), add(a, across, -r)]);
    const w = Math.max(least, 2 * r * this.px(mid)), S = this.point(add(mid, side, 1)), M = this.point(mid); if (!S || !M) return; const l = Math.hypot(S.x - M.x, S.y - M.y) || 1, ux = (S.x - M.x) / l, uy = (S.y - M.y) / l;
    const tone = (k: number) => css(this.shade(color, unit(add(add([0, 0, 0], side, k), front, Math.sqrt(1 - k * k))), mid, gloss));
    this.items.push({ depth: this.depth(mid), draw: () => { const c = this.ctx, g = c.createLinearGradient(M.x - ux * w / 2, M.y - uy * w / 2, M.x + ux * w / 2, M.y + uy * w / 2); g.addColorStop(0, tone(-0.92)); g.addColorStop(0.5, tone(0)); g.addColorStop(1, tone(0.92)); c.strokeStyle = g; c.lineWidth = w; c.lineCap = 'butt'; c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke(); } });
  }
  ball(p: V, r: number, color: RGB) {
    const c0 = this.point(p); if (!c0) return; const R = Math.max(2, r * this.px(p)), eye = this.toEye(p), right = unit(cross(eye, [0, 0, -1])), up = unit(cross(right, eye));
    this.cast(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2, u = unit(cross(this.sun, [0, 0, 1])), v = unit(cross(u, this.sun)); return add(add(p, u, Math.cos(a) * r), v, Math.sin(a) * r); }));
    const src = this.lit ? this.sun : this.lamp ? unit(add(this.lamp, p, -1)) : up, hx = clamp(dot(src, right), -0.6, 0.6), hy = clamp(dot(src, up), -0.6, 0.6), bright = css(this.shade(mix(color, [255, 244, 214], 0.5), unit(add(src, eye)), p, 0.5)), body = css(this.shade(color, unit(add(eye, src, 0.5)), p)), dark = css(this.shade(mix(color, [30, 18, 6], 0.55), [0, 0, -1], p));
    this.items.push({ depth: this.depth(p), draw: () => { const c = this.ctx, g = c.createRadialGradient(c0.x + hx * R * 0.7, c0.y - hy * R * 0.7, 0, c0.x, c0.y, R * 1.05); g.addColorStop(0, bright); g.addColorStop(0.42, body); g.addColorStop(1, dark); c.fillStyle = g; c.beginPath(); c.arc(c0.x, c0.y, R, 0, Math.PI * 2); c.fill(); } });
  }
  light(p: V, r: number, color: RGB, strength: number) {
    const q = this.point(p); if (!q) return; const R = Math.max(1.2, r * this.px(p)); this.items.push({ depth: this.depth(p) - 1, draw: () => { const c = this.ctx, g = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, R * 6); g.addColorStop(0, css(color, strength)); g.addColorStop(0.25, css(color, strength * 0.28)); g.addColorStop(1, css(color, 0)); c.fillStyle = g; c.beginPath(); c.arc(q.x, q.y, R * 6, 0, Math.PI * 2); c.fill(); c.fillStyle = css(mix(color, [255, 255, 255], 0.6), strength); c.beginPath(); c.arc(q.x, q.y, R, 0, Math.PI * 2); c.fill(); } });
  }
  /** Dark soil pressed up against a foot. */
  contact(p: V, r: number) { const q = this.point([p[0], p[1], 0]), e = this.point(add([p[0], p[1], 0], unit([-this.at[0], -this.at[1], 0]), r)); if (!q || !e) return; const c = this.ctx, R = r * this.px(p), k = Math.max(0.08, Math.hypot(e.x - q.x, e.y - q.y) / R); c.save(); c.translate(q.x, q.y); c.scale(1, k); const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, 'rgba(4,4,6,.6)'); g.addColorStop(1, 'rgba(4,4,6,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill(); c.restore(); }
  paint() {
    if (this.lit && this.shadows.length) { const c = this.ctx; c.fillStyle = `rgba(8,7,10,${0.60 * clamp((this.L?.direct ?? 0.7) * 1.7)})`; c.beginPath(); for (const s of this.shadows) { s.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); } c.fill('nonzero'); c.strokeStyle = c.fillStyle; c.globalAlpha = 0.55; c.lineWidth = Math.max(1, this.px([0, 0, 0]) * 0.05); c.stroke(); c.globalAlpha = 1; }
    this.items.sort((a, b) => b.depth - a.depth).forEach((i) => i.draw());
  }
}

const place = (alt: number, az: number) => { const d = EYE / Math.tan(Math.max(0.02, -alt)), r = dirFromAltAz(0, az); return { d, at: [r[0] * d, r[1] * d, 0] as V, right: [Math.cos(az), -Math.sin(az), 0] as V, away: [Math.sin(az), Math.cos(az), 0] as V }; };

const TIMBER: RGB = [222, 176, 118], STEEL: RGB = [196, 204, 208], IRON: RGB = [92, 102, 108], BRASS: RGB = [232, 178, 84], ORANGE: RGB = [226, 104, 34];

/** The timber A-frame of the pendulum instrument, seen from camp. */
export function drawPendulumRig(ctx: CanvasRenderingContext2D, P: Projector, alt: number, az: number, size: number, sunAlt: number, L?: SurfaceLighting) {
  const { d, at, right, away } = place(alt, az), k = (size * d) / 3.4, turn = 0.5, c = Math.cos(turn), s = Math.sin(turn); // k: metres per unit of the instrument's own drawing
  const u = add([right[0] * c, right[1] * c, 0], away, s), v = add([away[0] * c, away[1] * c, 0], right, -s), q = (x: number, y: number, z: number): V => [(u[0] * x + v[0] * y) * k, (u[1] * x + v[1] * y) * k, z * k];
  const m = new Model(ctx, P, at, L, sunAlt, q(0.62, -0.95, 1.55)), top = 3.25;
  for (const x of [-1, 1]) for (const y of [-1, 1]) m.contact(q(x * 0.95, y * 0.62, 0), 0.28 * k);
  // A slab under the rig, so the bob hangs over something level.
  m.box(q(0, 0, 0.035), [0.50 * k, 0.36 * k, 0.035 * k], [150, 156, 158], [u, v, [0, 0, 1]], 0.15); m.box(q(0, 0, 0.08), [0.24 * k, 0.17 * k, 0.012 * k], IRON, [u, v, [0, 0, 1]]);
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) { const foot = q(x * 0.95, y * 0.62, 0.02), head = q(x * 0.22, y * 0.07, top); m.bar(foot, head, 0.050 * k, TIMBER, 0.05, 1.8); m.box(q(x * 0.95, y * 0.62, 0.03), [0.13 * k, 0.10 * k, 0.03 * k], IRON, [u, v, [0, 0, 1]]);
      m.bar(add(foot, add(head, foot, -1), 0.075), add(foot, add(head, foot, -1), 0.125), 0.058 * k, ORANGE, 0, 2); } // bright bands, so nobody walks into a leg
    const f = 0.34; m.bar(q(x * (0.95 - 0.73 * f), -0.62 + 0.55 * f, top * f), q(x * (0.95 - 0.73 * f), 0.62 - 0.55 * f, top * f), 0.030 * k, TIMBER, 0, 1.2); // braces front to back
    m.bar(q(x * 0.22, -0.10, top - 0.06), q(x * 0.22, 0.10, top - 0.06), 0.065 * k, IRON, 0.3, 2);
  }
  m.bar(q(-0.82, 0.50, 0.58), q(0.24, 0.10, 3.02), 0.016 * k, STEEL, 0.3, 0.8); m.bar(q(0.82, 0.50, 0.58), q(-0.24, 0.10, 3.02), 0.016 * k, STEEL, 0.3, 0.8);
  m.bar(q(-0.40, 0, top + 0.03), q(0.40, 0, top + 0.03), 0.055 * k, STEEL, 0.6, 2.2); m.box(q(0, 0, top + 0.0), [0.10 * k, 0.07 * k, 0.07 * k], IRON, [u, v, [0, 0, 1]], 0.4);
  // At rest. Its motion belongs to the instrument, not to scenery.
  m.bar(q(0, 0, top - 0.05), q(0, 0, 1.06), 0.006 * k, [240, 240, 232], 0, 0.9); m.ball(q(0, 0, 0.92), 0.16 * k, BRASS);
  // The timing box, and a small work lamp for night readings.
  m.contact(q(1.35, -0.35, 0), 0.36 * k); m.box(q(1.35, -0.35, 0.17), [0.20 * k, 0.14 * k, 0.17 * k], [206, 208, 202], [u, v, [0, 0, 1]], 0.1); m.box(q(1.35, -0.35, 0.36), [0.21 * k, 0.15 * k, 0.02 * k], ORANGE, [u, v, [0, 0, 1]]);
  m.paint(); if (m.night) { const b = new Model(ctx, P, at, L, sunAlt, null); b.light(q(0.62, -0.50, 1.36), 0.05 * k, [255, 190, 110], 0.9 * m.night); b.paint(); }
}

/** Two tracking tables. `normal` is the elevation of the panel's face, as the power model sets it. */
export function drawSolarArray(ctx: CanvasRenderingContext2D, P: Projector, alt: number, az: number, size: number, normal: number, dust: number, sunAlt: number, ground: RGB, sky: { zenith: RGB; horizon: RGB } | undefined, glowing: number, L?: SurfaceLighting) {
  const { d, at, right, away } = place(alt, az), k = (size * d) / 2.35, m = new Model(ctx, P, at, L, sunAlt, null), q = (x: number, y: number, z: number): V => [(right[0] * x + away[0] * y) * k, (right[1] * x + away[1] * y) * k, z * k];
  const sunAz = L?.sunAzimuth ?? az + Math.PI, e = clamp(normal, 0, Math.PI / 2), n: V = [Math.cos(e) * Math.sin(sunAz), Math.cos(e) * Math.cos(sunAz), Math.sin(e)], side: V = [Math.cos(sunAz), -Math.sin(sunAz), 0], up = unit(cross(side, n)).map((v, _i, a) => (a[2] < 0 ? -v : v)) as V;
  const W = 1.42, H = 0.82, N = 6, R = 4, frame: RGB = [214, 220, 224], cell: RGB = mix([24, 46, 92], mix(ground, [200, 170, 140], 0.25), clamp(dust) * 0.75);
  for (const x of [-1.75, 1.75]) {
    m.contact(q(x, 0, 0), 0.62 * k); m.box(q(x, 0, 0.09), [0.42 * k, 0.30 * k, 0.09 * k], [140, 138, 132], [right, away, [0, 0, 1]]);
    const hub = q(x, 0, 1.42), back = add(hub, n, -0.10 * k); m.bar(q(x, 0, 0.16), back, 0.075 * k, STEEL, 0.4, 2); m.bar(add(back, side, -W * 0.8 * k), add(back, side, W * 0.8 * k), 0.045 * k, IRON, 0.3, 1.4);
    const on = (a: number, b: number, lift = 0): V => add(add(add(hub, side, a * k), up, b * k), n, lift * k), mid = hub, seen = dot(n, unit([-(at[0] + mid[0]), -(at[1] + mid[1]), EYE - mid[2]])) > 0;
    // Two-sided glass: cells show from either face. Seen from behind, daylight comes through the gaps between them.
    const eye = unit([-(at[0] + mid[0]), -(at[1] + mid[1]), EYE - mid[2]]), face = (seen ? n : [-n[0], -n[1], -n[2]]) as V, through = seen ? 0 : 0.55 * (L?.direct ?? 0.7) * (1 - clamp(dust) * 0.6);
    const lum = Math.max(0.4, (L?.ambient ?? 0.3) + 0.5 * (L?.direct ?? 0.7)), fres = (0.10 + 0.50 * (1 - Math.abs(dot(n, eye))) ** 3) * (1 - clamp(dust) * 0.7) * (sky ? 1 : 0), gap = 0.035;
    m.face([on(-W, -H), on(W, -H), on(W, H), on(-W, H)], frame, { edge: frame, gloss: 0.2, paint: () => {
      if (through) { ctx.fillStyle = css([255, 250, 235], through); ctx.fill(); }
      for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) {
        const a0 = -W + 0.06 + ((2 * W - 0.12) * i) / N, a1 = -W + 0.06 + ((2 * W - 0.12) * (i + 1)) / N - gap, b0 = -H + 0.06 + ((2 * H - 0.12) * j) / R, b1 = -H + 0.06 + ((2 * H - 0.12) * (j + 1)) / R - gap;
        const pts = [on(a0, b0), on(a1, b0), on(a1, b1), on(a0, b1)].map((v) => m.point(v)); if (pts.some((v) => !v)) continue;
        const tone = 0.90 + 0.20 * (((i * 7 + j * 13 + (x > 0 ? 5 : 0)) % 10) / 10), air = sky ? mix(sky.horizon, sky.zenith, 0.35 + (0.5 * j) / R).map((v) => Math.min(255, v / lum)) as RGB : cell;
        const lit = m.shade(mix(cell.map((v) => v * tone * (seen ? 1 : 1.25)) as RGB, air, fres), face, on((a0 + a1) / 2, (b0 + b1) / 2), 0.5 * (1 - clamp(dust)));
        ctx.beginPath(); pts.forEach((v, o) => (o ? ctx.lineTo(v!.x, v!.y) : ctx.moveTo(v!.x, v!.y))); ctx.closePath(); ctx.fillStyle = css(mix(lit, [70, 110, 190], through * 0.35)); ctx.fill();
      }
      if (!seen) { const O = m.point(on(-W * 0.8, 0, -0.1)), Q = m.point(on(W * 0.8, 0, -0.1)); if (O && Q) { ctx.strokeStyle = css(m.shade(IRON, face, mid)); ctx.lineWidth = Math.max(1.4, 0.09 * k * m.px(mid)); ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(Q.x, Q.y); ctx.stroke(); } }
    } });
  }
  // Cable run and the battery box between the tables.
  m.bar(q(-1.4, -0.1, 0.03), q(1.4, -0.1, 0.03), 0.028 * k, [44, 46, 50], 0, 1.2); m.contact(q(0, -0.1, 0), 0.5 * k); m.box(q(0, -0.1, 0.27), [0.30 * k, 0.22 * k, 0.27 * k], [206, 208, 202], [right, away, [0, 0, 1]], 0.1); m.box(q(0, -0.1, 0.56), [0.32 * k, 0.24 * k, 0.025 * k], ORANGE, [right, away, [0, 0, 1]]);
  m.light(q(0.14, -0.33, 0.38), 0.028 * k, [120, 255, 170], 0.35 + 0.45 * glowing); m.paint();
}
