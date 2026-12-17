// Dust thrown out by the engine, and grit carried by the wind. Puffs leave the
// ground in a fast flat ring, slow in the air, then roll up and drift away.
import * as THREE from 'three';
import { AIR_GLSL, type Air } from './landingSky';

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; rot: number; spin: number; a: number }
export interface DustIn { x: number; ground: number; h: number; thrust: number; storm: number; touched: boolean; now: number }

/** One soft, lumpy puff: density in r, height (for shading) in g. */
function puffTexture() {
  const N = 128, d = new Uint8Array(N * N * 4), rnd = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); const a = rnd(i, j), b = rnd(i + 1, j), c = rnd(i, j + 1), e = rnd(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v; };
  const fb = (x: number, y: number) => { let a = 0.5, s = 0; for (let i = 0; i < 5; i++) { s += a * vn(x, y); x = x * 2.03 + 5; y = y * 2.03 + 9; a *= 0.5; } return s; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N * 2 - 1, v = (j + 0.5) / N * 2 - 1, r = Math.hypot(u, v), n = fb(u * 2.6 + 7, v * 2.6 + 3);
    const body = Math.max(0, 1 - r - (0.95 - n * 1.9) * 0.55), k = (j * N + i) * 4;
    const edge = Math.max(0, Math.min(1, (1 - r) * 5));
    d[k] = 255 * Math.min(1, Math.pow(body * 1.5, 1.25)) * edge; d[k + 1] = 255 * Math.min(1, n * 1.3); d[k + 2] = 0; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export class LandingDust {
  readonly mesh: THREE.Mesh; readonly streaks: THREE.LineSegments;
  private puffs: Puff[] = []; private geo = new THREE.InstancedBufferGeometry(); private owed = 0;
  private aP: THREE.InstancedBufferAttribute; private aQ: THREE.InstancedBufferAttribute; private mat: THREE.ShaderMaterial; private grit: Float32Array; private smat: THREE.ShaderMaterial;

  constructor(private air: Air, private max: number) {
    const q = new THREE.PlaneGeometry(1, 1); this.geo.index = q.index; this.geo.setAttribute('position', q.getAttribute('position')); this.geo.setAttribute('uv', q.getAttribute('uv'));
    this.aP = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.aQ = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.geo.setAttribute('aP', this.aP); this.geo.setAttribute('aQ', this.aQ);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...air.uniforms, uTex: { value: puffTexture() }, uFire: { value: new THREE.Vector4() }, uSunV: { value: new THREE.Vector3() } },
      vertexShader: `attribute vec4 aP; attribute vec3 aQ; varying vec2 vUv; varying vec3 vWP; varying float vA; varying float vY; varying float vS; varying vec2 vR;
        void main(){ vUv = uv; float c = cos(aQ.x), s = sin(aQ.x); vR = vec2(c, s); vec4 mv = viewMatrix*vec4(aP.xyz, 1.); mv.xy += position.xy*aP.w*vec2(1.25, .85);
          vWP = (inverse(viewMatrix)*mv).xyz; vA = aQ.y*smoothstep(.6, 4.5, -mv.z); vY = vWP.y-aQ.z; vS = aP.w; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: AIR_GLSL + `varying vec2 vUv; varying vec3 vWP; varying float vA; varying float vY; varying float vS; varying vec2 vR; uniform sampler2D uTex; uniform vec4 uFire; uniform vec3 uSunV;
        void main(){ vec2 p = vUv-.5; vec2 r = vec2(p.x*vR.x-p.y*vR.y, p.x*vR.y+p.y*vR.x); vec2 t = texture2D(uTex, r+.5).rg;
          float a = t.r*vA*smoothstep(0., .22*vS+.05, vY); if (a < .004) discard;
          vec3 d = normalize(vWP-cameraPosition); float toward = max(dot(d, uSunDir), 0.);
          // Sun side of the puff is brighter; thin edges glow when the sun is behind them.
          vec3 n = normalize(vec3(p*2.2, .75)); float side = .5+.5*dot(n, uSunV); float thin = 1.-smoothstep(.0,.75,t.r);
          float open = 1.-.55*uStorm;
          vec3 sun = vec3(2.6,1.7,1.0)*open*(.16+.5*side*side + (.35+1.3*thin)*pow(toward, 5.));
          vec3 sky = vec3(.34,.36,.42)*(.55+.45*clamp(vY/5.,0.,1.));
          float df = distance(vWP, uFire.xyz); vec3 fire = vec3(5.,1.9,.55)*uFire.w/(1.+df*df*.11);
          vec3 c = vec3(.62,.46,.32)*(.72+.5*t.g)*(sun+sky+fire);
          gl_FragColor = vec4(throughAir(c, vWP), min(a, .9));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    // Grit: short streaks along the wind.
    const n = 420; this.grit = new Float32Array(n * 4); for (let i = 0; i < n; i++) this.grit.set([(Math.random() - 0.5) * 90, 0.1 + 14 * Math.random() ** 2.2, (Math.random() - 0.5) * 90, 0.6 + Math.random()], i * 4);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.smat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: 0 } }, vertexShader: 'varying float vF; void main(){ vec4 m = modelViewMatrix*vec4(position,1.); vF = smoothstep(1.5,5.,-m.z)*(1.-smoothstep(25.,50.,-m.z)); gl_Position = projectionMatrix*m; }', fragmentShader: 'varying float vF; uniform float uA; void main(){ gl_FragColor = vec4(.95,.72,.5, uA*vF); }' });
    this.streaks = new THREE.LineSegments(sg, this.smat); this.streaks.frustumCulled = false; this.streaks.renderOrder = 6;
  }

  step(dt: number, f: DustIn) {
    const reach = Math.max(0, 1 - f.h / 48);
    if (f.thrust > 0.05 && reach > 0) this.owed += dt * 130 * f.thrust * Math.pow(reach, 0.7) * (this.max / 620);
    if (f.touched) this.owed += dt * 260 * (this.max / 620);
    while (this.owed >= 1) {
      this.owed--; if (this.puffs.length >= this.max) this.puffs.shift();
      const a = Math.random() * 6.283, lane = 0.75 + 0.5 * Math.abs(Math.sin(a * 5.5)), v = (8 + 20 * reach) * lane * (f.touched ? 0.45 : 1) * (0.7 + Math.random() * 0.5), r = 1.5 + Math.random() * 2.5;
      this.puffs.push({ x: f.x + Math.cos(a) * r, y: f.ground + 0.35, z: Math.sin(a) * r, vx: Math.cos(a) * v, vy: 0.3 + Math.random() * 1.6, vz: Math.sin(a) * v, age: 0, life: 3.2 + Math.random() * 4.5, size: 1.3 + Math.random(), grow: 2.6 + Math.random() * 2.2, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.7, a: 0.26 + Math.random() * 0.26 });
    }
    for (const p of this.puffs) {
      const drag = Math.exp(-1.05 * dt); p.vx = p.vx * drag + 1.6 * dt * (1 + f.storm); p.vz *= drag; const speed = Math.hypot(p.vx, p.vz);
      p.vy = p.vy * Math.exp(-0.8 * dt) + dt * Math.min(1.5, speed * 0.16); // the outer edge curls up as it slows
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.age += dt; p.size += p.grow * dt * Math.exp(-p.age * 0.28); p.rot += p.spin * dt;
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life);
    const a = this.streaks.geometry.getAttribute('position') as THREE.BufferAttribute, wind = 13 + 22 * f.storm; this.smat.uniforms.uA.value = 0.32 * Math.max(0, f.storm - 0.08);
    for (let i = 0; i < this.grit.length / 4; i++) { const k = i * 4, s = this.grit[k + 3]; let x = this.grit[k] + wind * s * dt; if (x > 45) x -= 90; this.grit[k] = x; const y = f.ground + this.grit[k + 1] + (f.h > 60 ? f.h - 6 : 0); a.setXYZ(i * 2, f.x + x, y, this.grit[k + 2]); a.setXYZ(i * 2 + 1, f.x + x - 0.02 * wind * s, y - 0.01, this.grit[k + 2]); }
    a.needsUpdate = true; this.groundY = f.ground;
  }
  private groundY = 0;

  light(cam: THREE.PerspectiveCamera, thrust: number, x: number, y: number) {
    cam.updateMatrixWorld(); const f = new THREE.Vector3(); cam.getWorldDirection(f); const c = cam.position;
    const far = (p: Puff) => (p.x - c.x) * f.x + (p.y - c.y) * f.y + (p.z - c.z) * f.z;
    this.puffs.sort((p, q) => far(q) - far(p));
    this.puffs.forEach((p, i) => { const k = p.age / p.life, fade = Math.min(1, p.age * 5) * Math.pow(1 - k, 1.4); this.aP.setXYZW(i, p.x, p.y, p.z, p.size); this.aQ.setXYZ(i, p.rot, p.a * fade, this.groundY); });
    this.geo.instanceCount = this.puffs.length; this.aP.needsUpdate = this.aQ.needsUpdate = true; this.mesh.visible = this.puffs.length > 0;
    this.mat.uniforms.uFire.value.set(x, y, 0, thrust); (this.mat.uniforms.uSunV.value as THREE.Vector3).copy(this.air.uniforms.uSunDir.value as THREE.Vector3).transformDirection(cam.matrixWorldInverse);
  }
  clear() { this.puffs = []; this.owed = 0; }
  dispose() { (this.mat.uniforms.uTex.value as THREE.Texture).dispose(); this.geo.dispose(); this.mat.dispose(); this.streaks.geometry.dispose(); this.smat.dispose(); }
}
