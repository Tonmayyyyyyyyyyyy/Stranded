// The first seconds: the navigator alone at the cabin window, with the fold outside.
import * as THREE from 'three';
import { makeNavigator } from './navigator';

const TUNNEL = /* glsl */ `
varying vec2 vUv; uniform float uT, uUnrest, uIn, uAspect;
float h1(float n){ return fract(sin(n)*43758.5453); }
float h2(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
float ring(float a, float n, float z){ float x = (a/6.2831853+.5)*n; float i = floor(x); return mix(vn(vec2(mod(i,n),z)), vn(vec2(mod(i+1.,n),z)), smoothstep(0.,1.,fract(x))); }
// Stars drawn out into lines along the direction of travel.
float lines(float a, float r, float n, float sp, float w){ float x = (a/6.2831853+.5)*n, i = floor(x), f = fract(x)-.5; float s = h1(i*7.13+n), ph = fract(uT*sp*(.5+s)+h1(i*3.7)); float head = ph*ph*1.9, tail = head*(.72-.2*s);
  float on = smoothstep(tail, mix(tail,head,.8), r)*smoothstep(head+.012, head, r); float wid = smoothstep(w, 0., abs(f-.3*(s-.5))*r*6.2831853/n); return on*wid*step(.35,h1(i*1.9+n))*(.25+ph); }
vec3 tunnel(vec2 p){ float r = length(p)+1e-4, a = atan(p.y,p.x); float sw = .34*uUnrest*sin(uT*1.3+r*3.2); a = mod(a+sw+3.1415927, 6.2831853)-3.1415927; float z = .42/(r+.05);
  float flow = ring(a, 26., z*2.2+uT*2.6)*.6+ring(a, 61., z*4.+uT*4.2)*.4; float veil = pow(flow, 2.3+1.2*(1.-uUnrest));
  vec3 cold = mix(vec3(.10,.22,.85), vec3(.35,.75,1.), flow), hot = mix(vec3(.9,.16,.05), vec3(1.,.62,.22), flow); float tear = smoothstep(.45,.85, ring(a, 9., z*.8+uT*1.9)+uUnrest*.45)*uUnrest;
  vec3 c = mix(cold, hot, tear)*veil*(.35+1.2*smoothstep(0.,.8,r))*1.15;
  c += vec3(.75,.88,1.)*(lines(a,r,150.,.55,.004)+lines(a,r,90.,.38,.006)*1.2)*2.4;
  float q = (r-.19-.02*sin(uT*2.))/.022, ringy = exp(-q*q); c += mix(vec3(.5,.75,1.),vec3(1.,.5,.2),tear)*ringy*.55;        // light bent around the far mouth
  c += vec3(.85,.93,1.)*(exp(-r*r*210.)*2.8+exp(-r*10.)*.6); return c; }
void main(){ vec2 p = (vUv-.5)*vec2(uAspect,1.)*1.25; p += uUnrest*.012*vec2(sin(uT*31.),cos(uT*27.)); float k = .003+.013*uUnrest*uUnrest;
  vec3 c = vec3(tunnel(p*(1.+k)).r, tunnel(p).g, tunnel(p*(1.-k)).b); gl_FragColor = vec4(c*uIn*.62, 1.); }`;

export class FoldCabin {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
  private mat: THREE.ShaderMaterial; private glow: THREE.PointLight; private rim: THREE.PointLight; private alarm: THREE.PointLight; private lamps: THREE.MeshBasicMaterial[] = []; private me: THREE.Group; private edge: THREE.SpotLight; private wide = true;

