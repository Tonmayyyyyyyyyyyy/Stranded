// The opening's landing: five shots, from breaking out of the storm to the first
// look at the new world. The flight stays the 2D side-view simulation (the ship
// moves in the plane z = 0); this is presentation only.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadKestrel } from './kestrelModel';
import { airy, groundTextures, LandingGround } from './landingGround';
import { LandingDust } from './landingDust';
import { makeAir, skyDome, type Air } from './landingSky';
import { makeNavigator } from './navigator';

export interface LandingLook {
  height: (x: number) => number;
  mars: boolean;
  seed: number;
  reducedMotion: boolean;
  /** Fewer rocks, no edge smoothing, one pixel per point. */
  low: boolean;
  onLost?: () => void;
}
export interface LandingIn {
  x: number; y: number;
  thrust: number; // 0..1
  shake: number;
  /** Seconds since the landing shot began. */
  t: number;
  /** Seconds since touchdown, or -1 in the air. */
  landed: number;
}

/** When each shot starts: seconds into the descent, then seconds after touchdown. */
export const SHOTS = { hull: 2.7, ground: 4.9, legs: 7.9, reveal: 1.9 } as const;

const smooth = (v: number, a: number, b: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Film grade in display space: a gentle contrast curve, cool shade and warm light, soft corners, fine grain. */
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(.2126,.7152,.0722));
      c = mix(c, c*c*(3.-2.*c), .38);
      c += vec3(-.012,.002,.022)*(1.-smoothstep(0.,.45,l)) + vec3(.022,.006,-.020)*smoothstep(.45,1.,l);
      c = mix(vec3(l), c, 1.1);
      vec2 q = vUv-.5; c *= 1.-.55*pow(dot(q,q)*1.7, 1.5);
      c += (fract(sin(dot(gl_FragCoord.xy+fract(uT)*61., vec2(12.9898,78.233)))*43758.5453)-.5)*.022;
      gl_FragColor = vec4(c, 1.); }`,
};

/** The engine's exhaust: a bright blue-white core with shock cells, inside a soft orange sheath that splays near the ground. */
function makePlume() {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 40, 40, true); geo.translate(0, -0.5, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uI: { value: 0 }, uT: { value: 0 }, uFlat: { value: 0 } },
    vertexShader: `varying vec3 vN, vV; varying float vL; uniform float uFlat;
      void main(){ vL = clamp(-position.y, 0., 1.); float r = .56*(1.+.35*sin(vL*3.14))*(1.-.55*vL) + uFlat*pow(vL, 5.)*2.2;
        vec3 p = vec3(position.x*r, position.y, position.z*r); vec4 m = modelViewMatrix*vec4(p, 1.); vN = normalize(normalMatrix*vec3(position.x, 0., position.z)); vV = normalize(-m.xyz); gl_Position = projectionMatrix*m; }`,
    fragmentShader: `varying vec3 vN, vV; varying float vL; uniform float uI, uT;
      void main(){ float f = clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.); float l = clamp(vL, 0., 1.);
        float cells = .72+.28*pow(.5+.5*cos(l*31.), 3.); float flick = .9+.1*sin(uT*61.-l*23.)*sin(uT*37.+l*11.);
        float core = pow(f, 5.)*pow(1.-l, 1.1)*cells, sheath = pow(f, 1.6)*pow(1.-l, 2.1);
        vec3 c = vec3(.78,.88,1.)*core*3.4 + vec3(1.,.48,.16)*sheath*1.1; gl_FragColor = vec4(c*uI*flick, 1.); }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.y = -0.25; mesh.renderOrder = 4;
  const set = (thrust: number, t: number, h: number) => {
    const room = h + 1.0, want = 8.5 * (0.55 + 0.45 * thrust) * (1 + 0.04 * Math.sin(t * 31)), len = Math.min(want, Math.max(0.8, room));
    mat.uniforms.uI.value = thrust; mat.uniforms.uT.value = t; mat.uniforms.uFlat.value = Math.max(0, Math.min(1, (want - len) / 4)); mesh.scale.y = len; mesh.visible = thrust > 0.02;
  };
  return { mesh, set };
}

