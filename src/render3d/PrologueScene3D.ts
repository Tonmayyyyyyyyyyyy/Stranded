// The opening in 3D: the cabin during the fold, then space and entry. Purely
// presentation: it draws the state the prologue simulation already computes
// (attitude, entry altitude, heat) and returns where the ship is on screen so
// the 2D overlay can place markers on it.
import * as THREE from 'three';
import { loadKestrel } from './kestrelModel';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { CatalogStar } from '../engine/sky';
import { GRADE, makePlume } from './filmLook';
import { FoldCabin } from './foldCabin';
import { WakePods } from './wakePods';
import { WakeWindow } from './wakeWindow';
import { wrap, type WakeState } from '../game/wakeCabin';
import { galaxySky, R, SpacePlanet } from './spacePlanet';

export interface SceneLook {
  /** Planet colours: lit, mid, shadow (CSS hex). */
  planet: [string, string, string];
  /** Colour of the air (CSS hex) and its strength. */
  air: string;
  airStrength: number;
  stars: CatalogStar[];
  /** The system's Milky Way points: ecliptic (x, y, z, brightness). */
  milky: Float32Array;
  seed: number;
  reducedMotion: boolean;
  /** Smaller maps, no shadows on the hull, no edge smoothing. */
  low: boolean;
  /** Called if the GPU drops the WebGL context, so the game can fall back to 2D. */
  onLost?: () => void;
}

export interface FrameIn {
  stage: 'tumble' | 'stabilize' | 'deorbit' | 'entry';
  /** 2D attitude: 0 = nose up on screen, clockwise positive (canvas convention). */
  ang: number;
  /** Entry flight-path angle, degrees (negative = descending). */
  gamma: number;
  /** 0..1: shield heating. */
  heat: number;
  /** 0..1: 1 at the top of the air, 0 at shield separation. */
  alt01: number;
  thrust: number;
  rcs: number;
  shake: number;
  timelapse: boolean;
  /** Seconds since this stage began. */
  stageT: number;
  /** Opening only, 0..1 over the last stretch of entry: shield away, turn upright, engine on. */
  outro?: number;
  now: number;
}


const NOISE2 = /* glsl */ `
float h2(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
float wrapN(float a, float n, float z){ float x = a*n, i = floor(x); return mix(vn(vec2(mod(i,n),z)), vn(vec2(mod(i+1.,n),z)), smoothstep(0.,1.,fract(x))); }
`;

const UP = new THREE.Vector3(0, 1, 0);
interface Spark { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number }

/** Bright grains drawn as short lines along their own motion. */
class Streaks {
  readonly obj: THREE.LineSegments; data: Spark[] = []; private pos: THREE.BufferAttribute; private col: THREE.BufferAttribute;
  constructor(private max: number, private hot: THREE.Color, private len: number) {
    const g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(max * 6), 3); this.col = new THREE.BufferAttribute(new Float32Array(max * 6), 3); g.setAttribute('position', this.pos); g.setAttribute('color', this.col); g.setDrawRange(0, 0);
    this.obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.obj.frustumCulled = false;
  }
  add(p: THREE.Vector3, v: THREE.Vector3, life: number) { if (this.data.length < this.max) this.data.push({ p, v, life, max: life }); }
  step(dt: number, drag: number) {
    for (const d of this.data) { d.p.addScaledVector(d.v, dt); d.v.multiplyScalar(Math.max(0, 1 - drag * dt)); d.life -= dt; } this.data = this.data.filter((d) => d.life > 0);
    this.data.forEach((d, i) => { const k = Math.max(0, d.life / d.max), c = k * k * 6; this.pos.setXYZ(i * 2, d.p.x, d.p.y, d.p.z); this.pos.setXYZ(i * 2 + 1, d.p.x - d.v.x * this.len, d.p.y - d.v.y * this.len, d.p.z - d.v.z * this.len); this.col.setXYZ(i * 2, this.hot.r * c, this.hot.g * c * (0.4 + 0.6 * k), this.hot.b * c * k); this.col.setXYZ(i * 2 + 1, 0, 0, 0); });
    this.pos.needsUpdate = this.col.needsUpdate = true; this.obj.geometry.setDrawRange(0, this.data.length * 2);
  }
}

