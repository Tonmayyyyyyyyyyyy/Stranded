// Dev-only: renders the Kestrel GLB into flat sprites for the 2D game views.
// Run in the dev server (see scripts/kestrel/bake_sprites.py). Not part of the app bundle.
import * as THREE from 'three';
import { loadKestrel } from '../../src/render3d/kestrelModel';

export type Variant = 'landed' | 'flight' | 'shield';
export interface Baked { url: string; w: number; h: number; anchors: Record<string, [number, number]> }

export async function bake(variant: Variant, lightSide: 1 | -1, w = 384, h = 576): Promise<Baked> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h, false); renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  // Soft environment: pale sky above, warm ground below, for believable metal.
  const pm = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; void main(){ vec3 sky = vec3(.55,.62,.72), ground = vec3(.32,.24,.17); gl_FragColor = vec4(mix(ground, sky, smoothstep(-.25,.35,vD.y)), 1.); }`,
  })));
  scene.environment = pm.fromScene(env, 0.02).texture; scene.environmentIntensity = 0.8;
  const key = new THREE.DirectionalLight(0xfff0dc, 3.0); key.position.set(-6 * lightSide, 5, 6); scene.add(key);
  scene.add(new THREE.HemisphereLight(0xb8c8dc, 0x5a4232, 0.9));

  const model = await loadKestrel();
  const find = (n: string) => model.getObjectByName(n);
  const legsOut = variant === 'landed';
  find('LegsDeployed')!.visible = legsOut;
  const stowed = find('LegsStowed'); if (stowed) stowed.visible = !legsOut;
  find('HeatShield')!.visible = variant === 'shield';
  const bell = find('Bell'); if (bell) bell.visible = variant !== 'shield';
  // Same turn as the landing scene, so the hull reads as 3D from the side.
  const holder = new THREE.Group(); holder.rotation.y = 0.9; holder.add(model); scene.add(holder);
  holder.updateWorldMatrix(true, true);

  const box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const viewH = size.y * 1.04, viewW = viewH * w / h;
  const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2, -viewH / 2, 0.1, 200);
  cam.position.set(mid.x, mid.y, 60); cam.lookAt(mid.x, mid.y, 0); cam.updateMatrixWorld();
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');

  const px = (v: THREE.Vector3): [number, number] => { const p = v.clone().project(cam); return [Math.round((p.x + 1) / 2 * w * 10) / 10, Math.round((1 - p.y) / 2 * h * 10) / 10]; };
  // Anchors come from visible geometry only (the frame above deliberately includes every part,
  // so all variants share one scale and position).
  const vbox = (root: THREE.Object3D) => {
    const b = new THREE.Box3();
    root.traverseVisible((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)); } });
    return b;
  };
  const seen = vbox(holder);
  const anchors: Record<string, [number, number]> = { nose: px(new THREE.Vector3(mid.x, seen.max.y, 0)), base: px(new THREE.Vector3(mid.x, seen.min.y, 0)) };
  const at = (n: string, pick: 'min' | 'center') => {
    const o = find(n); if (!o || !o.visible) return;
    const b = vbox(o);
    anchors[n] = px(pick === 'min' ? new THREE.Vector3(b.getCenter(new THREE.Vector3()).x, b.min.y, 0) : b.getCenter(new THREE.Vector3()));
  };
  at('Bell', 'min'); at('NavRed', 'center'); at('NavGreen', 'center');
  renderer.dispose(); pm.dispose();
  return { url, w, h, anchors };
}
