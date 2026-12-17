// The opening in 3D: space, the planet and its air, the Kestrel, and the
// entry plasma. Presentation only. Every input comes from the 2D flight sim
// (attitude angle, heat, altitude fraction, thrust); nothing here feeds back.
import * as THREE from 'three';
import { dotTexture, loadKestrel, makeEngineFlame } from './kestrelModel';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { CatalogStar } from '../engine/sky';

export interface SceneLook {
  /** Planet colours: lit, mid, shadow (CSS hex). */
  planet: [string, string, string];
  /** Rim colour of the atmosphere (CSS hex) and its strength. */
  air: string;
  airStrength: number;
  stars: CatalogStar[];
  seed: number;
  reducedMotion: boolean;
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

const R = 9000; // planet radius in scene units (the ship is ~7 units tall)

const noiseGLSL = /* glsl */ `
vec3 hash3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6)));
  return fract(sin(p)*43758.5453123)*2.0-1.0; }
float gnoise(vec3 p){ vec3 i=floor(p), f=fract(p); vec3 u=f*f*(3.0-2.0*f);
  return mix(mix(mix(dot(hash3(i),f), dot(hash3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),
                 mix(dot(hash3(i+vec3(0,1,0)),f-vec3(0,1,0)), dot(hash3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
             mix(mix(dot(hash3(i+vec3(0,0,1)),f-vec3(0,0,1)), dot(hash3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),
                 mix(dot(hash3(i+vec3(0,1,1)),f-vec3(0,1,1)), dot(hash3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z); }
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<6;i++){ s+=a*gnoise(p); p*=2.03; a*=.5; } return s; }
`;

function hex(c: string) { return new THREE.Color(c); }

function glowTexture(inner: string, outer: string, size = 256) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d')!; const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, inner); grad.addColorStop(0.18, inner.replace(/[\d.]+\)$/, '0.55)')); grad.addColorStop(1, outer);
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class PrologueScene3D {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private planet: THREE.Mesh;
  private air: THREE.Mesh;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private planetMat: THREE.ShaderMaterial;
  private airMat: THREE.ShaderMaterial;
  private starPoints: THREE.Points;
  private sun: THREE.Sprite;
  private sunLight: THREE.DirectionalLight;
  private ship = new THREE.Group(); // positioned and turned by the flight
  private pivot = new THREE.Group(); // fixed 3/4 view + tumble wobble, about the ship's middle
  private body = new THREE.Group(); // the model, offset so its middle sits on the pivot
  private model: THREE.Object3D | null = null;
  private shieldMats: THREE.MeshStandardMaterial[] = [];
  private shieldObj: THREE.Object3D | null = null;
  private bell: THREE.Object3D | null = null;
  private shieldFall: { t0: number; p: THREE.Vector3 } | null = null;
  private engine = makeEngineFlame();
  private burnJets: ReturnType<typeof makeEngineFlame>[] = [];
  private navRed: THREE.Object3D | null = null;
  private navGreen: THREE.Object3D | null = null;
  private bow: THREE.Mesh;
  private trail: THREE.Mesh;
  private plasmaMat: THREE.ShaderMaterial;
  private rcsGlows: THREE.Sprite[] = [];
  private sparks: THREE.Points;
  private sparkData: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private debris: THREE.Points;
  private debrisData: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private resizeObs: ResizeObserver;
  private disposed = false;
  private sunDir = new THREE.Vector3(-0.42, 0.2, -0.88).normalize();
  private camPos = new THREE.Vector3(4, 3, 33);
  private roll = 0;
  private narrow = 1;

  constructor(private host: HTMLElement, private look: SceneLook) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'scene3d-canvas';
    this.renderer.domElement.addEventListener('webglcontextlost', () => look.onLost?.());
    host.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80000);

    // Sky backdrop (colour changes as we enter the air).
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uAir: { value: 0 }, uTop: { value: new THREE.Color('#02030a') }, uLow: { value: hex(look.air) } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 vDir; uniform float uAir; uniform vec3 uTop; uniform vec3 uLow;
        void main(){ float h = clamp(vDir.y*1.6+.35,0.,1.); vec3 c = mix(uLow*0.55, uTop, h); gl_FragColor = vec4(mix(uTop, c, uAir), 1.); }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(60000, 32, 16), this.skyMat);
    this.scene.add(this.sky);

    // Stars from the system's own catalogue.
    const n = look.stars.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
    look.stars.forEach((s, i) => {
      pos.set([s.dir[0] * 50000, s.dir[2] * 50000, -s.dir[1] * 50000], i * 3);
      const b = Math.max(0.05, Math.min(1.6, 10 ** (-0.4 * (s.mag - 1.5))));
      col.set([s.color[0] * b, s.color[1] * b, s.color[2] * b], i * 3);
      size[i] = 1.2 + Math.max(0, 3.2 - s.mag) * 0.9;
    });
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    sg.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.starPoints = new THREE.Points(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { uFade: { value: 1 }, uPx: { value: this.renderer.getPixelRatio() } },
      vertexShader: `attribute float size; varying vec3 vC; uniform float uPx; void main(){ vC = color; vec4 mv = modelViewMatrix*vec4(position,1.); gl_PointSize = size*uPx; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; uniform float uFade; void main(){ float d = length(gl_PointCoord-.5); float a = smoothstep(.5,.0,d); gl_FragColor = vec4(vC*a*uFade, a*uFade); }`,
    }));
    this.scene.add(this.starPoints);

    // The sun: a hot core sprite plus a wide glow, and the key light.
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,246,225,1)', 'rgba(255,170,100,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.sun.scale.setScalar(950);
    this.sun.position.copy(this.sunDir).multiplyScalar(45000);
    this.scene.add(this.sun);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,214,170,0.16)', 'rgba(255,150,90,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    halo.scale.setScalar(5200); halo.position.copy(this.sun.position); this.scene.add(halo);
    this.sunLight = new THREE.DirectionalLight(0xfff1df, 3.2);
    this.sunLight.position.copy(this.sunDir).multiplyScalar(100);
    this.scene.add(this.sunLight);
    this.scene.add(new THREE.HemisphereLight(0x8fa8c8, hex(look.planet[1]).multiplyScalar(0.6), 0.35));
    const bounce = new THREE.DirectionalLight(hex(look.planet[0]), 0.45); bounce.position.set(0.2, -1, 0.3); this.scene.add(bounce);

    // The planet: seeded fbm terrain colouring, lit by the same sun.
    this.planetMat = new THREE.ShaderMaterial({
      uniforms: {
        uSun: { value: this.sunDir }, uSeed: { value: (look.seed % 997) * 0.37 },
        uA: { value: hex(look.planet[0]) }, uB: { value: hex(look.planet[1]) }, uC: { value: hex(look.planet[2]) },
        uAirC: { value: hex(look.air) }, uDetail: { value: 0 },
      },
      vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vN = normalize(normalMatrix*normal); vP = position; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: noiseGLSL + `
        varying vec3 vN; varying vec3 vP; varying vec3 vW; uniform vec3 uSun; uniform float uSeed; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform vec3 uAirC; uniform float uDetail;
        void main(){
          vec3 p = normalize(vP);
          float n = fbm(p*3.0 + uSeed) ;
          float m = fbm(p*11.0 + uSeed*1.7);
          float k = fbm(p*48.0 - uSeed) * uDetail;
          float ridge = 1.0 - abs(fbm(p*6.0 + 3.1 + uSeed));
          vec3 col = mix(uC, uB, smoothstep(-.35,.25,n+m*.35));
          col = mix(col, uA, smoothstep(.05,.55,n*.6+ridge*.5+k*.3));
          col *= (.85 + .3*m + .15*k) * .78;
          // craters: darker rims of voronoi-ish blobs
          float cr = smoothstep(.62,.7,fbm(p*22.0+uSeed*2.3)+.35);
          col *= 1.0 - .18*cr;
          vec3 N = normalize(vN);
          vec3 L = normalize((viewMatrix*vec4(uSun,0.)).xyz);
          float d = dot(N, L);
          float lit = smoothstep(-.12, .55, d);
          vec3 V = normalize(-(viewMatrix*vec4(vW,1.)).xyz);
          float rim = pow(1. - max(dot(N, V), 0.), 4.);
          vec3 c = col*lit*1.1 + uAirC*rim*.12*smoothstep(-.3,.4,d);
          c = mix(c, uAirC*.35*lit, smoothstep(.55,1.,1.-max(dot(N,V),0.))*.35);
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(R, 160, 120), this.planetMat);
    this.scene.add(this.planet);
    this.airMat = new THREE.ShaderMaterial({
      transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uSun: { value: this.sunDir }, uC: { value: hex(look.air) }, uK: { value: look.airStrength } },
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(normalMatrix*normal); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vW; uniform vec3 uSun; uniform vec3 uC; uniform float uK;
        void main(){ vec3 N = normalize(vN); vec3 V = normalize(-(viewMatrix*vec4(vW,1.)).xyz);
          float f = pow(1. - abs(dot(N, V)), 5.0); float s = dot(normalize((viewMatrix*vec4(uSun,0.)).xyz), -N);
          float lit = smoothstep(-.35,.5,s); gl_FragColor = vec4(uC * f * uK * (.15+1.2*lit), f*uK); }`,
    });
    this.air = new THREE.Mesh(new THREE.SphereGeometry(R * 1.011, 160, 120), this.airMat);
    this.scene.add(this.air);

    // The ship rig.
    this.scene.add(this.ship);
    this.ship.add(this.pivot);
    this.pivot.add(this.body);
    this.body.position.y = -3.3;
    this.body.add(this.placeholder());
    this.body.add(this.engine.group);
    this.engine.set(0, 0);
    this.loadModel();

    // Entry plasma: a bow glow at the shield and a trailing sheath.
    this.plasmaMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uI: { value: 0 }, uT: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: noiseGLSL + `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float uI; uniform float uT;
        void main(){ float along = clamp(1. - vUv.y, 0., 1.); float n = fbm(vec3(vUv.x*9., along*5. - uT*4., uT*.9));
          float edge = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.2);
          float a = pow(1.-along, 2.2) * (.35+.8*max(n,0.)) * edge * uI * .55;
          vec3 hot = vec3(1., .86, .62), warm = vec3(1., .42, .16), pink = vec3(.95, .3, .55);
          vec3 c = mix(hot, mix(warm, pink, smoothstep(.3,.9,along)), smoothstep(.0,.45,along));
          gl_FragColor = vec4(c*a*1.6, a); }`,
    });
    // Trail: an open cone from the shield rim back past the nose (ship +Y is the nose).
    const trailGeo = new THREE.CylinderGeometry(4.2, 2.25, 26, 48, 16, true);
    trailGeo.translate(0, 13 - 3.6, 0);
    this.trail = new THREE.Mesh(trailGeo, this.plasmaMat);
    this.pivot.add(this.trail);
    const bowGeo = new THREE.SphereGeometry(2.6, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    bowGeo.scale(1.05, 0.5, 1.05); bowGeo.translate(0, -3.7, 0);
    this.bow = new THREE.Mesh(bowGeo, new THREE.MeshBasicMaterial({ color: 0xffc58a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.pivot.add(this.bow);

    // RCS pulses at the four nose pods (glTF: x, z_blender, -y_blender).
    const rcsTex = glowTexture('rgba(220,235,255,1)', 'rgba(150,190,255,0)', 128);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, r = 1.05;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: rcsTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      sp.position.set(r * Math.cos(a), 5.92, -r * Math.sin(a)); sp.scale.setScalar(1.4);
      this.body.add(sp); this.rcsGlows.push(sp);
      // Deorbit burn: a small flame from each nose pod, angled out and forward.
      const jet = makeEngineFlame(0.3, { glow: false, light: false });
      jet.group.position.set(r * Math.cos(a), 5.92, -r * Math.sin(a));
      const dir = new THREE.Vector3(Math.cos(a), 0.9, -Math.sin(a)).normalize();
      jet.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      jet.set(0, 0);
      const holder = new THREE.Group(); holder.add(jet.group); this.body.add(holder);
      this.burnJets.push(jet);
    }

    // Sparks shed from the shield, and debris for the fold exit.
    const dot = dotTexture();
    const mkPoints = (count: number, color: number, px: number) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      g.setDrawRange(0, 0);
      return new THREE.Points(g, new THREE.PointsMaterial({ color, size: px, map: dot, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    };
    this.sparks = mkPoints(400, 0xffa055, 4.5 * this.renderer.getPixelRatio());
    this.scene.add(this.sparks);
    this.debris = mkPoints(160, 0xffd2a0, 2.2 * this.renderer.getPixelRatio());
    this.scene.add(this.debris);

    // Environment for metal reflections: dark space above, planet below.
    const pm = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { uA: { value: hex(look.planet[1]) } },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 vD; uniform vec3 uA; void main(){ vec3 c = mix(uA*.6, vec3(.015,.02,.04), smoothstep(-.2,.3,vD.y)); c += vec3(1.,.95,.85)*smoothstep(.97,.995,dot(vD, normalize(vec3(-.42,.2,-.88))))*6.; gl_FragColor = vec4(c,1.); }`,
    })));
    this.scene.environment = pm.fromScene(envScene, 0.02).texture;
    this.scene.environmentIntensity = 0.7;

    // Post: bloom for the sun, nav lights and plasma.
    // Edge smoothing has to happen in the buffer the bloom reads, not on the canvas.
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
  }

  private placeholder() {
    // Until the model loads: the same silhouette, plain material.
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) { const z = (i / 24) * 6.7; const t = Math.max(0, (z - 0.95) / 6.25); pts.push(new THREE.Vector2(1.85 * Math.pow(Math.max(0, 1 - Math.pow(t, 1.75)), 0.7), z)); }
    const g = new THREE.Group(); g.name = 'placeholder';
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 64), new THREE.MeshStandardMaterial({ color: 0xbfc3c6, roughness: 0.5, metalness: 0.1 })));
    return g;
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
      this.body.getObjectByName('placeholder')?.removeFromParent();
      this.body.add(m);
      this.model = m;
    }).catch(() => { /* keep the placeholder if the model can't load */ });
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h;
    // Keep the ship a similar size on tall phones.
    this.camera.fov = w / h < 0.8 ? 52 : 38;
    this.narrow = w / h < 0.8 ? 1.75 : 1;
    this.camera.updateProjectionMatrix();
  }

  /** Fold-exit debris: a burst of glowing fragments from the hull. */
  burst() {
    this.debrisData = [];
    for (let i = 0; i < 160; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 14);
      this.debrisData.push({ p: new THREE.Vector3(0, 0, 0), v, life: 1 + Math.random() * 1.6 });
    }
  }

  /** Renders one frame; returns where the ship's middle is on screen (0..1). */
  frame(f: FrameIn, dt: number): { x: number; y: number } {
    const t = f.now / 1000, rm = this.look.reducedMotion;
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
    this.planet.position.set(0, -R - below, -2600 + (entry ? 1500 * (1 - a) : 0));
    this.air.position.copy(this.planet.position);
    this.planet.rotation.y = t * 0.004 + (f.timelapse ? t * 0.05 : 0);
    this.planetMat.uniforms.uDetail.value = entry ? 1 - a : 0.3;
    // Sky turns from black to the air colour low in the entry.
    const airAmt = entry ? Math.pow(1 - a, 1.4) : 0;
    this.skyMat.uniforms.uAir.value = airAmt;
    (this.starPoints.material as THREE.ShaderMaterial).uniforms.uFade.value = 1 - airAmt * 0.95;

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
    this.engine.set(ease(0.5, 0.7), t);
    this.plasmaMat.uniforms.uI.value = I * 0.9;
    this.plasmaMat.uniforms.uT.value = t;
    this.trail.visible = I > 0.02; this.bow.visible = I > 0.02;
    (this.bow.material as THREE.MeshBasicMaterial).opacity = I * 0.55;
    this.trail.scale.set(1, 0.6 + 0.8 * I, 1);
    if (!this.shieldFall) for (const m of this.shieldMats) m.emissiveIntensity = I * 4.5;
    this.emitSparks(I, dt, this.roll);
    this.stepPoints(this.sparks, this.sparkData, dt, 0.4);
    this.stepPoints(this.debris, this.debrisData, dt, 0.25);

    // --- RCS: burn = nose pods forward; turning = side pods.
    // The burn's flames flicker per pod; the scale stays small (they are thrusters, not the main engine).
    this.burnJets.forEach((jet, i) => {
      // On while the burn is held, and kept lit through entry until the main engine takes over.
      const keep = f.stage === 'entry' ? 1 - Math.max(0, Math.min(1, ((f.outro ?? 0) - 0.5) / 0.1)) : 0;
      const level = f.stage === 'deorbit' && f.thrust > 0 ? 1 : keep;
      const on = level > 0 ? level * (0.75 + 0.2 * Math.sin(t * 33 + i * 1.7)) : 0;
      jet.set(on, t + i);
    });
    this.rcsGlows.forEach((g, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      const on = f.thrust > 0 ? (Math.sin(t * 40 + i) > -0.2 ? 0.35 : 0.2) : f.rcs * side > 0 ? 0.8 : 0;
      (g.material as THREE.SpriteMaterial).opacity += (on - (g.material as THREE.SpriteMaterial).opacity) * Math.min(1, dt * 20);
    });

    // --- camera: chase from behind and above, a little to the side; shake from impacts and heat.
    const k = rm ? 0 : f.shake * 0.9 + I * 0.25;
    const target = entry ? new THREE.Vector3(-6, 3, 30) : f.stage === 'tumble' ? new THREE.Vector3(4, 2, 30) : new THREE.Vector3(0, 2, 32);
    if (f.timelapse) target.set(0, 9, 70);
    this.camPos.lerp(target, Math.min(1, dt * 1.6));
    this.camera.position.set(this.camPos.x * this.narrow + k * Math.sin(t * 37), this.camPos.y + k * Math.sin(t * 53 + 1), this.camPos.z * this.narrow);
    this.camera.lookAt(0, entry ? 1.5 : 0.8, 0);
    this.bloom.strength = 0.5 + I * 0.5;
    this.composer.render(dt);
    const mid = new THREE.Vector3();
    this.pivot.updateWorldMatrix(true, false);
    mid.applyMatrix4(this.pivot.matrixWorld).project(this.camera);
    return { x: (mid.x + 1) / 2, y: (1 - mid.y) / 2 };
  }

  private emitSparks(I: number, dt: number, roll: number) {
    if (I < 0.15) return;
    const n = Math.floor(I * 90 * dt + Math.random());
    const back = new THREE.Vector3(-Math.sin(roll), Math.cos(roll), 0); // toward the nose = downstream
    for (let i = 0; i < n && this.sparkData.length < 400; i++) {
      const a = Math.random() * Math.PI * 2;
      const rim = new THREE.Vector3(Math.cos(a) * 2, -3.4, Math.sin(a) * 2).applyAxisAngle(new THREE.Vector3(0, 0, 1), roll);
      const v = back.clone().multiplyScalar(18 + Math.random() * 30).add(new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4));
      this.sparkData.push({ p: rim, v, life: 0.4 + Math.random() * 0.5 });
    }
  }

  private stepPoints(pts: THREE.Points, data: { p: THREE.Vector3; v: THREE.Vector3; life: number }[], dt: number, drag: number) {
    for (const d of data) { d.p.addScaledVector(d.v, dt); d.v.multiplyScalar(1 - drag * dt); d.life -= dt; }
    let w = 0;
    for (let i = 0; i < data.length; i++) if (data[i].life > 0) data[w++] = data[i];
    data.length = w;
    const attr = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < w; i++) attr.setXYZ(i, data[i].p.x, data[i].p.y, data[i].p.z);
    attr.needsUpdate = true;
    pts.geometry.setDrawRange(0, w);
  }

  dispose() {
    this.disposed = true;
    this.resizeObs.disconnect();
    this.composer.dispose();
    this.renderer.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    this.renderer.domElement.remove();
  }

  get ready() { return !!this.model; }
}

/** WebGL2 and not a very weak device. */
export function canUse3D() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    const cores = navigator.hardwareConcurrency ?? 4;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
    return cores >= 4 && mem >= 3;
  } catch { return false; }
}