export class PrologueScene3D {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.5, 70000);
  private composer: EffectComposer; private render: RenderPass; private bloom: UnrealBloomPass; private grade: ShaderPass;
  private cabin: FoldCabin | null = new FoldCabin();
  private wakePods: WakePods | null = null; private wakeWindow: WakeWindow | null = null; private inside: RenderPass | null = null; private space = new THREE.PerspectiveCamera(61, 1.78, 0.5, 70000);
  private planet: SpacePlanet; private galaxy: ReturnType<typeof galaxySky>; private stars: THREE.Points;
  private sunLight: THREE.DirectionalLight; private bounce: THREE.DirectionalLight; private sunGlare: THREE.Mesh; private haze = new THREE.Color();
  private ship = new THREE.Group(); // positioned and turned by the flight
  private pivot = new THREE.Group(); // fixed 3/4 view + tumble wobble, about the ship's middle
  private body = new THREE.Group(); // the model, offset so its middle sits on the pivot
  private model: THREE.Object3D | null = null;
  private shieldMats: THREE.MeshStandardMaterial[] = []; private shieldObj: THREE.Object3D | null = null; private bell: THREE.Object3D | null = null;
  private shieldFall: { t0: number; p: THREE.Vector3 } | null = null;
  private engine = makePlume(); private burnJets: { plume: ReturnType<typeof makePlume>; holder: THREE.Group }[] = []; private rcsGlows: THREE.Sprite[] = [];
  private navRed: THREE.Object3D | null = null; private navGreen: THREE.Object3D | null = null;
  private plasma = new THREE.Group(); private plasmaMats: THREE.ShaderMaterial[] = []; private fire = new THREE.PointLight(0xff7a30, 0, 60, 1.5);
  private sparks = new Streaks(420, new THREE.Color(1, 0.62, 0.26), 0.022); private debris = new Streaks(260, new THREE.Color(1, 0.8, 0.55), 0.06);
  private env: THREE.WebGLRenderTarget | null = null;
  private resizeObs: ResizeObserver; private disposed = false;
  private sunDir = new THREE.Vector3(-0.36, 0.165, -0.92).normalize();
  private camPos = new THREE.Vector3(4, 3, 33); private roll = 0; private narrow = 1; private lean = 0;

  constructor(private host: HTMLElement, private look: SceneLook) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(look.low ? 1 : Math.min(window.devicePixelRatio || 1, 1.6)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = !look.low; r.shadowMap.type = THREE.PCFShadowMap; r.domElement.className = 'scene3d-canvas';
    r.domElement.addEventListener('webglcontextlost', () => look.onLost?.()); host.appendChild(r.domElement);

    this.galaxy = galaxySky(look.milky, look.seed); this.scene.add(this.galaxy.mesh);
    this.stars = this.makeStars(); this.scene.add(this.stars);
    this.planet = new SpacePlanet(r, { tint: look.planet, air: look.air, airStrength: look.airStrength, seed: look.seed, low: look.low }, this.sunDir); this.scene.add(this.planet.group);

    // The sun: a tiny disc too bright to look at, with the glare a lens would add.
    this.sunGlare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAspect: { value: 1.78 }, uAt: { value: new THREE.Vector3() }, uC: { value: this.haze }, uK: { value: 1 } },
      vertexShader: 'varying vec2 vP; uniform vec3 uAt; uniform float uAspect; void main(){ vP = position.xy*.95; gl_Position = vec4(uAt.xy+position.xy*.95*vec2(1./uAspect,1.)*1.6, uAt.z, 1.); vP *= 1.6; }',
      fragmentShader: `varying vec2 vP; uniform vec3 uC; uniform float uK; void main(){ float r = length(vP), a = atan(vP.y, vP.x); float edge = smoothstep(1.5,.6,r);
        float rays = pow(.5+.5*cos(a*6.+.5),26.)*.8+pow(.5+.5*cos(a*17.+1.3),9.)*.22+pow(.5+.5*cos(a*41.),5.)*.10; float disc = smoothstep(.0135,.0115,r)*60.;
        float g = disc + .022/(r*r*14.+.010)*edge*.55 + rays*.016/(r+.03)*edge; float halo = exp(-(r-.46)*(r-.46)*900.)*.010;
        gl_FragColor = vec4((uC*g+vec3(.6,.75,1.)*halo)*uK, 1.); }` })); this.sunGlare.frustumCulled = false; this.sunGlare.renderOrder = 3; this.scene.add(this.sunGlare);
    this.sunLight = new THREE.DirectionalLight(0xfff0dd, 5.4); this.sunLight.position.copy(this.sunDir).multiplyScalar(40); this.sunLight.castShadow = !look.low; this.sunLight.shadow.mapSize.setScalar(1024);
    Object.assign(this.sunLight.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 5, far: 80 }); this.sunLight.shadow.bias = -0.0006; this.sunLight.shadow.normalBias = 0.03; this.scene.add(this.sunLight);
    this.bounce = new THREE.DirectionalLight(new THREE.Color(look.planet[0]), 1.15); this.bounce.position.set(0.1, -1, 0.35); this.scene.add(this.bounce);

    // The ship rig.
    this.scene.add(this.ship); this.ship.add(this.pivot); this.pivot.add(this.body); this.body.position.y = -3.3;
    this.body.add(this.engine.mesh); this.engine.set(0, 0, 99); this.loadModel(); this.buildPlasma(); this.buildJets();
    this.scene.add(this.sparks.obj, this.debris.obj);

    // Edge smoothing has to happen in the buffer the effects read, not on the canvas.
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: look.low ? 0 : 4 })); this.composer.setPixelRatio(r.getPixelRatio());
    this.render = new RenderPass(this.scene, this.camera); this.composer.addPass(this.render);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.6, 1.1); this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass()); this.grade = new ShaderPass(GRADE); this.composer.addPass(this.grade);
    this.resizeObs = new ResizeObserver(() => this.resize()); this.resizeObs.observe(host); this.resize();
    this.reflections();
  }

  /** Stars from the system's own catalogue, so the sky matches the one the player later measures. */
  private makeStars() {
    const list = this.look.stars, n = list.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
    list.forEach((s, i) => { pos.set([s.dir[0] * 50000, s.dir[2] * 50000, -s.dir[1] * 50000], i * 3); const b = Math.min(9, 3.4 * Math.pow(10, -0.25 * (s.mag - 2.6))); col.set([s.color[0] * b, s.color[1] * b, s.color[2] * b], i * 3); size[i] = 1.7 + Math.max(0, 3.6 - s.mag) * 0.85; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { uFade: { value: 1 }, uPx: { value: this.renderer.getPixelRatio() } },
      vertexShader: 'attribute float size; varying vec3 vC; uniform float uPx; void main(){ vC = color; gl_PointSize = size*uPx*1.25; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 vC; uniform float uFade; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = exp(-d*d*4.5); gl_FragColor = vec4(vC*a*uFade, 1.); }' }));
    p.frustumCulled = false; p.renderOrder = -10; return p;
  }

  /** The hull mirrors what is really around it: black sky, the sun and the planet below. */
  private reflections() {
    this.planet.place(620, -2600, 0, 0); const hide = [this.ship, this.sunGlare, this.stars, this.sparks.obj, this.debris.obj]; hide.forEach((o) => (o.visible = false));
    const pm = new THREE.PMREMGenerator(this.renderer); this.env = pm.fromScene(this.scene, 0, 1, 70000); pm.dispose(); hide.forEach((o) => (o.visible = true));
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = 1.5;
  }

  private buildPlasma() {
    const mk = (frag: string, opts: Partial<THREE.ShaderMaterialParameters> = {}) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uI: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV, vP; void main(){ vUv = uv; vP = position; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vN, vV, vP; uniform float uI, uT;\n${NOISE2}\n${frag}`, ...opts }); this.plasmaMats.push(m); return m; };
    // Wake: nested sheets of torn, glowing gas streaming back past the nose (ship +Y).
    const sheets: [number, number, number, number, number][] = [[2.35, 3.1, 24, 5.2, 1], [2.2, 4.6, 38, 3.4, 0.62], [2.05, 7.4, 56, 2.1, 0.34]];
    for (const [r0, r1, len, speed, k] of sheets) {
      const g = new THREE.CylinderGeometry(r1, r0, len, 72, 30, true); g.translate(0, len / 2 - 3.5, 0);
      this.plasma.add(new THREE.Mesh(g, mk(`void main(){ float l = clamp(vUv.y,0.,1.), z = l*${(len / 9).toFixed(2)}-uT*${speed.toFixed(1)}; float n = wrapN(vUv.x,18.,z)*.5+wrapN(vUv.x,41.,z*1.7+3.)*.32+wrapN(vUv.x,97.,z*2.6)*.18;
        float tongues = smoothstep(.30+.42*l, .86, n); float f = clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.); float soft = pow(1.-f,1.4)*.85+.22;
        float a = tongues*soft*pow(1.-l,1.5)*smoothstep(0.,.03,l)*uI*${k.toFixed(2)};
        vec3 c = mix(vec3(1.,.83,.55)*3.2, vec3(1.,.38,.10)*2.2, smoothstep(.0,.22,l)); c = mix(c, vec3(.95,.16,.34)*1.3, smoothstep(.2,.62,l)); c = mix(c, vec3(.42,.16,.75)*.9, smoothstep(.6,1.,l)); gl_FragColor = vec4(c*a, 1.); }`)));
    }
    // Bow shock: hottest right against the shield, fading outward with no edge.
    for (const [rad, flat, k] of [[2.5, 0.42, 2.6], [2.95, 0.62, 0.8], [3.7, 0.85, 0.28]] as const) {
      const g = new THREE.SphereGeometry(rad, 64, 32, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5); g.scale(1, flat, 1); g.translate(0, -3.0, 0);
      this.plasma.add(new THREE.Mesh(g, mk(`void main(){ float f = clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.); float rimFade = smoothstep(0.,.5,1.-clamp(length(vP.xz)/${rad.toFixed(2)},0.,1.))*.75+.25; float edge = smoothstep(-3.0, -3.35, vP.y);
        float n = .75+.5*vn(vec2(atan(vP.z,vP.x)*4., length(vP.xz)*3.-uT*9.)); gl_FragColor = vec4(mix(vec3(1.,.42,.14), vec3(1.,.86,.66), f*f)*pow(f,2.2)*rimFade*edge*n*uI*${k.toFixed(2)}, 1.); }`)));
    }
    this.plasma.visible = false; this.pivot.add(this.plasma); this.fire.position.set(0, -4.6, 0); this.pivot.add(this.fire);
  }

  private buildJets() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(235,244,255,1)'); gr.addColorStop(0.25, 'rgba(170,205,255,.4)'); gr.addColorStop(1, 'rgba(120,170,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const tex = new THREE.CanvasTexture(cv);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, r = 1.05;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); sp.position.set(r * Math.cos(a), 5.92, -r * Math.sin(a)); sp.scale.setScalar(1.1); this.body.add(sp); this.rcsGlows.push(sp);
      // Deorbit burn: a thin clean flame from each nose pod, angled out and forward.
      const plume = makePlume(), holder = new THREE.Group(); holder.position.copy(sp.position); holder.scale.setScalar(0.34);
      holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(Math.cos(a), 0.9, -Math.sin(a)).normalize()); plume.set(0, 0, 99); holder.add(plume.mesh); this.body.add(holder); this.burnJets.push({ plume, holder });
    }
  }

  private loadModel() {
    void loadKestrel().then((m) => {
      if (this.disposed) return;
      const find = (name: string) => m.getObjectByName(name) ?? null;
      find('LegsDeployed')?.removeFromParent();
      // The bell sits under the heat shield; it shows once the shield drops away.
      this.bell = find('Bell'); if (this.bell) this.bell.visible = false;
      this.navRed = find('NavRed'); this.navGreen = find('NavGreen');
      const shield = find('HeatShield');
      this.shieldObj = shield;
      shield?.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
          mat.emissive = new THREE.Color(1, 0.42, 0.14); mat.emissiveIntensity = 0;
          mesh.material = mat; this.shieldMats.push(mat);
        }
      });
      m.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh) { q.castShadow = q.receiveShadow = true; } });
      this.body.add(m);
      this.model = m;
    }).catch(() => { /* the scene still plays without it */ });
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h); this.camera.aspect = w / h;
    // Keep the ship a similar size on tall phones.
    this.camera.fov = w / h < 0.8 ? 52 : 38; this.narrow = w / h < 0.8 ? 1.75 : 1; this.camera.updateProjectionMatrix();
    (this.sunGlare.material as THREE.ShaderMaterial).uniforms.uAspect.value = w / h; this.cabin?.resize(w / h); this.wakePods?.resize(w / h); this.wakeWindow?.resize(w / h); this.space.aspect = w / h;
  }

  /** Cold open: the cabin window during the fold. `t` is seconds into it. */
  fold(t: number, now: number, dt: number) {
    if (!this.cabin) return; this.cabin.frame(t, now / 1000, this.look.reducedMotion);
    this.render.scene = this.cabin.scene; this.render.camera = this.cabin.camera; this.bloom.strength = 0.42; this.bloom.threshold = 0.85; this.grade.uniforms.uT.value = now / 1000; this.composer.render(dt);
  }

  /** Loads and compiles the dark cabin ahead of time, so the cut to it is clean. */
  prepareWake() {
    if (this.wakePods || this.disposed) return;
    const load = new THREE.TextureLoader(), r = this.renderer; this.wakePods = new WakePods(load); this.wakeWindow = new WakeWindow(r, load, this.look.low);
    this.inside = new RenderPass(this.wakeWindow.scene, this.wakeWindow.camera); this.inside.clear = false; this.inside.clearDepth = true; this.inside.enabled = false; this.composer.insertPass(this.inside, 1);
    this.resize(); void r.compileAsync(this.wakePods.scene, this.wakePods.camera).catch(() => {}); void r.compileAsync(this.wakeWindow.scene, this.wakeWindow.camera).catch(() => {});
  }

  /** The dead cabin: the pods first, then the window with the real planet turning past it. */
  wake(w: WakeState, now: number, dt: number) {
    this.prepareWake(); if (this.cabin) { this.cabin.dispose(); this.cabin = null; }
    const pods = this.wakePods!, win = this.wakeWindow!, t = now / 1000, rm = this.look.reducedMotion, dark = w.phase === 'dark';
    this.inside!.enabled = !dark; this.grade.uniforms.uT.value = t; this.bloom.strength = dark ? 0.34 : 0.26; this.bloom.threshold = dark ? 0.75 : 1.0;
    if (dark) { pods.frame(w.t, w.turn, t, rm); this.render.scene = pods.scene; this.render.camera = pods.camera; this.composer.render(dt); return; }
    win.frame(w, t, dt, rm);
    // Outside: the same eye, carried round by the ship. At zero turn it looks down and ahead at the lit ground.
    const c = this.space, turn = new THREE.Quaternion().setFromAxisAngle(UP, wrap(w.turn)), rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.66, 0, 0.42, 'YXZ'));
    c.position.set(0, 0, 0); c.quaternion.copy(rest).multiply(turn).multiply(win.camera.quaternion); c.fov = win.camera.fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.ship.visible = this.sunGlare.visible = this.sparks.obj.visible = this.debris.obj.visible = false; this.planet.place(620, -1300, t * 0.0035, t * 0.0012);
    (this.stars.material as THREE.ShaderMaterial).uniforms.uFade.value = 1; this.galaxy.mat.uniforms.uFade.value = 0.3; this.galaxy.mesh.position.set(0, 0, 0);
    this.render.scene = this.scene; this.render.camera = c; this.composer.render(dt);
  }
  private endWake() {
    if (this.inside) { this.composer.removePass(this.inside); this.inside.dispose(); this.inside = null; } this.wakePods?.dispose(); this.wakeWindow?.dispose(); this.wakePods = this.wakeWindow = null;
    this.render.scene = this.scene; this.render.camera = this.camera; this.bloom.threshold = 1.1; this.ship.visible = this.sparks.obj.visible = this.debris.obj.visible = true; this.debris.data = [];
  }

  /** Fold-exit debris: a burst of glowing fragments from the hull. */
  burst() {
    this.debris.data = [];
    for (let i = 0; i < 240; i++) this.debris.add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 2), new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(3 + 20 * Math.random() ** 2), 1.2 + Math.random() * 2.6);
  }

  /** Renders one frame; returns where the ship's middle is on screen (0..1). */
  frame(f: FrameIn, dt: number): { x: number; y: number } {
    const t = f.now / 1000, rm = this.look.reducedMotion;
    if (this.cabin) { this.cabin.dispose(); this.cabin = null; this.render.scene = this.scene; this.render.camera = this.camera; this.bloom.threshold = 1.1; }
    if (this.wakePods && f.stage !== 'tumble') this.endWake();
    // --- ship attitude: canvas angle (clockwise) -> rotation about the view axis.
    const entry = f.stage === 'entry';
    let roll = -f.ang;
    if (entry) { const gr = (f.gamma * Math.PI) / 180, vx = Math.cos(gr), vy = -Math.sin(gr); roll = -Math.atan2(-vx, vy); }
    // Outro: shield away at 0.25, turn upright 0.3–0.65, engine on 0.5–0.7.
    const u = entry ? Math.max(0, Math.min(1, f.outro ?? 0)) : 0;
    const ease = (a: number, b: number) => { const x = Math.max(0, Math.min(1, (u - a) / (b - a))); return x * x * (3 - 2 * x); };
    const flip = ease(0.3, 0.65);
    const lerpAngle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    roll = lerpAngle(roll, 0, flip);
    // Ease the attitude so the switch from space to entry framing is a turn, not a cut.
    let dr = roll - this.roll; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    this.roll += f.stage === 'entry' && f.stageT < 3 ? dr * Math.min(1, dt * 2.5) : dr;
    this.ship.rotation.set(0, 0, this.roll);
    // A fixed three-quarter view so the hull reads as 3D, plus a wobble while tumbling.
    const wob = f.stage === 'tumble' && !rm ? 0.5 : 0;
    // Ends in the landing scene's pose (upright, turned 0.9 rad), so the cut matches.
    this.pivot.rotation.set((0.32 + wob * Math.sin(t * 1.7)) * (1 - flip), lerpAngle(0.75 + t * (f.stage === 'tumble' ? 0.6 : 0.05), 0.9, flip), wob * 0.4 * Math.sin(t * 1.1) * (1 - flip));
    // Nav lights blink.
    const blink = Math.sin(t * 6) > 0.6;
    if (this.navRed) this.navRed.visible = blink; if (this.navGreen) this.navGreen.visible = !blink || Math.sin(t * 6 + 1) > 0.2;

    // --- planet placement: below in space, rising toward us during entry.
    const a = entry ? f.alt01 : 1;
    const below = entry ? 40 + 560 * a : 620;
    this.planet.place(below, -2600 + (entry ? 1500 * (1 - a) : 0), t * 0.0035 + (f.timelapse ? t * 0.045 : 0), t * 0.0012, entry ? Math.min(1, (1 - a) * 1.1) : 0);
    // Stars drown in daylight as the air thickens around us.
    const day = entry ? Math.pow(1 - a, 0.8) : 0;
    (this.stars.material as THREE.ShaderMaterial).uniforms.uFade.value = 1 - day; this.galaxy.mat.uniforms.uFade.value = 1 - day;
    this.sunLight.color.setRGB(1, 0.94 - 0.16 * day, 0.86 - 0.34 * day); this.sunLight.intensity = 5.4 - 1.4 * day; this.haze.setRGB(1, 0.95 - 0.12 * day, 0.86 - 0.3 * day);

    // --- entry plasma, shield glow, sparks.
    const I = entry ? Math.min(1, f.heat) * (1 - ease(0, 0.3)) : 0;
    // Shield separation: it detaches in place, then drops and tumbles away below us.
    if (u >= 0.25 && this.shieldObj && !this.shieldFall) {
      this.scene.attach(this.shieldObj);
      this.shieldFall = { t0: t, p: this.shieldObj.position.clone() };
    }
    if (this.shieldFall && this.shieldObj) {
      const e = t - this.shieldFall.t0;
      this.shieldObj.visible = e < 4;
      this.shieldObj.position.set(this.shieldFall.p.x - 3 * e, this.shieldFall.p.y - (2.5 * e + 7 * e * e), this.shieldFall.p.z - 2 * e);
      this.shieldObj.rotation.x += dt * 1.3; this.shieldObj.rotation.z += dt * 0.7;
      for (const m of this.shieldMats) m.emissiveIntensity = Math.max(0, 2 - e * 0.8);
    }
    if (this.bell) this.bell.visible = u >= 0.25;
    this.engine.set(ease(0.5, 0.7), t, 99);
    this.plasma.visible = I > 0.02; for (const m of this.plasmaMats) { m.uniforms.uI.value = I * (0.88 + 0.12 * Math.sin(t * 31) * Math.sin(t * 17)); m.uniforms.uT.value = t; }
    this.plasma.scale.set(1, 0.7 + 0.5 * I, 1); this.plasma.position.y = -3.4 * (1 - (0.7 + 0.5 * I));
    this.fire.intensity = I * 130 * (0.85 + 0.15 * Math.sin(t * 43) * Math.sin(t * 19));
    if (!this.shieldFall) for (const m of this.shieldMats) m.emissiveIntensity = I * 3.2;
    this.emitSparks(I, dt, this.roll);
    this.sparks.step(dt, 0.3); this.debris.step(dt, 0.22);

    // --- RCS: burn = nose pods forward; turning = side pods.
    // The burn's flames flicker per pod; the scale stays small (they are thrusters, not the main engine).
    this.burnJets.forEach((jet, i) => {
      // On while the burn is held, and kept lit through entry until the main engine takes over.
      const keep = f.stage === 'entry' ? 1 - Math.max(0, Math.min(1, ((f.outro ?? 0) - 0.5) / 0.1)) : 0;
      const level = f.stage === 'deorbit' && f.thrust > 0 ? 1 : keep;
      const on = level > 0 ? level * (0.75 + 0.2 * Math.sin(t * 33 + i * 1.7)) : 0;
      jet.plume.set(on, t + i, 99); jet.holder.visible = on > 0;
    });
    this.rcsGlows.forEach((g, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      const on = f.thrust > 0 ? (Math.sin(t * 40 + i) > -0.2 ? 0.35 : 0.2) : f.rcs * side > 0 ? 0.8 : 0;
      (g.material as THREE.SpriteMaterial).opacity += (on - (g.material as THREE.SpriteMaterial).opacity) * Math.min(1, dt * 20);
    });

    // --- camera: chase from behind and above, a little to the side; shake from impacts and heat.
    const k = rm ? 0 : f.shake * 0.9 + I * 0.16;
    const target = entry ? new THREE.Vector3(-6, 3, 30) : f.stage === 'tumble' ? new THREE.Vector3(4, 2, 30) : new THREE.Vector3(0, 2, 32);
    if (f.timelapse) target.set(0, 9, 70);
    this.camPos.lerp(target, Math.min(1, dt * 1.6));
    this.camera.position.set(this.camPos.x * this.narrow + k * Math.sin(t * 37), this.camPos.y + k * Math.sin(t * 53 + 1), this.camPos.z * this.narrow);
    const lean = rm ? 0 : f.stage === 'tumble' ? 0.16 : entry ? -0.07 * (1 - u) : 0.03; this.lean += (lean - this.lean) * Math.min(1, dt * 1.2);
    this.camera.position.x += rm ? 0 : 0.5 * Math.sin(t * 0.21); this.camera.position.y += rm ? 0 : 0.3 * Math.sin(t * 0.17 + 1);
    this.camera.up.set(Math.sin(this.lean), Math.cos(this.lean), 0); this.camera.lookAt(0, entry ? 1.5 : 0.8, 0); this.camera.updateMatrixWorld();
    this.galaxy.mesh.position.copy(this.camera.position);
    // Glare sits on the sun's place on screen, unless the planet covers it.
    const glare = (this.sunGlare.material as THREE.ShaderMaterial).uniforms, at = this.sunDir.clone().multiplyScalar(60000).add(this.camera.position), o = this.camera.position.clone().sub(this.planet.group.position), b = o.dot(this.sunDir), miss = Math.sqrt(Math.max(0, o.lengthSq() - b * b));
    const front = at.clone().applyMatrix4(this.camera.matrixWorldInverse).z < 0, seen = b > 0 ? 1 : Math.max(0, Math.min(1, (miss - R) / 45));
    at.project(this.camera); (glare.uAt.value as THREE.Vector3).copy(at); glare.uK.value = front ? seen : 0; this.sunGlare.visible = glare.uK.value > 0.01;
    this.bloom.strength = 0.24 + I * 0.14; this.grade.uniforms.uT.value = t;
    this.composer.render(dt);
    const mid = new THREE.Vector3();
    this.pivot.updateWorldMatrix(true, false);
    mid.applyMatrix4(this.pivot.matrixWorld).project(this.camera);
    return { x: (mid.x + 1) / 2, y: (1 - mid.y) / 2 };
  }

  private emitSparks(I: number, dt: number, roll: number) {
    if (I < 0.15) return;
    const n = Math.floor(I * 190 * dt + Math.random()), back = new THREE.Vector3(-Math.sin(roll), Math.cos(roll), 0), z = new THREE.Vector3(0, 0, 1); // toward the nose = downstream
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.sparks.add(new THREE.Vector3(Math.cos(a) * 2.1, -3.5, Math.sin(a) * 2.1).applyAxisAngle(z, roll), back.clone().multiplyScalar(24 + Math.random() * 46).add(new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9)), 0.35 + Math.random() * 0.7);
    }
  }

  dispose() {
    this.disposed = true;
    this.resizeObs.disconnect();
    this.cabin?.dispose(); this.wakePods?.dispose(); this.wakeWindow?.dispose(); this.planet.dispose(); this.env?.dispose(); this.composer.passes.forEach((q) => q.dispose()); this.composer.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    this.renderer.dispose(); this.renderer.domElement.remove();
  }

  get ready() { return !!this.model; }
}
