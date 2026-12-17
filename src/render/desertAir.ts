// The air of a dry, dusty world: sunlight scattered by thin gas and by fine sand.
// One model, written twice: in GLSL for the sky texture, and here for the few
// colours the land and the stations need. Scenery only. Where the stars are, and
// when they come out, is decided elsewhere and does not depend on this.
import { DEG } from '../engine/constants';
import type { RGB } from './color';

type V = [number, number, number];
const RG = 6371, RT = 6451, HR = 8, HD = 2.4; // km
const GAS: V = [5.8e-3 * 0.95, 13.5e-3 * 0.95, 33.1e-3 * 0.95];
const DUST: V = [0.0350, 0.0240, 0.0150], DUST_EXT: V = [0.0362, 0.0345, 0.0345]; // sand takes out blue
const OZONE: V = [0.65e-3 * 1.5, 1.88e-3 * 1.5, 0.085e-3 * 1.5];
const SUN = 20;
const list = (v: V) => `vec3(${v.map((x) => x.toFixed(6)).join(',')})`;

/** 0 in the evening, 1 in the morning. Night settles the dust, so mornings are cold and clear: the painter sets this before it draws. */
let morning = 0;
export const setMorning = (m: number) => { morning = Math.round(Math.max(0, Math.min(1, m)) * 50) / 50; };
export const getMorning = () => morning;

/** Eye adaptation: how much the view brightens as the star goes down. */
const EYE_KEYS: [number, number][] = [[-90, 1.75], [-2, 1.75], [0, 1.45], [4, 0.95], [12, 0.74], [35, 0.60], [90, 0.55]];
export function exposure(alt: number) { for (let i = 1; i < EYE_KEYS.length; i++) { const [a, x] = EYE_KEYS[i - 1], [b, y] = EYE_KEYS[i]; if (alt <= b) return Math.exp(Math.log(x) + (Math.log(y) - Math.log(x)) * Math.max(0, (alt - a) / (b - a))); } return 0.55; }
export const toneMap = (x: number) => Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));

