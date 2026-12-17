// The navigator, strapped into the pilot's seat and seen from behind, dark against
// the window. The player never sees a face, and the figure matches none of the four
// crew, who are still in cryo here. The body is sculpted by scripts/make_navigator.py.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import bodyUrl from '../assets/cabin/navigator.bin?url';

function unpack(buf: ArrayBuffer) {
  const head = new Uint32Array(buf, 0, 1)[0], counts = new Uint32Array(buf, 4, head * 2), out: THREE.BufferGeometry[] = []; let at = 4 + head * 8; const pad = () => { at += -at & 3; };
  for (let i = 0; i < head; i++) {
    const nv = counts[i * 2], ni = counts[i * 2 + 1], q = new Int16Array(buf, at, nv * 3); at += nv * 6; pad(); const n = new Int8Array(buf, at, nv * 3); at += nv * 3; pad();
    const ix = nv < 65536 ? new Uint16Array(buf, at, ni) : new Uint32Array(buf, at, ni); at += ix.byteLength; pad();
    const p = new Float32Array(nv * 3); for (let k = 0; k < p.length; k++) p[k] = q[k] / 32000;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); out.push(g);
  }
  return out;
}

/** The group is usable at once; the body appears in it when its file arrives. */
export function makeNavigator() {
  const mat = (color: number, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const jacket = mat(0x3b4046, 0.82), skin = mat(0x7a5240, 0.6), hair = mat(0x1c1613, 0.62), shell = mat(0x1b1e22, 0.42, 0.25), pad = mat(0x24272b, 0.78), steel = mat(0x8d9298, 0.35, 0.9), strap = mat(0x5a4a34, 0.9);
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], to: THREE.Object3D = g) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const tube = (pts: [number, number, number][], r: number, m: THREE.Material, to: THREE.Object3D = g) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 48, r, 10), m, [0, 0, 0], [0, 0, 0], to);

  void fetch(bodyUrl).then((r) => r.arrayBuffer()).then((buf) => {
    if (g.userData.gone) return;
    const [coat, flesh, locks] = unpack(buf); add(coat, jacket); add(flesh, skin); add(locks, hair);
  }).catch(() => { /* the seat alone still reads as the cabin */ });

  // Headset: a thin band over the hair, a cup on each ear, a boom to the mouth.
  const band: [number, number, number][] = []; for (let i = 0; i <= 14; i++) { const a = (-0.06 + (i / 14) * 1.12) * Math.PI; band.push([Math.cos(a) * 0.098, 0.800 + Math.sin(a) * 0.124, 0.010]); } tube(band, 0.0048, steel);
  for (const s of [-1, 1]) {
    const cup = new THREE.LatheGeometry([[0, 0.030], [0.022, 0.029], [0.031, 0.023], [0.034, 0.013], [0.035, 0.004], [0.031, 0], [0.030, -0.010], [0.022, -0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 40); const o = add(cup, shell, [0.090 * s, 0.774, 0.004], [0, 0, (-Math.PI / 2) * s]); o.scale.set(1.16, 1, 0.98);
    add(new THREE.TorusGeometry(0.021, 0.0018, 8, 32), steel, [0.1185 * s, 0.774, 0.004], [0, Math.PI / 2, 0]);
  }
  tube([[-0.112, 0.762, -0.012], [-0.108, 0.738, -0.050], [-0.088, 0.722, -0.092], [-0.056, 0.716, -0.112]], 0.0030, shell); add(new THREE.SphereGeometry(0.008, 14, 10), pad, [-0.052, 0.716, -0.113]);
  tube([[0.112, 0.750, 0.012], [0.114, 0.690, 0.030], [0.098, 0.610, 0.060], [0.104, 0.540, 0.095], [0.120, 0.440, 0.140]], 0.0034, shell);

  // The seat: a shaped shell with padding, belts coming over the shoulders, and arm rests.
  const back = new THREE.Shape(); back.moveTo(-0.185, -0.16); back.bezierCurveTo(-0.235, 0.05, -0.240, 0.24, -0.205, 0.36); back.bezierCurveTo(-0.180, 0.43, -0.120, 0.455, -0.095, 0.505); back.bezierCurveTo(-0.085, 0.535, -0.060, 0.545, 0, 0.545);
  back.bezierCurveTo(0.060, 0.545, 0.085, 0.535, 0.095, 0.505); back.bezierCurveTo(0.120, 0.455, 0.180, 0.43, 0.205, 0.36); back.bezierCurveTo(0.240, 0.24, 0.235, 0.05, 0.185, -0.16); back.closePath();
  const slab = (depth: number, bevel: number) => new THREE.ExtrudeGeometry(back, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 28 });
  add(slab(0.035, 0.022), shell, [0, 0, 0.168], [0.10, 0, 0]); const cushion = add(slab(0.02, 0.026), pad, [0, 0.012, 0.130], [0.10, 0, 0]); cushion.scale.set(0.90, 0.95, 1);
  for (const x of [-1, 1]) { tube([[0.105 * x, -0.14, 0.232], [0.135 * x, 0.06, 0.226], [0.130 * x, 0.24, 0.206], [0.072 * x, 0.40, 0.188], [0.050 * x, 0.50, 0.178]], 0.0042, steel); // a welded rib down each side of the shell
    add(new RoundedBoxGeometry(0.046, 0.012, 0.05, 3, 0.004), steel, [0.075 * x, 0.452, 0.222], [0.3, 0, 0]);
    const belt = new THREE.CatmullRomCurve3([[0.074, 0.440, 0.215], [0.074, 0.520, 0.170], [0.082, 0.562, 0.075], [0.092, 0.560, 0.000], [0.092, 0.500, -0.085], [0.080, 0.380, -0.140]].map(([a, b, c]) => new THREE.Vector3(a * x, b, c))), web = new THREE.Shape(); web.moveTo(-0.0022, -0.021); web.lineTo(0.0022, -0.021); web.lineTo(0.0022, 0.021); web.lineTo(-0.0022, 0.021); web.closePath();
    add(new THREE.ExtrudeGeometry(web, { steps: 40, bevelEnabled: false, extrudePath: belt }), strap);
    add(new RoundedBoxGeometry(0.062, 0.034, 0.30, 5, 0.014), pad, [0.275 * x, 0.128, -0.11]); add(new RoundedBoxGeometry(0.03, 0.22, 0.05, 3, 0.01), shell, [0.275 * x, 0.02, 0.0]); }
  // The lever under the right hand.
  add(new THREE.CylinderGeometry(0.010, 0.012, 0.13, 18), steel, [0.252, 0.178, -0.312], [-0.18, 0, 0]); add(new RoundedBoxGeometry(0.034, 0.048, 0.034, 5, 0.013), shell, [0.252, 0.256, -0.326], [-0.18, 0, 0]);
  add(new THREE.CylinderGeometry(0.045, 0.065, 0.5, 28), shell, [0, -0.40, 0.04]);
  return g;
}
