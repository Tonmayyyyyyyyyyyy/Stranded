// The four cryo pods in a dead cabin. The wall is a painting with its light taken
// out; this shader lights it again from the planet sweeping past the window behind
// us, and puts the sleeping crew behind misted glass. Faces stay in shadow.
import * as THREE from 'three';
import wall from '../assets/cabin/pod-wall.webp';
import relief from '../assets/cabin/pod-relief.webp';
import glass from '../assets/cabin/pod-glass.webp';
import crew from '../assets/cabin/crew-asleep.webp';
import { DARK, wrap } from '../game/wakeCabin';

const FRAG = /* glsl */ `
varying vec2 vUv; uniform sampler2D uWall, uRelief, uGlass, uCrew; uniform vec4 uView; uniform float uBand, uLight, uRed, uT, uFade; uniform vec2 uLean;
float h2(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i=0;i<5;i++){ s += a*vn(p); p = p*2.03+7.1; a *= .5; } return s; }
vec3 lin(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
float gauss(float x){ return exp(-x*x); }
void main(){
  vec2 p = uView.xy+vec2(vUv.x, 1.-vUv.y)*uView.zw, uv = vec2(p.x/1536., 1.-p.y/1024.); // painting pixels, y down
  vec3 alb = lin(texture2D(uWall, uv).rgb)*1.2; float rel = texture2D(uRelief, uv).r*2.2;
  // Planet light: a slanted slab, warm, with a blue edge where the air is.
  float d = (p.x+(p.y-512.)*.34-uBand)/150.; float b = exp(-pow(abs(d), 3.2))*uLight, edge = gauss((d+1.)/.16)*.5*uLight; float n = fbm(p/260.);
  vec3 sweep = vec3(1.,.93,.80);
  vec3 L = alb*b*rel*sweep*1.75 + alb*edge*rel*vec3(.35,.75,1.5)*1.5 + alb*vec3(.040,.055,.085)*.62 + alb*b*clamp((p.y-640.)/300.,0.,1.)*.8;
  float dist = (texture2D(uGlass, uv).r*255.-96.)/6.; float inGlass = smoothstep(-.6, .6, dist);
  int k = p.x < 584. ? 0 : p.x < 774. ? 1 : p.x < 962. ? 2 : 3; float cx = k == 0 ? 487. : k == 1 ? 680. : k == 2 ? 868. : 1058.; float sick = k == 0 ? 1. : 0.;
  if (inGlass > 0.){
    // The crew lie a little behind the glass, so they shift as the camera moves.
    vec2 q = clamp(vec2((p.x-cx+uLean.x)/132.+.5, (p.y+uLean.y-300.)/252.), vec2(.004), vec2(.996)); vec2 cuv = vec2((float(k)+q.x)*.25, 1.-q.y);
    float fr = fbm(p/90.+vec2(3.1,9.7)), mist = clamp(fr*1.9-.62, 0., .8);
    vec3 art = mix(lin(texture2D(uCrew, cuv).rgb), lin(textureLod(uCrew, cuv, 3.3).rgb), mist);
    float lamp = sick > .5 ? .10+.19*uRed : .17; vec3 tint = sick > .5 ? mix(vec3(.86,1.,1.12), vec3(1.75,.40,.42), uRed) : vec3(.86,1.,1.12);
    float side = clamp(.42+(p.x-cx)/50., .05, 1.);
    vec3 I = art*tint*lamp + art*b*side*vec3(1.05,.95,.8)*.80 + mist*(.004+.050*b)*(.5+fbm(p/14.))*vec3(.9,1.,1.05);
    float frost = clamp(1.-dist/15.,0.,1.)*clamp(fr*2.1-.40,0.,1.)*.8 + .42*clamp(fr*2.4-.95,0.,1.)*clamp((p.y-455.)/55.,0.,1.);
    vec3 fc = vec3(.50,.56,.62)*(.09+.45*b)*(sick > .5 ? mix(vec3(1.), vec3(1.5,.55,.6), uRed) : vec3(1.)); I = mix(I, fc, clamp(frost*.85,0.,1.));
    I *= clamp(.35+dist/9.,0.,1.); I += b*gauss((p.x-cx+(p.y-425.)*.25+34.)/7.)*.05;
    L = mix(L, I, inGlass);
  }
  for (int i=0;i<4;i++){ vec2 e = p-vec2(i == 0 ? 485. : i == 1 ? 678. : i == 2 ? 867. : 1060., 556.); float r2 = dot(e,e); bool ill = i == 0 && uRed > 0.; float s = ill ? 1.7*uRed : .55;
    vec3 col = ill ? vec3(1.,.05,.07) : vec3(.35,1.,.5); L += col*s*(exp(-r2/7.)*3.+.060/(1.+r2/160.)+.030/(1.+r2/2600.))*(1.+alb*2.); if (ill) L += alb*col*uRed*1.6/(1.+r2/5200.); }
  // Air and dust adrift in the light.
  L += vec3(.95,.85,.75)*b*(.25+.9*n)*.030;
  for (int j=0;j<2;j++){ float c = j == 0 ? 46. : 88.; vec2 g = p+vec2(uT*(2.+float(j)*1.4), sin(uT*.2+float(j))*5.-uT*1.2)+uLean*float(j+2); vec2 id = floor(g/c), o = vec2(h2(id+3.), h2(id+17.))*.8+.1; float a = h2(id+29.); float rr = length(g-(id+o)*c)/(1.1+a*1.2); L += vec3(1.,.95,.8)*exp(-rr*rr)*a*a*a*(b+.04)*.9; }
  gl_FragColor = vec4(min(L, vec3(6.))*uFade, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const ease = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * k * (k * (k * 6 - 15) + 10); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export class WakePods {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial; private tex: THREE.Texture[]; private aspect = 1.78;

  constructor(load: THREE.TextureLoader) {
    const t = (url: string, mips = false) => { const q = load.load(url); q.colorSpace = THREE.NoColorSpace; q.generateMipmaps = mips; q.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; return q; };
    this.tex = [t(wall), t(relief), t(glass), t(crew, true)];
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uWall: { value: this.tex[0] }, uRelief: { value: this.tex[1] }, uGlass: { value: this.tex[2] }, uCrew: { value: this.tex[3] }, uView: { value: new THREE.Vector4() }, uLean: { value: new THREE.Vector2() }, uBand: { value: 0 }, uLight: { value: 0 }, uRed: { value: 0 }, uT: { value: 0 }, uFade: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); q.frustumCulled = false; this.scene.add(q);
  }
  resize(aspect: number) { this.aspect = aspect; }

  /** `t`: seconds into the dark. Starts close on the first pod, then draws back to all four. */
  frame(t: number, turn: number, now: number, still: boolean) {
    const u = this.mat.uniforms, a = this.aspect, back = ease((t - DARK.back) / 3.6), push = ease(t / DARK.back), drift = still ? 0 : 1;
    const widest = 1180, tallest = 780; // the part of the painting that holds the pods
    let w: number, cx: number, cy: number;
    if (a > 1.15) { // the near shot holds two pods, the wide one all four
      w = mix(mix(600, 530, push), Math.min(widest, tallest * a), back); cx = mix(mix(566, 556, push), 770, back); cy = mix(414, 448, back);
    } else { // tall screens can't hold four pods, so the camera travels along them instead
      const h = mix(mix(470, 430, push), 640, Math.sin(Math.PI * Math.min(1, back)) * 0.3 + back * 0.7); w = h * a; cx = mix(487, 1058, ease((t - DARK.back) / 4.8)); cy = mix(428, 452, back);
    }
    const h = w / a; cx += drift * 5 * Math.sin(now * 0.31); cy += drift * 3.5 * Math.sin(now * 0.23 + 1);
    (u.uView.value as THREE.Vector4).set(cx - w / 2, cy - h / 2, w, h); (u.uLean.value as THREE.Vector2).set((cx - 620) * 0.014, (cy - 430) * 0.03);
    const p = wrap(turn); u.uBand.value = 700 + p * 560; u.uLight.value = Math.max(0, Math.min(1, (1.5 - Math.abs(p)) / 0.5));
    // The first pod's lamp goes from green to red, then beats slowly.
    const since = t - DARK.lamp; u.uRed.value = since < 0 ? 0 : Math.min(1, since / 0.12) * (still ? 0.9 : 0.80 + 0.20 * Math.cos(since * 3.2));
    u.uT.value = now; u.uFade.value = ease((t - 0.5) / 1.6) * (1 - ease((t - (DARK.cut - 0.55)) / 0.5));
  }
  dispose() { this.tex.forEach((t) => t.dispose()); this.mat.dispose(); this.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
}
