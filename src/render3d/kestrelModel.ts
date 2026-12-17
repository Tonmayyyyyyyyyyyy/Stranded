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

/** The Kestrel's engine flame (same look as the landing scene). Add `group` to the ship body. */
export function makeEngineFlame(size = 1, opts: { glow?: boolean; light?: boolean } = {}) {
  const withGlow = opts.glow ?? true, withLight = opts.light ?? true;
  const shader = (frag: string) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uI: { value: 0 }, uT: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: frag,
  });
  const flameMat = shader(`varying vec2 vUv; uniform float uI; uniform float uT; void main(){ float along = clamp(1.-vUv.y, 0., 1.);
    float flick = .75+.25*sin(uT*47.+vUv.x*31.+along*13.)*sin(uT*23.-along*9.);
    float a = pow(1.-along,1.25)*uI*flick*.85;
    vec3 c = mix(vec3(1.,.86,.55), vec3(1.,.38,.08), smoothstep(.05,.7,along)); gl_FragColor = vec4(c*a*1.7, a); }`);
  const coreMat = shader(`varying vec2 vUv; uniform float uI; uniform float uT; void main(){ float along = clamp(1.-vUv.y, 0., 1.); float a = pow(1.-along,2.5)*uI*(.9+.1*sin(uT*90.));
    gl_FragColor = vec4(vec3(.85,.92,1.)*a*2.2, a); }`);
  const group = new THREE.Group();
  const fg = new THREE.ConeGeometry(1.25, 11, 32, 12, true); fg.translate(0, -5.5 - 1.0, 0);
  group.add(new THREE.Mesh(fg, flameMat));
  const cg = new THREE.ConeGeometry(0.5, 4.5, 24, 6, true); cg.translate(0, -2.25 - 1.0, 0);
  group.add(new THREE.Mesh(cg, coreMat));
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,230,190,1)'); gr.addColorStop(.3, 'rgba(255,150,60,.55)'); gr.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.position.y = -2.5; glow.scale.setScalar(9); glow.visible = withGlow; group.add(glow);
  const light = new THREE.PointLight(0xff8a3a, 0, 90, 1.6); light.position.y = -6; group.add(light);
  const set = (thrust: number, t: number) => {
    flameMat.uniforms.uI.value = thrust; flameMat.uniforms.uT.value = t;
    coreMat.uniforms.uI.value = thrust; coreMat.uniforms.uT.value = t;
    group.visible = thrust > 0.02;
    group.scale.set(size, size * (0.5 + 0.7 * thrust + 0.06 * Math.sin(t * 31)), size);
    glow.scale.setScalar(7 + 4 * thrust + Math.sin(t * 40) * 0.6);
    light.intensity = withLight ? 900 * thrust * size * size * (0.85 + 0.15 * Math.sin(t * 53)) : 0;
  };
  return { group, set };
}
