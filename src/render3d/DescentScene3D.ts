// The opening's descent and landing in 3D. The flight stays the 2D side-view
// simulation: the ship moves in the plane z = 0 and the ground it can touch
// is terrain.height(x) on that plane, built here exactly. Terrain behind
// (z < 0) is decoration that rises into hills; terrain in front (z > 0)
// falls away so it never hides the ship. Presentation only.
import * as THREE from 'three';
import { dotTexture, loadKestrel } from './kestrelModel';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export interface DescentLook {
  height: (x: number) => number;
  features: { x0: number; x1: number; kind: string }[];
  ground: [string, string]; // lit, dark (CSS hex)
  sky: [string, string, string]; // zenith, mid, horizon
  sunAltitude: number; // rad
  sunSide: number; // -1..1: sun to the left (-) or right (+) of the view
  seed: number;
  reducedMotion: boolean;
  onLost?: () => void;
}

export interface DescentIn {
  x: number; y: number; vx: number; vy: number; th: number; // ship state (m, m/s, rad; th clockwise from up)
  thrust: number; // 0..1
  chute: 'stowed' | 'open' | 'torn' | 'cut';
  legs: number; // 0..1
  shake: number;
  landed: boolean;
  /** Seconds since the heat shield separated (shown falling away for a few seconds). */
  sinceShield: number;
  /** Opening: a fixed low camera at true scale for the short powered touchdown. */
  cinematic?: boolean;
  /** 0..1: dust in the air. Reddens the sky and haze, and blows dust across the view. */
  storm?: number;
  /** Cinematic: seconds since the landing began. Early on the camera keeps the entry's framing. */
  cineT?: number;
  now: number;
}

const COLS = 220, ROWS = 90;

