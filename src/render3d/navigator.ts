// The navigator, seen from behind in a closed suit: no face, name or build that
// could belong to anyone but the player. The four crew are still in cryo here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { airy, type Air } from './landingSky';

export function makeNavigator(air?: Air) {
  const mat = (c: number, r = 0.85, m = 0) => { const q = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); return air ? airy(q, air) : q; };
  const cloth = mat(0xa9a59b), dark = mat(0x2b2e33, 0.6), amber = mat(0xd98a2b, 0.7), shell = mat(0xd2cfc7, 0.4), metal = mat(0x8d9298, 0.4, 0.8);
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number], rot: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1], to: THREE.Object3D = g) => {
    const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...rot); o.scale.set(...s); o.castShadow = o.receiveShadow = true; to.add(o); return o;
  };
  const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 16);
  for (const s of [-1, 1]) {
    const fz = s > 0 ? 0.05 : -0.04; // weight on one leg
    add(new RoundedBoxGeometry(0.14, 0.11, 0.3, 4, 0.045), dark, [0.175 * s, 0.06, fz - 0.03]);
    add(cap(0.076, 0.3), cloth, [0.165 * s, 0.3, fz], [0, 0, 0.05 * s]);
    add(cap(0.096, 0.27), cloth, [0.13 * s, 0.68, fz * 0.5], [0, 0, 0.11 * s]);
    add(new THREE.TorusGeometry(0.094, 0.018, 8, 20), dark, [0.152 * s, 0.49, fz], [Math.PI / 2, 0, 0]);
    add(new THREE.TorusGeometry(0.113, 0.02, 8, 20), amber, [0.136 * s, 0.63, fz * 0.6], [Math.PI / 2, 0, 0]);
    add(cap(0.078, 0.2), cloth, [0.285 * s, 1.24, 0.01], [0.06, 0, 0.16 * s]);
    add(cap(0.066, 0.2), cloth, [0.335 * s, 0.97, -0.03], [-0.16, 0, 0.06 * s]);
    add(new THREE.TorusGeometry(0.08, 0.018, 8, 20), amber, [0.3 * s, 1.16, 0.005], [Math.PI / 2, 0.12 * s, 0]);
    add(new THREE.SphereGeometry(0.066, 14, 10), dark, [0.345 * s, 0.8, -0.055], [0, 0, 0], [0.85, 1.15, 0.95]);
    add(new THREE.SphereGeometry(0.105, 16, 12), cloth, [0.235 * s, 1.385, 0]);
  }
  add(cap(0.185, 0.3), cloth, [0, 1.17, 0], [0, 0, 0], [1.12, 1, 0.82]);
  add(new THREE.CylinderGeometry(0.195, 0.2, 0.06, 24), dark, [0, 0.93, 0], [0, 0, 0], [1.1, 1, 0.85]);
  // Life-support pack (the side we see): a soft shell with tanks, vents, hoses and a status light.
  const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r);
  add(box(0.38, 0.5, 0.17, 0.06), shell, [0, 1.22, 0.2]); add(box(0.3, 0.17, 0.05, 0.02), dark, [0, 1.36, 0.275]);
  for (let i = 0; i < 4; i++) add(box(0.22, 0.012, 0.02, 0.005), metal, [0, 1.31 + i * 0.033, 0.3]);
  for (const x of [-1, 1]) { add(cap(0.046, 0.17), metal, [0.105 * x, 1.13, 0.285]); add(new THREE.TorusGeometry(0.048, 0.009, 8, 20), amber, [0.105 * x, 1.17, 0.285], [Math.PI / 2, 0, 0]);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.1 * x, 1.45, 0.26), new THREE.Vector3(0.15 * x, 1.55, 0.2), new THREE.Vector3(0.13 * x, 1.53, 0.1)]), 14, 0.014, 8), dark, [0, 0, 0]);
    add(box(0.05, 0.36, 0.02, 0.008), dark, [0.12 * x, 1.28, -0.155]); }
  add(box(0.05, 0.02, 0.01, 0.004), new THREE.MeshBasicMaterial({ color: 0x6fe0a8 }), [0.1, 1.405, 0.302]);
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 1.6, 0); g.add(head);
  add(new THREE.CylinderGeometry(0.13, 0.15, 0.07, 24), metal, [0, -0.12, 0], undefined, undefined, head);
  add(new THREE.SphereGeometry(0.165, 28, 20), shell, [0, 0.03, 0], [0, 0, 0], [0.96, 1.05, 1.04], head);
  add(new THREE.SphereGeometry(0.15, 24, 16), mat(0x14100a, 0.08, 0.9), [0, 0.035, -0.045], [0, 0, 0], [0.97, 0.82, 1], head);
  add(new THREE.TorusGeometry(0.163, 0.007, 8, 40), amber, [0, 0.035, 0.0], [0, Math.PI / 2, 0], undefined, head);
  for (const x of [-1, 1]) add(new THREE.CylinderGeometry(0.035, 0.04, 0.03, 18), dark, [0.158 * x, 0.02, 0.01], [0, 0, Math.PI / 2], undefined, head);
  return g;
}
