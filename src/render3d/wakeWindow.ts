// The cabin window from the inside, at the console where the navigator restarts
// ECHO. The planet outside is the real space scene, drawn first through the
// opening; its light swings round this room as the ship turns.
import * as THREE from 'three';
import padT from '../assets/cabin/pad.webp'; import padN from '../assets/cabin/pad-n.webp';
import padvT from '../assets/cabin/padv.webp'; import padvN from '../assets/cabin/padv-n.webp';
import floorT from '../assets/cabin/floor.webp'; import floorN from '../assets/cabin/floor-n.webp';
import hatchT from '../assets/cabin/hatch.webp'; import hatchN from '../assets/cabin/hatch-n.webp';
import lowT from '../assets/cabin/podlow.webp'; import lowN from '../assets/cabin/podlow-n.webp';
import { CALLS, wakeThrust, wrap, type WakeState } from '../game/wakeCabin';

const DEAD = new THREE.Color(0x0c0e10);
type V3 = [number, number, number];
const WW = 1.86, HH = 1.08; // the window opening, m
const SHAFT = /* glsl */ `varying vec3 p; uniform vec3 uFrom; uniform float uK, uT;
float h(vec2 q){ q = fract(q*vec2(123.3,345.4)); q += dot(q,q+34.3); return fract(q.x*q.y); } float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){ vec2 a = uFrom.xy+(p.xy-uFrom.xy)*(-1.55-uFrom.z)/(p.z-uFrom.z), q = abs(a)-vec2(.88,.49); float c = max(max(q.x,q.y), (abs(a.x)+abs(a.y)-1.17)*.7), m = smoothstep(.06,-.04,c);
  float f = n(p.xy*3.+p.z*2.+uT*.06)*.6+n(p.xy*8.+p.z*4.-uT*.05)*.4; gl_FragColor = vec4(vec3(1.,.84,.66)*m*(.25+f)*uK, 1.); }`;

export class WakeWindow {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(61, 1.78, 0.02, 50);
  private tex: THREE.Texture[] = []; private sun: THREE.SpotLight; private rim: THREE.PointLight; private blue: THREE.PointLight; private red: THREE.PointLight; private glow: THREE.PointLight; private back: THREE.PointLight;
  private handle = new THREE.Group(); private console = new THREE.Group(); private adrift: { o: THREE.Object3D; at: THREE.Vector3; spin: THREE.Vector3; give: number; ph: number; rot: THREE.Euler; sway: boolean }[] = [];
  private shaft: THREE.ShaderMaterial | null = null; private screens: { c: CanvasRenderingContext2D; t: THREE.CanvasTexture; m: THREE.MeshBasicMaterial; key: string }[] = []; private lamps: { m: THREE.MeshBasicMaterial; c: THREE.Color; at: number }[] = [];
  private env: THREE.WebGLRenderTarget; private push = 0; private pushV = 0; private tall = false; private off: (() => void)[] = [];