function hash(x: number, z: number, s: number) {
  const v = Math.sin(x * 12.9898 + z * 78.233 + s * 37.719) * 43758.5453;
  return v - Math.floor(v);
}
function vnoise(x: number, z: number, s: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm2(x: number, z: number, s: number) {
  let a = 0.5, f = 1, t = 0;
  for (let i = 0; i < 5; i++) { t += a * vnoise(x * f, z * f, s + i * 17); f *= 2.03; a *= 0.5; }
  return t;
}

export class DescentScene3D {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.5, 200000);
  private composer: EffectComposer;
  private terrain: THREE.Mesh;
  private terrainGeo: THREE.BufferGeometry;
  private built = { x: NaN, span: 0 };
  private ship = new THREE.Group();
  private body = new THREE.Group();
  private legsDeployed: THREE.Object3D | null = null;
  private legsStowed: THREE.Object3D | null = null;
  private shield: THREE.Object3D | null = null;
  private flame: THREE.Group;
  private flameMat: THREE.ShaderMaterial;
  private coreMat!: THREE.ShaderMaterial;
  private fireGlow!: THREE.Sprite;
  private fireLight!: THREE.PointLight;
  private cineCam: THREE.Vector3 | null = null;
  private chute: THREE.Group;
  private dust: THREE.Points;
  private dustData: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private skyMat: THREE.ShaderMaterial;
  private sunDir: THREE.Vector3;
  private resizeObs: ResizeObserver;
  private camAt = new THREE.Vector3();
  private disposed = false;
  private narrowView = false;
  private fogBase!: THREE.Color;
  private stormMotes!: THREE.Points;
  private moteData: Float32Array = new Float32Array(0);
  private curtains: { sprite: THREE.Sprite; speed: number; base: THREE.Vector3; w: number }[] = [];

  constructor(private host: HTMLElement, private look: DescentLook) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'scene3d-canvas';
    this.renderer.domElement.addEventListener('webglcontextlost', () => look.onLost?.());
    host.appendChild(this.renderer.domElement);

    const alt = Math.max(0.06, look.sunAltitude);
    this.sunDir = new THREE.Vector3((look.sunSide >= 0 ? 1 : -1) * Math.cos(alt) * 0.75, Math.max(0.35, Math.sin(alt)), 0.55 * Math.cos(alt)).normalize();
    const sky = look.sky.map((c) => new THREE.Color(c));
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uZ: { value: sky[0] }, uM: { value: sky[1] }, uH: { value: sky[2] }, uSun: { value: this.sunDir }, uStorm: { value: 0 } },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 vD; uniform vec3 uZ; uniform vec3 uM; uniform vec3 uH; uniform vec3 uSun; uniform float uStorm;
        void main(){ float h = clamp(vD.y,0.,1.); vec3 c = mix(uH, uM, smoothstep(0.,.18,h)); c = mix(c, uZ, smoothstep(.18,.7,h));
          // Dust in the air: ochre at the horizon, rust overhead, with soft bands of thicker dust.
          vec3 dust = mix(vec3(.86,.42,.19), vec3(.46,.17,.09), smoothstep(0.,.6,h));
          float bands = .85 + .15*sin(vD.x*9. + vD.z*5. + h*14.);
          c = mix(c, dust*bands, uStorm*(.97 - .15*h));
          float s = max(dot(vD, uSun), 0.);
          c += vec3(1.,.93,.8)*pow(s, 900.)*6.*(1. - .8*uStorm);
          c += mix(vec3(1.,.93,.8), vec3(1.,.66,.38), uStorm)*pow(s, 10.)*(.25 + .5*uStorm);
          gl_FragColor = vec4(c,1.); }`,
    });
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(150000, 32, 16), this.skyMat);
    skyMesh.frustumCulled = false;
    this.scene.add(skyMesh);
    this.fogBase = sky[2].clone().lerp(sky[1], 0.3);
    this.scene.fog = new THREE.FogExp2(this.fogBase.clone(), 0.00009);
    this.buildStorm();

    const sun = new THREE.DirectionalLight(0xfff0dc, 3.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 400;
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40 });
    sun.shadow.bias = -0.0005;
    this.scene.add(sun); this.scene.add(sun.target);
    this.sunLight = sun;
    this.scene.add(new THREE.HemisphereLight(sky[1], new THREE.Color(look.ground[0]), 1.1));

    // Terrain: rebuilt around the ship as it moves and as the view widens.
    this.terrainGeo = new THREE.BufferGeometry();
    const n = (COLS + 1) * (ROWS + 1);
    this.terrainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.terrainGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const idx: number[] = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const a = r * (COLS + 1) + c, b = a + 1, d = a + COLS + 1, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
    this.terrainGeo.setIndex(idx);
    this.terrain = new THREE.Mesh(this.terrainGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false }));
    this.terrain.receiveShadow = true;
    this.terrain.frustumCulled = false;
    this.scene.add(this.terrain);

    // Ship.
    this.scene.add(this.ship);
    this.ship.add(this.body);
    this.body.add(this.placeholder());
    this.loadModel();
    // Engine flame: a soft additive cone below the bell.
    this.flameMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uI: { value: 0 }, uT: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uI; uniform float uT; void main(){ float along = 1.-vUv.y;
        float flick = .75+.25*sin(uT*47.+vUv.x*31.+along*13.)*sin(uT*23.-along*9.);
        float a = pow(1.-along,1.25)*uI*flick*.85;
        vec3 c = mix(vec3(1.,.86,.55), vec3(1.,.38,.08), smoothstep(.05,.7,along)); gl_FragColor = vec4(c*a*1.7, a); }`,
    });
    const fg = new THREE.ConeGeometry(1.25, 11, 32, 12, true); fg.translate(0, -5.5 - 1.0, 0);
    this.flame = new THREE.Group();
    this.flame.add(new THREE.Mesh(fg, this.flameMat));
    const coreMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uI: { value: 0 }, uT: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uI; uniform float uT; void main(){ float along = 1.-vUv.y; float a = pow(1.-along,2.5)*uI*(.9+.1*sin(uT*90.));
        gl_FragColor = vec4(vec3(.85,.92,1.)*a*2.2, a); }`,
    });
    this.coreMat = coreMat;
    const cg = new THREE.ConeGeometry(0.5, 4.5, 24, 6, true); cg.translate(0, -2.25 - 1.0, 0);
    this.flame.add(new THREE.Mesh(cg, coreMat));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,230,190,1)'); gr.addColorStop(.3, 'rgba(255,150,60,.55)'); gr.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv); })(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.position.y = -2.5; glow.scale.setScalar(9);
    this.flame.add(glow);
    this.fireGlow = glow;
    this.fireLight = new THREE.PointLight(0xff8a3a, 0, 90, 1.6);
    this.fireLight.position.y = -6;
    this.flame.add(this.fireLight);
    this.body.add(this.flame);
    // Parachute: canopy plus lines.
    this.chute = new THREE.Group();
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(6.5, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2.6),
      new THREE.MeshStandardMaterial({ color: 0xe8783c, roughness: 0.8, side: THREE.DoubleSide }));
    canopy.position.y = 15; canopy.castShadow = true;
    const stripes = new THREE.Mesh(new THREE.SphereGeometry(6.55, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2.6),
      new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.8, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5,
        alphaMap: (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 4; const g = cv.getContext('2d')!; for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(i * 8, 0, 8, 4); } return new THREE.CanvasTexture(cv); })() }));
    stripes.position.y = 15;
    this.chute.add(canopy, stripes);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xd8d8d0, transparent: true, opacity: 0.7 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, rr = 6.5 * Math.sin(Math.PI / 2.6);
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 7, 0), new THREE.Vector3(Math.cos(a) * rr, 15 + 6.5 * Math.cos(Math.PI / 2.6), Math.sin(a) * rr)]);
      this.chute.add(new THREE.Line(g, lineMat));
    }
    this.chute.visible = false;
    this.ship.add(this.chute);
    // Dust.
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1500 * 3), 3)); dg.setDrawRange(0, 0);
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: new THREE.Color(look.ground[0]).lerp(new THREE.Color('#e8d6bd'), 0.35), size: 4.5, map: dotTexture(), transparent: true, opacity: 0.22, depthWrite: false }));
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.5, 0.88));
    this.composer.addPass(new OutputPass());
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
  }
  private sunLight: THREE.DirectionalLight;

  private placeholder() {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) { const z = (i / 24) * 6.7; const t = Math.max(0, (z - 0.95) / 6.25); pts.push(new THREE.Vector2(1.85 * Math.pow(Math.max(0, 1 - Math.pow(t, 1.75)), 0.7), z)); }
    const g = new THREE.Group(); g.name = 'placeholder';
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshStandardMaterial({ color: 0xc8cbcd, roughness: 0.5 }));
    m.castShadow = true; g.add(m); return g;
  }
  private loadModel() {
    void loadKestrel().then((m) => {
      if (this.disposed) return;
      const sh = m.getObjectByName('HeatShield');
      if (sh) { sh.removeFromParent(); sh.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (mm?.isMeshStandardMaterial) { mm.emissive = new THREE.Color(1, 0.4, 0.12); mm.emissiveIntensity = 1.5; } }); this.shield = sh; this.scene.add(sh); sh.visible = false; }
      this.legsDeployed = m.getObjectByName('LegsDeployed') ?? null;
      this.legsStowed = m.getObjectByName('LegsStowed') ?? null;
      m.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) { mesh.castShadow = true; mesh.receiveShadow = true; } });
      this.body.getObjectByName('placeholder')?.removeFromParent();
      this.body.add(m);
    }).catch(() => {});
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.fov = w / h < 0.8 ? 62 : 50; this.camera.updateProjectionMatrix();
    this.narrowView = w / h < 0.8;
  }

  /** Height of the decorative ground at (x, z); exactly the flight's ground on z = 0. */
  private groundAt(x: number, z: number) {
    const h0 = this.look.height(x + (z < 0 ? fbm2(x / 400, z / 400, this.look.seed + 6) * Math.min(1, -z / 30) * 160 : 0));
    if (z > 0) return this.look.height(x + fbm2(x / 400, z / 400, this.look.seed + 4) * Math.min(1, z / 30) * 120) - z * 0.05; // falls gently away toward the camera
    const back = -z;
    const near = Math.min(1, back / 40); // small relief right behind the flight line
    const far = Math.max(0, Math.min(1, (back - 250) / 1400)); // big hills only well behind it
    const ramp = far * far * (3 - 2 * far);
    const hills = Math.max(0, fbm2(x / 1400, back / 1400, this.look.seed) * 420 + 60) + fbm2(x / 220, back / 220, this.look.seed + 5) * 30;
    return h0 + ramp * hills + near * fbm2(x / 35, back / 35, this.look.seed + 9) * 2.2 + near * (1 - ramp) * fbm2(x / 260, back / 260, this.look.seed + 2) * 12;
  }

  private build(cx: number, span: number) {
    const pos = this.terrainGeo.getAttribute('position') as THREE.BufferAttribute;
    const col = this.terrainGeo.getAttribute('color') as THREE.BufferAttribute;
    const lit = new THREE.Color(this.look.ground[0]), dark = new THREE.Color(this.look.ground[1]);
    const ice = new THREE.Color('#d7ecf7'), flat = lit.clone().lerp(new THREE.Color('#ffffff'), 0.08);
    const tmp = new THREE.Color();
    const depth = span * 3, front = span * 1.1;
    for (let r = 0; r <= ROWS; r++) {
      // Rows packed near z = 0 so the flight line is finely sampled.
      const t = r / ROWS;
      const z = t < 0.3 ? front * Math.pow(1 - t / 0.3, 1.6) : -depth * Math.pow((t - 0.3) / 0.7, 1.8);
      for (let c = 0; c <= COLS; c++) {
        const x = cx - span + (2 * span * c) / COLS;
        const y = this.groundAt(x, z);
        const i = r * (COLS + 1) + c;
        pos.setXYZ(i, x, y, z);
        const k = 0.5 + 0.5 * fbm2(x / 70, z / 70, this.look.seed + 3);
        const big = 0.5 + 0.5 * fbm2(x / 600, z / 600, this.look.seed + 7);
        tmp.copy(dark).lerp(lit, 0.35 + 0.45 * k + 0.2 * big);
        const rise = Math.max(0, Math.min(1, (y - this.look.height(x)) / 300));
        tmp.lerp(dark, rise * 0.35);
        if (Math.abs(z) < 60) for (const f of this.look.features) {
          if (x >= f.x0 && x <= f.x1) { if (f.kind === 'ice') tmp.lerp(ice, 0.75); else if (f.kind === 'flat') tmp.lerp(flat, 0.3); }
        }
        col.setXYZ(i, tmp.r, tmp.g, tmp.b);
      }
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    this.terrainGeo.computeVertexNormals();
    this.built = { x: cx, span };
  }

  /** Renders one frame and returns a projector from flight-plane (x, y) to screen (0..1). */
  frame(f: DescentIn, dt: number) {
    const t = f.now / 1000;
    const ground = this.look.height(f.x);
    const h = Math.max(0, f.y - ground);
    // Camera distance grows with height; low down it closes in on the landing site.
    const dist = Math.max(22, Math.min(9000, (h + 18) * 1.9));
    // The cinematic keeps one terrain patch from 300 m to touchdown, so it never rebuilds mid-shot.
    const span = f.cinematic ? 900 : Math.max(260, dist * 2.4);
    if (Number.isNaN(this.built.x) || Math.abs(f.x - this.built.x) > this.built.span * 0.35 || span > this.built.span * 1.6 || span < this.built.span * 0.45) this.build(f.x, span);

    this.ship.position.set(f.x, f.y, 0);
    this.ship.rotation.set(0, 0, -f.th);
    // Like the 2D view, the craft is drawn larger high up so it stays readable; true size near the ground.
    this.ship.scale.setScalar(f.cinematic ? 1 : Math.max(1, dist / 75));
    this.body.rotation.y = 0.9;
    this.body.position.y = 1.35 * Math.min(1, f.legs);
    this.flameMat.uniforms.uI.value = f.thrust; this.flameMat.uniforms.uT.value = t;
    this.coreMat.uniforms.uI.value = f.thrust; this.coreMat.uniforms.uT.value = t;
    this.flame.visible = f.thrust > 0.02;
    this.flame.scale.set(1, 0.5 + 0.7 * f.thrust + 0.06 * Math.sin(t * 31), 1);
    this.fireGlow.scale.setScalar(7 + 4 * f.thrust + Math.sin(t * 40) * 0.6);
    this.fireLight.intensity = 900 * f.thrust * (0.85 + 0.15 * Math.sin(t * 53));
    this.chute.visible = f.chute === 'open' && !f.landed;
    if (this.chute.visible) this.chute.rotation.set(Math.sin(t * 0.7) * 0.05, 0, f.th + Math.sin(t * 0.9) * 0.06);
    if (this.shield) {
      const st = f.sinceShield;
      this.shield.visible = st >= 0 && st < 7;
      if (this.shield.visible) {
        const s = this.ship.scale.x;
        this.shield.scale.setScalar(s);
        this.shield.position.set(f.x - 1.2 * st * s, f.y - (0.8 * st + 1.6 * st * st) * s, -0.6 * st * s);
        this.shield.rotation.set(0.9 * st, 0.3 * st, -f.th + 0.5 * st);
        this.shield.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (mm?.isMeshStandardMaterial) mm.emissiveIntensity = Math.max(0, 1.5 - st * 0.4); });
      }
    }
    if (this.legsDeployed) this.legsDeployed.visible = f.legs > 0.5;
    if (this.legsStowed) this.legsStowed.visible = f.legs <= 0.5;

    // Dust near the ground under thrust, and a burst on touchdown.
    if (f.thrust > 0.05 && h < (f.cinematic ? 70 : 40)) this.puff(f.x, ground, (f.cinematic ? 10 : 6) + f.thrust * (f.cinematic ? 30 : 14) * (1 - h / 70), f.cinematic ? 1.6 : 1);
    this.stepDust(dt);

    // Aim between the ship and the ground below it, so the landing site stays in view as we come down.
    const lift = f.chute === 'open' && !f.landed ? 10 * this.ship.scale.x : 0;
    // Look down toward the landing spot: the lower we are, the more the ground under the ship fills the view.
    const aimY = f.y + lift * 0.35 - Math.min(h * 0.62, dist * 0.34);
    const pull = this.narrowView ? 1.45 : 1;
    const want = new THREE.Vector3(f.x - dist * 0.1, aimY + dist * 0.2 * pull, dist * 0.98 * pull + lift * 1.5);
    this.camera.position.lerp(want, this.camAt.lengthSq() === 0 ? 1 : Math.min(1, dt * 9));
    const look = new THREE.Vector3(f.x, aimY, 0);
    if (this.camAt.lengthSq() === 0) this.camAt.copy(look); else this.camAt.lerp(look, Math.min(1, dt * 10));
    const k = this.look.reducedMotion ? 0 : f.shake * 0.4;
    this.camera.position.x += k * Math.sin(t * 41); this.camera.position.y += k * Math.sin(t * 57);
    if (f.cinematic) {
      this.cineCam ??= new THREE.Vector3(f.x - 32, ground + 7, 50);
      // First the entry scene's chase framing (same offset and lens), then settle to the low touchdown view.
      const ct = f.cineT ?? 99, n = this.narrowView ? 1.75 : 1;
      const mid = f.y + this.body.position.y + 3.3;
      // Settle by height, not time, so the ship never leaves the frame: chase above 120 m, low view by 30 m.
      const s0 = ct > 50 ? 1 : Math.max(0, Math.min(1, (120 - h) / 90)), blend = s0 * s0 * (3 - 2 * s0);
      const chase = new THREE.Vector3(f.x - 6 * n, mid + 3, 30 * n);
      this.camera.position.copy(chase).lerp(this.cineCam, blend);
      // Ride down with the ship: never more than ~12° below it, so the horizon stays in view.
      const flatC = Math.hypot(f.x - this.camera.position.x, this.camera.position.z);
      this.camera.position.y = Math.max(this.camera.position.y, mid - flatC * 0.21);
      this.camera.position.x += k * Math.sin(t * 41); this.camera.position.y += k * Math.sin(t * 57);
      // The aim lags the camera move, so the ship stays inside the frame while the camera drops.
      this.camAt.set(f.x, mid + 1.5, 0).lerp(new THREE.Vector3(f.x, ground + 21, 0), Math.pow(blend, 2.5));
      const fov0 = this.narrowView ? 52 : 38, fov1 = this.narrowView ? 62 : 50;
      const fov = fov0 + (fov1 - fov0) * blend;
      if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
      // Guarantee: the ship never sits higher than half-way up the top half of the frame.
      const cam = this.camera.position, flat = Math.hypot(f.x - cam.x, cam.z);
      const lim = 0.5 * (fov / 2) * Math.PI / 180;
      const shipUp = Math.atan2(mid - cam.y, flat), aimUp = Math.atan2(this.camAt.y - cam.y, flat);
      if (shipUp - aimUp > lim) this.camAt.y = cam.y + flat * Math.tan(shipUp - lim);
    } else if (Math.abs(this.camera.fov - (this.narrowView ? 62 : 50)) > 0.01) { this.camera.fov = this.narrowView ? 62 : 50; this.camera.updateProjectionMatrix(); }
    this.camera.lookAt(this.camAt);
    this.stepStorm(f, ground, dt, t);
    // Shadow camera follows the ship.
    this.sunLight.position.copy(this.ship.position).addScaledVector(this.sunDir, 200);
    this.sunLight.target.position.copy(this.ship.position);
    const storm = Math.max(0, Math.min(1, f.storm ?? 0));
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = 0.5 / Math.max(3000, dist * 12) * (1 + 5 * storm);
    fog.color.copy(this.fogBase).lerp(new THREE.Color(0.7, 0.34, 0.17), storm * 0.9);
    this.skyMat.uniforms.uStorm.value = storm;
    this.composer.render(dt);
    const cam = this.camera;
    return (x: number, y: number, z = 0) => { const v = new THREE.Vector3(x, y, z).project(cam); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, visible: v.z < 1 }; };
  }

  /** Build the ground and compile shaders ahead of time, off screen, so the first visible frame doesn't hitch. */
  warm(x: number) {
    const y = this.look.height(x) + 300;
    this.frame({ x, y, vx: 0, vy: -170, th: 0, thrust: 1, chute: 'stowed', legs: 1, shake: 0, landed: false, sinceShield: -1, cinematic: true, cineT: 0, storm: 0.8, now: 0 }, 0.016);
    this.dustData.length = 0;
  }

  /** Wind-blown dust grains around the ship, and dust curtains drifting across the horizon. */
  private buildStorm() {
    const n = 1800;
    this.moteData = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      this.moteData[i * 4] = (Math.random() - 0.5) * 260;
      this.moteData[i * 4 + 1] = Math.random() * 110;
      this.moteData[i * 4 + 2] = -70 + Math.random() * 110;
      this.moteData[i * 4 + 3] = 0.6 + Math.random() * 0.8;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.stormMotes = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(0.95, 0.66, 0.42), size: 1.1, map: dotTexture(), transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true }));
    this.stormMotes.frustumCulled = false;
    this.scene.add(this.stormMotes);
    // A soft, lumpy cloud texture for the curtains.
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const c = cv.getContext('2d')!;
    for (let i = 0; i < 40; i++) {
      const x = 30 + Math.random() * 196, y = 40 + Math.random() * 48, r = 18 + Math.random() * 34;
      const gr = c.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const tex = new THREE.CanvasTexture(cv);
    for (let i = 0; i < 16; i++) {
      const low = i >= 10;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(0.8, 0.42, 0.22), transparent: true, opacity: 0, depthWrite: false, fog: false }));
      const w = low ? 50 + Math.random() * 40 : 160 + Math.random() * 220;
      sp.scale.set(w, low ? w * 0.18 : w * 0.35, 1);
      const base = new THREE.Vector3((Math.random() - 0.5) * 900, low ? 2 + Math.random() * 5 : 10 + Math.random() * 70, low ? -30 - Math.random() * 60 : -180 - Math.random() * 420);
      this.curtains.push({ sprite: sp, speed: low ? 22 + Math.random() * 14 : 6 + Math.random() * 8, base, w });
      this.scene.add(sp);
    }
  }

  private stepStorm(f: DescentIn, ground: number, dt: number, t: number) {
    const storm = Math.max(0, Math.min(1, f.storm ?? 0));
    const on = storm > 0.01;
    this.stormMotes.visible = on;
    (this.stormMotes.material as THREE.PointsMaterial).opacity = 0.85 * storm;
    if (on) {
      const a = this.stormMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
      const n = this.moteData.length / 4, wind = 34 * storm;
      for (let i = 0; i < n; i++) {
        const k = i * 4, sp = this.moteData[k + 3];
        let x = this.moteData[k] + wind * sp * dt;
        if (x > 130) x -= 260;
        this.moteData[k] = x;
        const y = this.moteData[k + 1] + Math.sin(t * 1.3 + i) * 0.6;
        a.setXYZ(i, f.x + x, ground + y, this.moteData[k + 2]);
      }
      a.needsUpdate = true;
    }
    for (const c of this.curtains) {
      c.sprite.visible = on;
      if (!on) continue;
      c.base.x += c.speed * storm * dt;
      if (c.base.x > 450 + c.w / 2) c.base.x -= 900 + c.w;
      c.sprite.position.set(f.x + c.base.x, ground + c.base.y, c.base.z);
      (c.sprite.material as THREE.SpriteMaterial).opacity = storm * (c.base.z > -100 ? 0.4 : 0.6);
    }
  }

  puff(x: number, y: number, n: number, power: number) {
    for (let i = 0; i < n && this.dustData.length < 1500; i++) {
      const a = Math.random() * Math.PI * 2, s = (4 + Math.random() * 16) * power;
      this.dustData.push({ p: new THREE.Vector3(x + (Math.random() - 0.5) * 3, y + 0.3, (Math.random() - 0.5) * 3), v: new THREE.Vector3(Math.cos(a) * s, Math.random() * 3 * power, Math.sin(a) * s), life: 1.4 + Math.random() * 1.6 });
    }
  }
  private stepDust(dt: number) {
    for (const d of this.dustData) { d.p.addScaledVector(d.v, dt); d.v.multiplyScalar(1 - 1.4 * dt); d.v.y -= 0.6 * dt; d.life -= dt; }
    let w = 0; for (const d of this.dustData) if (d.life > 0) this.dustData[w++] = d; this.dustData.length = w;
    const a = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < w; i++) a.setXYZ(i, this.dustData[i].p.x, this.dustData[i].p.y, this.dustData[i].p.z);
    a.needsUpdate = true; this.dust.geometry.setDrawRange(0, w);
  }

  dispose() {
    this.disposed = true; this.resizeObs.disconnect(); this.composer.dispose(); this.renderer.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()); });
    this.renderer.domElement.remove();
  }
}