export const AIR_LUT = /* glsl */ `#version 300 es
precision highp float; out vec4 outC; uniform float uAlt, uDawn; uniform vec3 uStar;
const float PI = 3.14159265, RG = ${RG}., RT = ${RT}.; const vec3 bR = ${list(GAS)}, bD = ${list(DUST)}, eD = ${list(DUST_EXT)}, eO = ${list(OZONE)};
float hit(vec3 o, vec3 d, float R){ float b = dot(o,d), c = dot(o,o)-R*R, q = b*b-c; return q < 0. ? -1. : -b+sqrt(q); }
vec3 dens(float h){ return vec3(exp(-h/${HR}.), exp(-h/${HD}), max(0., 1.-abs(h-25.)/15.)); }
vec3 ext(vec3 od){ return bR*od.x + eD*od.y + eO*od.z; }
void main(){ vec2 uv = gl_FragCoord.xy/vec2(256.,128.); float az = uv.x*PI, el = uv.y*uv.y*PI*.5, lowest = max(uAlt, -.030); vec3 d = vec3(cos(el)*cos(az), sin(el)+.0015, cos(el)*sin(az)), s = vec3(cos(lowest), sin(lowest), 0.); d = normalize(d);
  vec3 o = vec3(0., RG+.3, 0.); float L = hit(o,d,RT); vec3 od = vec3(0.), gas = vec3(0.), dust = vec3(0.), soft = vec3(0.); float t0 = 0.;
  for (int i=0;i<40;i++){ float t1 = L*pow((float(i)+1.)/40., 1.8), ds = t1-t0; vec3 p = o+d*(t0+t1)*.5; t0 = t1; float h = length(p)-RG; vec3 q = dens(h)*ds; vec3 here = od+q*.5; od += q;
    float b = dot(p,s), c = dot(p,p), miss = sqrt(max(0.,c-b*b)); float lit = b > 0. ? 1. : smoothstep(RG-3., RG+7., miss), glow = b > 0. ? 1. : smoothstep(RG-75., RG+14., miss); // the world's own shadow, with a soft edge
    float Ls = hit(p,s,RT)/12.; vec3 ol = vec3(0.); for (int j=0;j<12;j++) ol += dens(max(0.,length(p+s*(float(j)+.5)*Ls)-RG))*Ls;
    vec3 T = exp(-ext(here+ol))*lit; gas += T*q.x; dust += T*q.y; soft += exp(-ext(here*.5+min(ol,vec3(90.,40.,160.))*.35))*glow*(bR*q.x+bD*q.y); } // light that bounced more than once
  float mu = dot(d,s), pR = 3./(16.*PI)*(1.+mu*mu), g = .76, p1 = (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*mu,1.5)), p2 = (1.-.04)/(4.*PI*pow(1.04+.4*mu,1.5));
  vec3 c = ${SUN}.*uStar*(gas*bR*pR + dust*bD*(.72*p1+.28*p2) + soft*.052);
  // Low star: deeper colour near the horizon, cleaner blue overhead.
  float deg = uAlt*57.2958, low = smoothstep(16., 1., deg), toward = .5+.5*cos(az), flat_ = exp(-el*3.2); float l = dot(c, vec3(.3,.5,.2)); c = max(mix(vec3(l), c, 1.+mix(.22,-.42,uDawn)*low), 0.);
  c *= mix(vec3(1.), mix(vec3(.66,.78,1.10), mix(vec3(1.14,.70,.74), vec3(1.26,.60,.40), toward), flat_), low);
  float line = exp(-el*9.)*pow(toward, 1.5); c *= mix(vec3(1.), mix(vec3(.72,.98,1.30), vec3(1.16,.98,.74), line)*mix(.80,1.,line)/mix(vec3(1.), mix(vec3(.66,.78,1.10), mix(vec3(1.14,.70,.74), vec3(1.26,.60,.40), toward), flat_), 1.), low*uDawn);
  // After sunset the light shrinks into an arch over the star, and blue comes down from above.
  float k = clamp((-1.7-deg)/14.5, 0., 1.); if (k > 0.) { float arch = exp(-el/(.62-.44*k))*pow(toward, .4+3.2*k); c *= pow(1.-k, 2.4)*mix(1., arch*1.35, smoothstep(0.,.42,k))*mix(vec3(1.), mix(vec3(1.22,.74,.52), vec3(1.10,.94,.78), uDawn), smoothstep(0.,.5,k)*flat_);
    c += vec3(.028,.052,.135)*pow(1.-k,1.9)*smoothstep(0.,.20,k)*(.45+.55*sin(el)+.5*toward*flat_); c += (1.-.85*uDawn)*vec3(.075,.030,.062)*(1.-toward)*exp(-pow((el-.16)/.11,2.))*exp(-pow((k-.10)/.13,2.)); }
  outC = vec4(c, 1.); }`;

/** GLSL: reads the sky texture. Needs uAir, uSun, uEye, uFloor. */
export const AIR_READ = /* glsl */ `
uniform sampler2D uAir; uniform float uEye; uniform vec3 uFloor;
vec3 toneMap(vec3 x){ return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14), 0., 1.); }
vec3 airRaw(vec3 d){ float el = asin(clamp(d.z,0.,1.)); vec2 a = normalize(d.xy+1e-6), b = normalize(uSun.xy+1e-6); return texture(uAir, vec2(acos(clamp(dot(a,b),-1.,1.))/3.14159265, sqrt(el/1.5707963))).rgb; }
// Bright sky keeps its colour up to the glow of the star, then pales.
vec3 skyTone(vec3 c){ float m = max(c.r,max(c.g,c.b)), q = m < .8 ? m : .8+1.5*(1.-exp(-(m-.8)/2.6)); c *= q/max(m,1e-5); float hot = 1.-exp(-max(m-.9,0.)/5.5); return toneMap(mix(c, vec3(1.,.80,.46)*q, hot*.80)+vec3(.0,.05,.16)*hot*hot*q); }
vec3 airAt(vec3 d){ return skyTone(airRaw(d)*uEye)+uFloor; }
`;