export class LandingScene3D {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.15, 24000);
  private composer: EffectComposer;
  private grade: ShaderPass;
  private sunDir: THREE.Vector3;
  private air: Air;
  private dome: ReturnType<typeof skyDome>;
  private sun: THREE.DirectionalLight;
  private ground: LandingGround;
  private dust: LandingDust;
  private ship = new THREE.Group();
  private body = new THREE.Group();
  private legs: THREE.Object3D | null = null;
  private plume = makePlume();
  private fire = new THREE.PointLight(0xff8a3a, 0, 70, 1.7);
  private glow: THREE.Sprite;
  private navigator: THREE.Group;
  private env: THREE.WebGLRenderTarget | null = null;
  private built = NaN;
  private disposed = false;
  private aspect = 1;
  private storm = 1;
  private resizeObs: ResizeObserver;

  constructor(private host: HTMLElement, private look: LandingLook) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(look.low ? 1 : Math.min(window.devicePixelRatio || 1, 1.6));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.domElement.className = 'scene3d-canvas';
    r.domElement.addEventListener('webglcontextlost', () => look.onLost?.());
    host.appendChild(r.domElement);

    // A low sun behind the ship, to the left: long shadows reach toward the camera.
    this.sunDir = new THREE.Vector3(-0.8, 0.2, -0.57).normalize();
    this.air = makeAir(r, this.sunDir);
    this.dome = skyDome(this.air); this.scene.add(this.dome.mesh);
    this.sun = new THREE.DirectionalLight(new THREE.Color(1, 0.74, 0.5), 5.2);
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(look.low ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -44, right: 44, top: 30, bottom: -30, near: 1, far: 420 });
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 2.2;
    this.scene.add(this.sun, this.sun.target);

    const tint = look.mars ? new THREE.Color(2.3, 1.15, 0.72) : new THREE.Color(1.75, 1.36, 1.0);
    const rockTint = look.mars ? new THREE.Color(2.1, 1.2, 0.85) : new THREE.Color(1.75, 1.42, 1.18);
    this.ground = new LandingGround(look.height, look.seed, this.air, groundTextures(look.low ? 2 : 8), look.low, tint, rockTint);
    this.scene.add(this.ground.mesh, this.ground.rocks);
    this.dust = new LandingDust(this.air, look.low ? 260 : 620); this.scene.add(this.dust.mesh, this.dust.streaks);

    this.ship.add(this.body); this.scene.add(this.ship); this.body.rotation.y = 0.9;
    this.body.add(this.plume.mesh); this.fire.position.y = -5.5; this.body.add(this.fire);
    const gl = document.createElement('canvas'); gl.width = gl.height = 128; const g = gl.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,236,205,1)'); gr.addColorStop(0.2, 'rgba(255,170,90,.5)'); gr.addColorStop(1, 'rgba(255,100,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gl), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.glow.position.y = -1.4; this.body.add(this.glow);
    this.navigator = makeNavigator(this.air); this.navigator.visible = false; this.scene.add(this.navigator);
    this.loadModel();
    this.lightFromSky();

    // Edge smoothing has to happen in the buffer the effects read, not on the canvas.
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: look.low ? 0 : 4 });
    this.composer = new EffectComposer(r, target); this.composer.setPixelRatio(r.getPixelRatio());
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.55, 1.6));
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GRADE); this.composer.addPass(this.grade);
    this.resizeObs = new ResizeObserver(() => this.resize()); this.resizeObs.observe(host); this.resize();
  }

  /** The sky and the sunlit ground light the hull, and show in its metal. */
  private lightFromSky() {
    const s = new THREE.Scene(), storm = this.air.uniforms.uStorm, was = storm.value; storm.value = 0.12;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: this.air.uniforms,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D uSky; varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = textureLod(uSky, vec2(atan(d.z,d.x)/6.2831853+.5, asin(d.y)/3.1415927+.5), 1.).rgb;
        vec3 ground = vec3(.34,.225,.14)*.95; gl_FragColor = vec4(mix(ground, min(c, vec3(5.)), smoothstep(-.03,.03,d.y)), 1.); }` }));
    s.add(dome); const p = new THREE.PMREMGenerator(this.renderer);
    this.env = p.fromScene(s, 0.01, 0.1, 100); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.85;
    p.dispose(); dome.geometry.dispose(); (dome.material as THREE.Material).dispose(); storm.value = was;
  }

  private loadModel() {
    void loadKestrel().then((m) => {
      if (this.disposed) return;
      m.getObjectByName('HeatShield')?.removeFromParent(); m.getObjectByName('LegsStowed')?.removeFromParent();
      this.legs = m.getObjectByName('LegsDeployed') ?? null;
      m.traverse((o) => { const q = o as THREE.Mesh; if (!q.isMesh) return; q.castShadow = q.receiveShadow = true; (Array.isArray(q.material) ? q.material : [q.material]).forEach((x) => { if ((x as THREE.MeshStandardMaterial).isMeshStandardMaterial) airy(x as THREE.MeshStandardMaterial, this.air); }); });
      this.body.add(m);
    }).catch(() => {});
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h); this.aspect = w / h; this.camera.aspect = this.aspect;
  }

  private shoot(p: [number, number, number], at: [number, number, number], fov: number, up?: [number, number, number]) {
    this.camera.position.set(...p); this.camera.up.set(...(up ?? [0, 1, 0])); this.camera.lookAt(...at);
    // Tall screens: widen so the subject still fits across.
    const k = Math.min(2.1, Math.max(1, 1.35 / this.aspect));
    this.camera.fov = Math.min(88, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * k) * 180) / Math.PI); this.camera.updateProjectionMatrix();
  }

  private frameShot(f: LandingIn, g: number) {
    const { x, y, t } = f, calm = this.look.reducedMotion, down = f.landed >= 0, wob = calm ? 0 : 1;
    const n = (s: number) => wob * (Math.sin(t * 7.3 * s + s) * 0.6 + Math.sin(t * 17.1 * s) * 0.4);
    if (down && f.landed >= SHOTS.reveal) { // 5. the new world
      const k = smooth(f.landed, SHOTS.reveal, SHOTS.reveal + 9), e = calm ? 0.5 : k;
      return this.shoot([x + 11.5 + 3.5 * e, g + 2.0 + 1.2 * e, 24 + 5 * e], [x - 4.6, g + 5.0, -8], 46);
    }
    if (down || t >= SHOTS.legs) { // 4. contact
      const a = down ? f.landed : 0; return this.shoot([x + 6.3, g + 0.85, 7.4 - 0.1 * a], [x + 0.9, g + 1.9 + n(1) * 0.02 * f.thrust, 0.4], 40);
    }
    if (t >= SHOTS.ground) { // 3. from the ground, behind the stones
      const j = f.thrust * smooth(60 - (y - g), 0, 55) * 0.05;
      const aim = Math.max(g + 3.1, Math.min(y + 2.6, g + 34));
      return this.shoot([x + 14.4 + n(1.3) * j, g + 0.62 + n(1.7) * j, 18.2], [x + 0.6, aim + n(2.1) * j * 2, 0], 24 + 12 * smooth(34 - (y - g), 0, 30));
    }
    if (t >= SHOTS.hull) { // 2. fixed to the hull, looking down past a leg
      return this.shoot([x + 2.75, y + 6.6, 2.5], [x + 2.2 + n(1) * 0.05, y - 7, 3.2 + n(1.4) * 0.05], 74, [-0.35, 0, -1]);
    }
    const k = t / SHOTS.hull; // 1. out of the storm
    this.shoot([x + 13 - 3 * k, y + 5.2 - 4.4 * k, 25 - 2 * k], [x - 5 + n(0.8) * 0.12, y + 4.4 + n(1.1) * 0.1, 0], 46);
  }

  /** Advance and draw one frame. `draw: false` only moves the dust on (used to settle stills). */
  frame(f: LandingIn, dt: number, draw = true) {
    if (Number.isNaN(this.built) || Math.abs(f.x - this.built) > 200) this.prepare(f.x);
    const g = this.look.height(f.x), h = Math.max(0, f.y - g), down = f.landed >= 0, now = f.t + Math.max(0, f.landed);
    // Storm: thick at first, opening over the valley, then blowing through after touchdown.
    this.storm = down ? 0.5 * (1 - smooth(f.landed, 0.2, 5.2)) + 0.07 : 1 - 0.5 * smooth(f.t, 0.1, 2.0);
    this.air.uniforms.uStorm.value = this.storm; this.air.uniforms.uGround.value = g;
    this.dome.mat.uniforms.uT.value = now; this.sun.intensity = 5.2 * (1 - 0.55 * this.storm);
    this.scene.environmentIntensity = 1.15 - 0.45 * this.storm;

    this.ship.position.set(f.x, down ? g : f.y, 0);
    // The legs take the weight: the hull sinks, rebounds and settles while the pads stay put.
    const dip = down ? -0.3 * (1 - Math.exp(-f.landed * 5) * Math.cos(f.landed * 8)) : 0;
    this.body.position.y = 1.35 + dip; if (this.legs) this.legs.position.y = -dip * 0.8;
    this.plume.set(f.thrust, now, h); this.fire.intensity = 420 * f.thrust * (0.88 + 0.12 * Math.sin(now * 53)); this.fire.position.y = -Math.min(5.5, Math.max(1.2, h * 0.7)); this.glow.visible = f.thrust > 0.02; this.glow.scale.setScalar((4.6 + 0.5 * Math.sin(now * 43)) * f.thrust);
    this.ground.ship.set(f.x, g, 0, smooth(14 - h, 0, 13));
    this.dust.step(dt, { x: f.x, ground: g, h, thrust: f.thrust, storm: this.storm, touched: down && f.landed < 0.12, now });

    this.navigator.visible = down && f.landed >= SHOTS.reveal;
    if (this.navigator.visible) { const tall = this.aspect < 1, nx = f.x - (tall ? 0.6 : 6.6), nz = tall ? 12.4 : 9.2; this.navigator.position.set(nx, this.ground.at(nx, nz) - 0.03, nz); this.navigator.rotation.y = 0.28 + (this.look.reducedMotion ? 0 : 0.03 * Math.sin(now * 0.5)); const head = this.navigator.getObjectByName('head'); if (head) head.rotation.y = this.look.reducedMotion ? 0 : 0.3 * smooth(f.landed, 4, 6.5); }

    this.sun.target.position.set(f.x + 3, g + 2, 5); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 200);
    this.frameShot(f, g);
    this.dust.light(this.camera, f.thrust, f.x, g + Math.min(h, 60));
    this.dome.mesh.position.copy(this.camera.position);
    this.grade.uniforms.uT.value = now;
    if (draw) this.composer.render(dt);
  }

  private prepare(x: number) { this.built = x; this.ground.build(x, this.sunDir); }

  /** Build the ground and compile every material off screen, so the cut to the landing doesn't hitch. */
  warm(x: number) {
    const g = this.look.height(x);
    this.frame({ x, y: g + 3, thrust: 1, shake: 0, t: 6, landed: -1 }, 0.016);
    this.frame({ x, y: g, thrust: 0, shake: 0, t: 9, landed: 3 }, 0.016);
    this.dust.clear();
  }

  dispose() {
    this.disposed = true; this.resizeObs.disconnect(); this.ground.dispose(); this.dust.dispose(); this.env?.dispose(); this.air.sky.dispose();
    this.composer.passes.forEach((p) => p.dispose()); this.composer.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const a = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(a) ? a : a ? [a] : []).forEach((x) => x.dispose()); });
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