  constructor() {
    const s = this.scene; const W = 3.5, Hh = 1.75;
    this.mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uUnrest: { value: 0 }, uIn: { value: 0 }, uAspect: { value: 2.1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: TUNNEL });
    const out = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.6), this.mat); out.position.set(0, 1.62, -2.2); s.add(out);
    const wall = new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.62, metalness: 0.55 }), dark = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.5, metalness: 0.4 }), trim = new THREE.MeshStandardMaterial({ color: 0x8b9199, roughness: 0.3, metalness: 0.9 }), amber = new THREE.MeshStandardMaterial({ color: 0xb8742a, roughness: 0.6 });
    const round = (w: number, h: number, r: number, T: typeof THREE.Shape | typeof THREE.Path) => { const q = new T(), x = -w / 2, y = -h / 2; q.moveTo(x + r, y); q.lineTo(x + w - r, y); q.quadraticCurveTo(x + w, y, x + w, y + r); q.lineTo(x + w, y + h - r); q.quadraticCurveTo(x + w, y + h, x + w - r, y + h); q.lineTo(x + r, y + h); q.quadraticCurveTo(x, y + h, x, y + h - r); q.lineTo(x, y + r); q.quadraticCurveTo(x, y, x + r, y); return q; };
    const panel = (w: number, h: number, iw: number, ih: number, r: number, depth: number, z: number, m: THREE.Material) => { const sh = round(w, h, 0.06, THREE.Shape) as THREE.Shape; sh.holes.push(round(iw, ih, r, THREE.Path)); const o = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 20 }), m); o.position.set(0, 1.62, z); s.add(o); return o; };
    panel(9, 5, W + 0.5, Hh + 0.5, 0.42, 0.12, -1.0, wall); panel(W + 0.56, Hh + 0.56, W + 0.16, Hh + 0.16, 0.36, 0.14, -0.96, dark); panel(W + 0.2, Hh + 0.2, W, Hh, 0.3, 0.05, -0.9, trim);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); s.add(o); return o; };
    // Bolts, a mullion, ribs, pipes and a console: things for the light to catch.
    for (let i = 0; i < 18; i++) for (const y of [-1, 1]) add(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 10), trim, -1.87 + i * 0.22, 1.62 + y * 1.09, -0.79, Math.PI / 2);
    for (const x of [-1, 1]) { add(new THREE.BoxGeometry(0.07, Hh + 0.2, 0.1), dark, x * 0.62, 1.62, -0.93); add(new THREE.BoxGeometry(0.3, 5, 0.5), wall, x * 2.5, 1.6, -0.6, 0, x * -0.25); add(new THREE.CylinderGeometry(0.045, 0.045, 5, 14), trim, x * 2.22, 1.6, -0.5); add(new THREE.CylinderGeometry(0.03, 0.03, 5, 14), amber, x * 2.12, 1.6, -0.52); }
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(9, 0.16, 0.22), i % 2 ? dark : wall, 0, 3.02 + i * 0.2, -0.6 + i * 0.3);
    add(new THREE.BoxGeometry(4.6, 0.1, 0.62), dark, 0, 0.62, -0.55, 0.28); add(new THREE.BoxGeometry(5, 0.6, 0.2), wall, 0, 0.3, -0.4);
    const cols = [0x6cc4ff, 0x6cc4ff, 0x5be3a4, 0xffb45a];
    for (let i = 0; i < 46; i++) { const big = i % 9 === 4, m = new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[(i * 7) % 4]).multiplyScalar(big ? 0.55 : 1.6) }); this.lamps.push(m); const row = i % 3; add(new THREE.BoxGeometry(big ? 0.2 : 0.03, 0.008, big ? 0.09 : 0.016), m, -2.05 + i * 0.091, 0.70 - row * 0.032, -0.66 + row * 0.12, 0.28); }
    this.me = makeNavigator(); this.me.position.set(-0.40, 0.62, 1.15); this.me.rotation.y = -0.16; s.add(this.me);
    this.glow = new THREE.PointLight(0x7fb4ff, 0, 14, 1.6); this.glow.position.set(0, 1.7, -1.15); this.rim = new THREE.PointLight(0x9cc8ff, 0, 10, 1.6); this.rim.position.set(0.3, 2.35, -0.35);
    // Window light catching the edge of the seat, shoulders and hair.
    this.edge = new THREE.SpotLight(0x7fb4ff, 0, 7, 0.42, 0.7, 1.4); this.edge.position.set(0.75, 2.25, -0.75); this.edge.target.position.set(-0.40, 1.15, 1.15); s.add(this.edge, this.edge.target);
    const fill = new THREE.PointLight(0xffb070, 0.5, 6, 2); fill.position.set(-1.6, 0.9, 1.9); this.alarm = new THREE.PointLight(0xff3020, 0, 8, 1.8); this.alarm.position.set(1.7, 2.7, 1.2);
    s.add(this.glow, this.rim, fill, this.alarm, new THREE.HemisphereLight(0x4a6088, 0x14100c, 0.55));
  }

  frame(t: number, now: number, still: boolean) {
    const unrest = Math.max(0, Math.min(1, (t - 8) / 4.5)), calm = still ? 0 : 1, k = Math.min(1, Math.max(0, (t - 0.5) / 2.4));
    const u = this.mat.uniforms; u.uT.value = now * (1 + unrest * 0.9); u.uUnrest.value = unrest; u.uIn.value = k * (1 + 1.8 * Math.max(0, t - 11.6)); u.uAspect.value = 2.05;
    const flick = 1 + calm * (0.10 + 0.35 * unrest) * Math.sin(now * 13) * Math.sin(now * 7.3 + 1); const cold = new THREE.Color(0x7fb4ff), hot = new THREE.Color(0xff8a48);
    this.glow.color.copy(cold).lerp(hot, unrest * 0.75); this.rim.color.copy(this.glow.color); this.glow.intensity = 7 * k * flick * (1 + unrest); this.rim.intensity = 5 * k * flick * (1 + unrest);
    this.alarm.intensity = unrest > 0.02 ? 4.5 * Math.max(0, Math.sin(now * (still ? 2 : 5))) : 0;
    this.lamps.forEach((m, i) => { m.visible = unrest < 0.1 || Math.sin(now * 9 + i * 2.1) > -0.4 + unrest * 0.3; });
    // Breathing, and a lean toward the glass when the frame goes wrong.
    this.me.scale.y = 1 + calm * 0.0035 * Math.sin(now * 1.5); this.me.rotation.x = -0.05 * unrest * unrest; this.edge.color.copy(this.glow.color); this.edge.intensity = 9 * k * flick * (1 + 0.6 * unrest);
    // A slow push toward the glass; it starts to rattle when the frame goes wrong.
    const e = calm ? Math.min(1, t / 12.5) : 0.4, j = calm * unrest * unrest * 0.018;
    this.camera.position.set(0.85 - 0.55 * e + j * Math.sin(now * 41), 1.52 + j * Math.sin(now * 53), (this.wide ? 3.9 : 4.4) - 0.95 * e); this.camera.lookAt(0.0, 1.56 + j * Math.sin(now * 37), -1);
  }
  resize(aspect: number) { this.wide = aspect > 1; this.me.position.x = this.wide ? -0.40 : -0.12; this.camera.aspect = aspect; this.camera.fov = aspect > 1 ? 36 : 52; this.camera.updateProjectionMatrix(); }
  dispose() { this.me.userData.gone = true; this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const a = m.material as THREE.Material | undefined; a?.dispose?.(); }); }
}