const exp3 = (g: number, d: number, o: number): V => [0, 1, 2].map((i) => Math.exp(-(GAS[i] * g + DUST_EXT[i] * d + OZONE[i] * o))) as V;
function column(h0: number, alt: number): V | null { // how much air a ray from height h0 passes through on its way out
  const p0 = RG + h0, s = Math.sin(alt), c = Math.cos(alt); if (s < 0 && p0 * c < RG) return null;
  const b = p0 * s, L = -b + Math.sqrt(b * b - (p0 * p0 - RT * RT)); let g = 0, d = 0, o = 0, t0 = 0;
  for (let i = 0; i < 40; i++) { const t1 = L * ((i + 1) / 40) ** 1.8, t = (t0 + t1) / 2, ds = t1 - t0; t0 = t1; const h = Math.max(0, Math.hypot(c * t, p0 + s * t) - RG); g += Math.exp(-h / HR) * ds; d += Math.exp(-h / HD) * ds; o += Math.max(0, 1 - Math.abs(h - 25) / 15) * ds; }
  return exp3(g, d, o);
}

export interface DesertLight { eye: number; floor: V; sun: V; sky: V; high: V; tint: RGB; night: number }
let last: { key: string; v: DesertLight } | null = null;
/** Light reaching the ground and high cloud, already multiplied by the eye's adaptation. */
export function desertLight(sunAltDeg: number, star: RGB): DesertLight {
  const key = `${morning}|${sunAltDeg.toFixed(2)}|${star.map(Math.round)}`; if (last?.key === key) return last.v;
  const eye = exposure(sunAltDeg), alt = sunAltDeg * DEG, c = star.map((v) => (v / 255) ** 2.2) as V, dim = Math.max(...c, 0.01), col = c.map((v) => v / dim) as V;
  const rise = Math.max(0, Math.min(1, (sunAltDeg + 0.6) / 1.4)), T = column(0.3, Math.max(alt, 0.02 * DEG)) ?? [0, 0, 0], sun = T.map((v, i) => v * col[i] * SUN * 0.155 * rise * Math.min(eye * 1.55, 1.9) * (sunAltDeg > 12 ? Math.max(0.62, 1 - (sunAltDeg - 12) * 0.012) : 1)) as V;
  // High cloud still sees the star for a while after the ground has lost it.
  const H = column(9, alt) ?? [0, 0, 0], high = H.map((v, i) => v * col[i] * SUN * 0.10 * eye) as V;
  // Sky light from above: blue-grey by day, violet then deep blue as the star goes.
  const up = Math.max(0.0, Math.sin(Math.max(alt, 0))), dusk = Math.exp(-(((sunAltDeg + 3) / 6) ** 2)), day = Math.max(0, Math.min(1, (sunAltDeg + 5) / 14)), low = Math.max(0, Math.min(1, (sunAltDeg + 14) / 9));
  const sky = [0.30 * up + 0.16 * day + 0.085 * dusk, 0.33 * up + 0.155 * day + 0.060 * dusk, 0.37 * up + 0.16 * day + 0.085 * dusk].map((v, i) => (v * 1.25 + low * [0.034, 0.034, 0.058][i]) * col[i] ** 0.5 * (1 + morning * Math.max(0, Math.min(1, (16 - sunAltDeg) / 15)) * [-0.34, -0.06, 0.30][i])) as V;
  const night = Math.max(0, Math.min(1, (-5 - sunAltDeg) / 8)), floor = [0.0021 * night, 0.0034 * night, 0.0082 * night] as V;
  const sum = sun.map((v, i) => 0.55 * v + sky[i] * 1.6 + 0.010 * [0.7, 0.85, 1.25][i]) as V, m = Math.max(...sum), tint = sum.map((v) => 255 * (v / m) ** (1 / 2.2)) as RGB;
  const v = { eye, floor, sun, sky, high, tint, night }; last = { key, v }; return v;
}