  constructor(renderer: THREE.WebGLRenderer, load: THREE.TextureLoader, low: boolean) {
    const s = this.scene;
    const tx = (url: string, colour: boolean) => { const t = load.load(url); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = low ? 2 : 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; this.tex.push(t); return t; };
    const maps = { pad: [tx(padT, true), tx(padN, false)], padv: [tx(padvT, true), tx(padvN, false)], floor: [tx(floorT, true), tx(floorN, false)], hatch: [tx(hatchT, true), tx(hatchN, false)], low: [tx(lowT, true), tx(lowN, false)] };
    const mat = (n: keyof typeof maps, color = 0xe8ecf2) => { const soft = n === 'pad' || n === 'padv', k = soft ? 0.9 : n === 'floor' ? 0.2 : 0.45; return new THREE.MeshStandardMaterial({ map: maps[n][0], normalMap: maps[n][1], normalScale: new THREE.Vector2(k, k), roughness: soft ? 0.95 : 0.46, metalness: soft ? 0 : 0.55, color: soft ? 0xffffff : color }); };
    const tinted = (n: keyof typeof maps) => { const m = mat(n); m.color.set(0x4a4d52); return m; }; // side walls stay back in the dark
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, to: THREE.Object3D = s) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const plane = (w: number, h: number) => new THREE.PlaneGeometry(w, h), box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z), cyl = (a: number, b: number, h: number, n: number) => new THREE.CylinderGeometry(a, b, h, n);
    const bright = new THREE.MeshStandardMaterial({ color: 0x9aa1a9, roughness: 0.35, metalness: 0.9 }), black = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.7 }), strut = mat('floor', 0x9aa2ac), copper = new THREE.MeshStandardMaterial({ color: 0x7a4f2c, roughness: 0.38, metalness: 0.9 });

    // The window: an eight-sided frame in four steps.
    const oct = <T extends THREE.Path>(w: number, h: number, c: number, q: T): T => { const x = w / 2, y = h / 2; q.moveTo(-x + c, -y); q.lineTo(x - c, -y); q.lineTo(x, -y + c); q.lineTo(x, y - c); q.lineTo(x - c, y); q.lineTo(-x + c, y); q.lineTo(-x, y - c); q.lineTo(-x, -y + c); q.closePath(); return q; };
    const ring = (w: number, h: number, c: number, iw: number, ih: number, ic: number, depth: number, m: THREE.Material, z: number, bevel: number, scale = 1.1) => {
      const q = oct(w, h, c, new THREE.Shape()); q.holes.push(oct(iw, ih, ic, new THREE.Path())); const g = new THREE.ExtrudeGeometry(q, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, steps: 1 });
      const u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, (p.getX(i) + p.getZ(i) * 0.7) / scale, (p.getY(i) + p.getZ(i) * 0.7) / (scale * 0.45)); put(g, m, 0, 0, z); };
    ring(5.2, 3.6, 0.1, WW + 0.34, HH + 0.34, 0.30, 0.05, mat('floor'), -1.62, 0.01, 1.5); ring(WW + 0.40, HH + 0.40, 0.32, WW + 0.10, HH + 0.10, 0.25, 0.10, mat('floor', 0xb9c0c9), -1.60, 0.018, 0.9);
    ring(WW + 0.14, HH + 0.14, 0.26, WW - 0.02, HH - 0.02, 0.22, 0.05, new THREE.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.75 }), -1.58, 0.01); ring(WW + 0.02, HH + 0.02, 0.225, WW - 0.10, HH - 0.10, 0.20, 0.03, new THREE.MeshStandardMaterial({ color: 0x8d949c, roughness: 0.28, metalness: 0.95 }), -1.60, 0.008);
    const bolts: V3[] = []; for (let i = 0; i < 9; i++) for (const y of [-1, 1]) bolts.push([-0.62 + i * 0.155, y * (HH / 2 + 0.125), 0]); for (let i = 0; i < 5; i++) for (const x of [-1, 1]) bolts.push([x * (WW / 2 + 0.125), -0.28 + i * 0.14, 0]); for (const x of [-1, 1]) for (const y of [-1, 1]) bolts.push([x * (WW / 2 - 0.01), y * (HH / 2 - 0.01), 0]);
    const heads = new THREE.InstancedMesh(cyl(0.013, 0.015, 0.014, 6), bright, bolts.length), seats = new THREE.InstancedMesh(cyl(0.021, 0.021, 0.004, 20), bright, bolts.length), d = new THREE.Object3D();
    bolts.forEach(([x, y], i) => { d.position.set(x, y, -1.475); d.rotation.set(Math.PI / 2, i * 0.7, 0); d.updateMatrix(); heads.setMatrixAt(i, d.matrix); d.position.z = -1.482; d.updateMatrix(); seats.setMatrixAt(i, d.matrix); }); s.add(heads, seats);
    // Two small marks on the frame, top and bottom, give the player a middle to judge by.
    const mark = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb45a).multiplyScalar(0.9) }); for (const y of [-1, 1]) put(box(0.008, 0.05, 0.004), mark, 0, y * (HH / 2 + 0.04), -1.466).castShadow = false;

    // Walls, ribs, pipes and cables round it.
    for (const x of [-1, 1]) { put(plane(0.34, 2.4), mat('padv'), x * 1.42, 0, -1.52); put(box(0.07, 2.6, 0.09), strut, x * 1.215, 0, -1.49); put(box(0.09, 2.8, 0.14), strut, x * 1.64, 0, -1.45);
      put(plane(2.6, 0.62), tinted('low'), x * 1.72, -0.52, -0.4, 0, (-x * Math.PI) / 2); put(plane(2.6, 0.75), tinted('pad'), x * 1.72, 0.24, -0.4, 0, (-x * Math.PI) / 2); for (const y of [-0.17, 0.64]) put(box(2.6, 0.05, 0.05), strut, x * 1.69, y, -0.4, 0, Math.PI / 2); }
    put(plane(3.5, 2.6), tinted('pad'), 0, 0.95, -0.4, Math.PI / 2); for (let i = 0; i < 4; i++) put(box(3.4, 0.06, 0.07), strut, 0, 0.92, -1.4 + i * 0.5);
    const tube = (pts: V3[], r: number, m: THREE.Material, to: THREE.Object3D = s) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 60, r, 12), m, 0, 0, 0, 0, 0, 0, to);
    for (let i = 0; i < 3; i++) tube([[-1.7, 0.83 - i * 0.05, -1.40], [-0.9, 0.84 - i * 0.05, -1.40], [0.3, 0.84 - i * 0.05, -1.41], [1.0, 0.83 - i * 0.05, -1.40], [1.22 + i * 0.03, 0.6, -1.40], [1.24 + i * 0.03, -0.9, -1.40]], 0.017, i === 1 ? black : copper);
    tube([[-1.5, -0.6, -1.44], [-1.25, -0.2, -1.38], [-1.3, 0.3, -1.4], [-1.15, 0.72, -1.42]], 0.012, black); tube([[-1.52, -0.6, -1.42], [-1.2, -0.3, -1.36], [-1.34, 0.35, -1.38], [-1.05, 0.78, -1.4]], 0.008, new THREE.MeshStandardMaterial({ color: 0xb5551c, roughness: 0.6 }));

    // The console: switches, lamps that come back with ECHO, screens and the restart handle.
    put(plane(2.9, 1.1), mat('hatch'), 0, -0.97, -1.035, -0.95); put(box(2.9, 0.035, 0.04), bright, 0, -0.665, -1.46);
    const lamp = (hex: number, at: number) => { const m = new THREE.MeshBasicMaterial({ color: 0x0c0e10 }); this.lamps.push({ m, c: new THREE.Color(hex).multiplyScalar(1.7), at }); return m; }, dead = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.3 });
    for (let i = 0; i < 26; i++) { const x = -1.0 + i * 0.08, row = i % 2; put(cyl(0.012, 0.014, 0.02, 14), i % 3 === 1 ? lamp([0x6cc4ff, 0x5be3a4, 0xffb45a][(i * 5) % 3], 0.3 + ((i * 7) % 13) * 0.11) : dead, x, -0.735 - 0.06 * row, -1.40 + 0.05 * row, 0.62); if (i % 3 === 0) put(cyl(0.005, 0.004, 0.05, 10), bright, x + 0.035, -0.72, -1.385, 0.9 + (i % 2) * 0.5); }
    s.add(this.console);
    for (const [i, x] of [-0.72, -0.22, 0.30].entries()) { const g = new THREE.Group(); g.position.set(x, -0.775, -1.285); g.rotation.x = -0.72; this.console.add(g); put(box(0.39, 0.175, 0.03), black, 0, 0, 0, 0, 0, 0, g);
      const cv = document.createElement('canvas'); cv.width = 640; cv.height = 256; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? 2 : 8; this.tex.push(t); const m = new THREE.MeshBasicMaterial({ map: t }); put(plane(0.355, 0.142), m, 0, 0, 0.017, 0, 0, 0, g).castShadow = false; this.screens[i] = { c: cv.getContext('2d')!, t, m, key: '' }; }
    this.glow = new THREE.PointLight(0xff8a3c, 0.12, 1.2, 1.5); this.glow.position.set(-0.22, -0.66, -1.12); s.add(this.glow);
    const orange = new THREE.MeshStandardMaterial({ color: 0xd8681c, roughness: 0.45, metalness: 0.1, emissive: 0x5a1c00, emissiveIntensity: 0.5 }); this.handle.position.set(0.77, -0.755, -1.36); s.add(this.handle);
    const grip = new THREE.Group(); grip.name = 'grip'; this.handle.add(grip); tube([[-0.11, 0, 0], [-0.11, 0.10, 0.11], [-0.08, 0.125, 0.145], [0.08, 0.125, 0.145], [0.11, 0.10, 0.11], [0.11, 0, 0]], 0.017, orange, grip); put(box(0.34, 0.03, 0.16), black, 0, -0.012, 0.03, 0.58, 0, 0, this.handle);

    // Things adrift: the checklist, a pen, a mug, water, loose bolts.
    const float = (o: THREE.Object3D, at: V3, spin: V3, give: number) => { o.position.set(...at); this.adrift.push({ o, at: new THREE.Vector3(...at), spin: new THREE.Vector3(...spin), give, ph: this.adrift.length * 2.3, rot: o.rotation.clone(), sway: o.userData.sway === true }); if (!o.parent) s.add(o); };
    const pen = new THREE.Group(), ink = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.3 }); pen.rotation.set(0.5, 0.4, 1.05); put(cyl(0.0062, 0.0062, 0.12, 20), ink, 0, 0, 0, 0, 0, 0, pen); put(cyl(0.0062, 0.0014, 0.02, 20), bright, 0, -0.07, 0, 0, 0, 0, pen); put(cyl(0.0066, 0.0066, 0.012, 20), bright, 0, 0.02, 0, 0, 0, 0, pen); put(box(0.003, 0.045, 0.0025), bright, 0, 0.04, 0.0085, 0, 0, 0, pen); float(pen, [-0.30, 0.02, -0.72], [0.02, 0.05, 0.09], 1);
    const mug = new THREE.Group(), clay = new THREE.MeshStandardMaterial({ color: 0xc9c3b6, roughness: 0.42, side: THREE.DoubleSide }); mug.rotation.set(1.0, 0.2, 0.55); put(new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.04, 0.005], [0.041, 0.09], [0.0385, 0.092], [0.037, 0.088], [0.0355, 0.008], [0, 0.008]].map(([x, y]) => new THREE.Vector2(x, y)), 48), clay, 0, -0.045, 0, 0, 0, 0, mug); put(new THREE.TorusGeometry(0.024, 0.0055, 12, 30, Math.PI), clay, 0.040, 0, 0, 0, 0, -Math.PI / 2, mug); float(mug, [0.56, 0.17, -0.98], [0.05, 0.11, 0.03], 0.7);
    const pc = document.createElement('canvas'); pc.width = 512; pc.height = 720; const c = pc.getContext('2d')!; c.fillStyle = '#d9d3c3'; c.fillRect(0, 0, 512, 720); c.fillStyle = '#23282e'; c.font = '700 40px monospace'; c.fillText('KESTREL', 36, 66); c.font = '26px monospace'; c.fillText('FOLD EXIT  /  CHECKLIST', 36, 108); c.fillRect(36, 126, 440, 4);
    ['Cryo seals     4 / 4', 'Drive frame    AUTO', 'Star tracker   ALIGNED', 'Beacon         STANDBY', 'Cabin air      OK', 'Wake crew      LATER'].forEach((q, i) => { c.strokeStyle = '#23282e'; c.lineWidth = 3; c.strokeRect(36, 168 + i * 78, 28, 28); c.fillText(q, 84, 192 + i * 78); if (i < 4) { c.strokeStyle = '#1d4e9a'; c.lineWidth = 5; c.beginPath(); c.moveTo(40, 180 + i * 78); c.lineTo(50, 194 + i * 78); c.lineTo(74, 158 + i * 78); c.stroke(); } });
    const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8; this.tex.push(pt); const sheet = new THREE.PlaneGeometry(0.17, 0.24, 24, 24), pp = sheet.attributes.position; for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i); pp.setZ(i, -0.9 * x * x + 0.5 * x * y + 0.006 * Math.sin(y * 14)); } sheet.computeVertexNormals();
    const page = put(sheet, new THREE.MeshStandardMaterial({ map: pt, roughness: 0.8, side: THREE.DoubleSide }), 0, 0, 0, -0.25, 0.55, 0.32); page.userData.sway = true; float(page, [-0.62, -0.20, -1.02], [0.0, 0.03, 0.012], 1.3);
    const drop = new THREE.MeshPhysicalMaterial({ color: 0xdfe9f2, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.34, clearcoat: 1, envMapIntensity: 2.2 }), seedR = (n: number) => { const q = Math.sin(n * 127.1) * 43758.5453; return q - Math.floor(q); };
    for (let i = 0; i < (low ? 8 : 15); i++) { const o = put(new THREE.SphereGeometry(0.003 + 0.010 * seedR(i) ** 2.5, 20, 16), drop); o.castShadow = false; o.scale.set(1, 1 + 0.25 * seedR(i + 40), 1); float(o, [-0.1 + 1.1 * (seedR(i + 10) - 0.45), 0.6 * (seedR(i + 20) - 0.45), -0.6 - 0.6 * seedR(i + 30)], [0, 0, 0], 0.8 + seedR(i + 50) * 0.5); }
    for (let i = 0; i < 3; i++) { const o = put(cyl(0.013, 0.015, 0.014, 6), bright, 0, 0, 0, i * 2, i * 3, 0); float(o, [-0.9 + 0.8 * i, 0.3 - 0.28 * i, -0.8 - 0.15 * i], [0.4, 0.3, 0.1], 1); }

    // Light: the planet through the window, a cold edge from the glass, the sick pod's lamp behind us.
    this.sun = new THREE.SpotLight(0xffe2c0, 95, 14, 0.62, 0.35, 1.6); this.sun.castShadow = !low; this.sun.shadow.mapSize.setScalar(1024); this.sun.shadow.bias = -0.0005; this.sun.shadow.camera.near = 0.8; this.sun.target.position.set(0, -0.1, -0.9); s.add(this.sun, this.sun.target);
    this.blue = new THREE.PointLight(0x6fa8ff, 1.5, 5, 1.6); this.blue.position.set(0, 0.2, -1.75); this.rim = new THREE.PointLight(0xbfd4ff, 0.55, 4, 1.7); this.rim.position.set(0.1, 0, -1.25);
    this.back = new THREE.PointLight(0xb9c9e6, 1.0, 6, 1.5); this.back.position.set(1.0, 0.6, 0.5); this.red = new THREE.PointLight(0xff2a18, 1.7, 5, 1.5); this.red.position.set(-1.45, -0.05, 0.25); s.add(this.blue, this.rim, this.back, this.red, new THREE.HemisphereLight(0x8aa4cc, 0x201510, 0.16));
    // What the metal mirrors: the window in front, the red lamp behind.
    const es = new THREE.Scene(); es.background = new THREE.Color(0x05070b); const card = (w: number, h: number, at: V3, hex: number, k: number) => { const o = new THREE.Mesh(plane(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide })); o.position.set(...at); o.lookAt(0, 0, 0); es.add(o); };
    card(3, 1.8, [0, 0, -3], 0xbcd2ff, 3); card(1, 1, [-3, 0, 1], 0xff3020, 1.6); card(2, 1, [2, 2, 2], 0x9db4d8, 0.5); const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(es, 0.03); pm.dispose(); es.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); s.environment = this.env.texture;
    if (!low) { const N = 22, vp: number[] = [], ix: number[] = []; for (let i = 0; i < N; i++) { const z = -1.42 + (i / (N - 1)) * 1.25, b = vp.length / 3; vp.push(-1.7, -0.9, z, 1.7, -0.9, z, 1.7, 0.9, z, -1.7, 0.9, z); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); g.setIndex(ix);
      this.shaft = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uFrom: { value: new THREE.Vector3() }, uK: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SHAFT }); s.add(new THREE.Mesh(g, this.shaft)); }
    this.off.push(() => this.env.dispose());
  }

  resize(aspect: number) {
    this.tall = aspect < 0.95; this.camera.aspect = aspect; this.camera.fov = this.tall ? 80 : aspect < 1.4 ? 70 : 61; this.camera.updateProjectionMatrix();
    // Tall screens see less of the desk: bring the screen and the handle in.
    this.console.position.x = this.tall ? 0.03 : 0; this.handle.position.x = this.tall ? 0.34 : 0.77; this.console.children.forEach((g, i) => { g.visible = !(this.tall && i === 2); });
  }

  private screen(i: number, key: string, rows: string[], colour: string) {
    const q = this.screens[i]; if (q.key === key) return; q.key = key; const c = q.c;
    c.fillStyle = rows.length ? '#050302' : '#020304'; c.fillRect(0, 0, 640, 256); c.fillStyle = colour; rows.forEach((r, j) => { c.font = j ? '600 35px monospace' : '700 60px monospace'; c.fillText(r, 34, j ? 84 + j * 54 : 72); }); c.fillStyle = '#0006'; for (let y = 0; y < 256; y += 6) c.fillRect(0, y, 640, 2); q.t.needsUpdate = true;
  }

  frame(w: WakeState, now: number, dt: number, still: boolean) {
    const u = wrap(w.turn), on = w.phase !== 'handle', boot = w.phase === 'wake' ? w.t : on ? 99 : 0, calm = still ? 0 : 1, thrust = wakeThrust(w);
    // The planet's light comes in along the line to it, so it swings across the room.
    const seen = Math.max(0, Math.min(1, (1.45 - Math.abs(u)) / 0.9)), k = seen * seen * (3 - 2 * seen), a = Math.max(-1.2, Math.min(1.2, u));
    this.sun.position.set(-3.4 * Math.sin(a) - 0.5, -1.0, -1.5 - 3.0 * Math.cos(a * 0.8)); this.sun.intensity = 78 * k * (0.42 + 0.58 * Math.min(1, Math.abs(u) / 0.7)); this.blue.intensity = 0.15 + 1.35 * k; this.rim.intensity = 0.08 + 0.47 * k; this.scene.environmentIntensity = 0.08 + 0.27 * k;
    this.back.intensity = 1.5 + (on ? 0.8 : 0); this.red.intensity = 1.7 * (still ? 0.9 : 0.8 + 0.2 * Math.cos(now * 3.2));
    if (this.shaft) { (this.shaft.uniforms.uFrom.value as THREE.Vector3).copy(this.sun.position); this.shaft.uniforms.uK.value = 0.0075 * k * (0.16 + 0.84 * Math.min(1, Math.abs(u) / 0.8)); this.shaft.uniforms.uT.value = now; }
    // Restart: lamps come back one by one, the screens flicker and settle.
    this.lamps.forEach((q) => { const lit = on && boot > q.at && (boot > q.at + 0.5 || Math.sin(now * 37 + q.at * 90) > 0); q.m.color.copy(lit ? q.c : DEAD); });
    const flick = on && boot < 0.8 ? (Math.sin(now * 51) > 0 ? 1.4 : 0.2) : 1; this.screens.forEach((q) => q.m.color.setScalar(flick)); this.glow.color.setHex(on ? 0x6cc4ff : 0xff8a3c); this.glow.intensity = (on ? 0.16 : 0.12) * flick * (on || still ? 1 : 0.85 + 0.15 * Math.sin(now * 4));
    if (!on) { this.screen(1, 'off', ['ECHO OFFLINE', 'PULL HANDLE TO RESTART', 'CRYO 4/4   POD 1 FAULT'], '#ff8a3c'); this.screen(0, 'off', [], '#000'); this.screen(2, 'off', [], '#000'); }
    else {
      this.screen(1, `on${boot < 1.2}`, boot < 1.2 ? ['RESTARTING', 'CORE 1 OF 3'] : ['ECHO', 'OUTSIDE SENSORS  NONE', 'WINDOW           YES'], '#7fd0ff');
      const gaps = w.calls.slice(1).map((c, i) => c - w.calls[i]); const n = w.calls.length;
      this.screen(0, `c${n}${w.phase === 'stop'}`, w.phase === 'wake' ? [] : [`PASS ${n} / ${CALLS}`, ...gaps.map((g, i) => `TURN ${i + 1}        ${g.toFixed(1)} s`)], '#7fd0ff');
      this.screen(2, w.phase === 'stop' ? `s${thrust > 0}${w.rate < 0.01}` : `f${boot > 1.8}`, boot > 1.8 ? w.phase === 'stop' ? [w.rate < 0.01 ? 'STILL' : thrust ? 'FIRING' : 'READY', 'ATTITUDE JETS'] : ['POD 1', 'JOINT FAULT', 'HOLDING'] : [], w.phase === 'stop' ? '#5be3a4' : '#ff8a3c');
    }
    const grip = this.handle.getObjectByName('grip')!, p = on ? Math.max(0, 1 - boot * 1.6) : w.pull; grip.rotation.x = 0.85 * p * p * (3 - 2 * p);
    // Loose things keep going when the ship slows under them.
    this.pushV += (thrust * 0.06 - this.push * 0.5 - this.pushV * 0.9) * Math.min(dt, 0.05); this.push += this.pushV * Math.min(dt, 0.05);
    for (const q of this.adrift) { q.o.position.set(q.at.x + this.push * 1.6 * q.give + calm * 0.016 * Math.sin(now * 0.31 + q.ph), q.at.y + calm * 0.013 * Math.sin(now * 0.27 + q.ph * 1.7), q.at.z + calm * 0.01 * Math.sin(now * 0.22 + q.ph * 0.6)); if (q.sway) q.o.rotation.set(q.rot.x + calm * 0.12 * Math.sin(now * 0.24), q.rot.y + calm * 0.16 * Math.sin(now * 0.19 + 1), q.rot.z + calm * 0.10 * Math.sin(now * 0.21 + 2) + this.push * 0.5); else if (calm) { q.o.rotation.x += q.spin.x * dt; q.o.rotation.y += q.spin.y * dt; q.o.rotation.z += q.spin.z * dt; } }
    const j = calm * (thrust * 0.0016 + (on && boot < 0.3 ? 0.006 : 0)), c = this.camera; const lean = w.phase === 'handle' ? Math.min(1, w.t / 2) * 0.02 + w.pull * 0.015 : 0;
    c.position.set((this.tall ? 0 : 0.18) + calm * 0.012 * Math.sin(now * 0.33) + j * Math.sin(now * 71), 0.06 - lean + calm * 0.009 * Math.sin(now * 0.26 + 1) + j * Math.sin(now * 83), this.tall ? 0.46 : 0.15); c.up.set(0.07 * Math.cos(now * 0.1 * calm), 1, 0); c.lookAt(this.tall ? 0 : 0.05, this.tall ? -0.16 : -0.10, -1.5); c.updateMatrixWorld();
  }
  dispose() { this.off.forEach((f) => f()); this.tex.forEach((t) => t.dispose()); this.sun.shadow.map?.dispose(); this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const a = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(a) ? a : a ? [a] : []).forEach((x) => x.dispose()); }); }
}
