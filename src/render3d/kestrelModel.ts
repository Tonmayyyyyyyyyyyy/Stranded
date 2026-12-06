// One download and parse of the Kestrel for both opening scenes; each scene gets its own copy.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = import.meta.env.BASE_URL ?? './';
let loading: Promise<THREE.Group> | null = null;

export function loadKestrel(): Promise<THREE.Group> {
  loading ??= new Promise((resolve, reject) => new GLTFLoader().load(`${BASE}models/kestrel.glb`, (g) => resolve(g.scene), undefined, reject));
  return loading.then((scene) => {
    const copy = scene.clone(true);
    // Materials are shared by clone(); give each scene its own so glow changes stay local.
    copy.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
    });
    return copy;
  });
}

/** Round, soft-edged points for dust and sparks. */
export function dotTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d')!; const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.5, 'rgba(255,255,255,.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
