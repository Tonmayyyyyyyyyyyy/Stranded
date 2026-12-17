// Ground, rocks and mountains for the opening's landing. On the flight line (z = 0)
// the surface is exactly the height the 2D flight touches; everything else is scenery.
import * as THREE from 'three';
import regolithUrl from '../assets/ground/regolith.webp';
import regolithNormalUrl from '../assets/ground/regolith-normal.webp';
import rockUrl from '../assets/ground/rock.webp';
import rockNormalUrl from '../assets/ground/rock-normal.webp';
import { AIR_GLSL, type Air } from './landingSky';

// --- Fast value noise (integer hash) ---
function hash(x: number, z: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}
function noise(x: number, z: number, s: number) {
  const xi = Math.floor(x), zi = Math.floor(z), f = x - xi, g = z - zi;
  const u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, z: number, s: number, oct = 5) {
  let a = 0.5, t = 0;
  for (let i = 0; i < oct; i++) { t += a * noise(x, z, s + i * 17); const nx = 1.6 * x + 1.2 * z; z = -1.2 * x + 1.6 * z; x = nx; a *= 0.5; }
  return t;
}
/** Sharp crests and smooth valleys, for mountains. */
function ridged(x: number, z: number, s: number, oct = 6) {
  let a = 0.5, t = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    const v = noise(x, z, s + i * 31); let n = 1 - Math.sqrt(v * v + 0.02); n *= n * w; w = Math.min(1, Math.max(0, n * 1.7));
    t += a * n; const nx = 1.6 * x + 1.2 * z; z = -1.2 * x + 1.6 * z; x = nx; a *= 0.5;
  }
  return t;
}
const ramp = (v: number, a: number, b: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

export const DEPTH = 9000, FRONT = 220;

function load(url: string, color: boolean, aniso: number) {
  const t = new THREE.TextureLoader().load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface GroundTextures { reg: THREE.Texture; regN: THREE.Texture; rock: THREE.Texture; rockN: THREE.Texture }
export function groundTextures(aniso: number): GroundTextures {
  return { reg: load(regolithUrl, true, aniso), regN: load(regolithNormalUrl, false, aniso), rock: load(rockUrl, true, aniso), rockN: load(rockNormalUrl, false, aniso) };
}

/** Standard material + the scene's own air: distant things take the colour of the sky behind them. */
export function airy<T extends THREE.MeshStandardMaterial>(mat: T, air: Air, extra?: (s: THREE.WebGLProgramParametersWithUniforms) => void, key = ''): T {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
      #else
        vWP = (modelMatrix * vec4(transformed, 1.)).xyz;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + AIR_GLSL)
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = throughAir(gl_FragColor.rgb, vWP);\n#include <tonemapping_fragment>');
    extra?.(s);
  };
  mat.customProgramCacheKey = () => 'airy' + key;
  return mat;
}

const SURFACE_GLSL = /* glsl */ `
uniform sampler2D uReg, uRegN, uRock, uRockN; uniform vec3 uTint, uRockTint; uniform vec4 uShip;
vec3 gN; float gRough;
vec3 tn(sampler2D t, vec2 p){ vec3 n = texture2D(t, p).xyz*2.-1.; return n; }
// Rock seen from the side: project along the two horizontal axes and blend.
vec3 rockCol(vec3 p, vec3 n, float s){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x+w.y+w.z;
  return texture2D(uRock, p.zy/s).rgb*w.x + texture2D(uRock, p.xz/s).rgb*w.y + texture2D(uRock, p.xy/s).rgb*w.z; }
vec3 rockNor(vec3 p, vec3 n, float s, float k){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x+w.y+w.z;
  vec2 a = tn(uRockN, p.zy/s).xy, b = tn(uRockN, p.xz/s).xy, c = tn(uRockN, p.xy/s).xy;
  return normalize(n + k*(vec3(0.,a.y,a.x)*w.x + vec3(b.x,0.,b.y)*w.y + vec3(c.x,c.y,0.)*w.z)); }
`;

export class LandingGround {
  readonly mesh: THREE.Mesh;
  readonly rocks = new THREE.Group();
  readonly ship = new THREE.Vector4(0, 0, 0, 0); // x, ground y, z, strength of the contact shade
  private cx = 0;
  private surf: Record<string, THREE.IUniform>;

  constructor(private height: (x: number) => number, private seed: number, private air: Air, tex: GroundTextures, private low: boolean, tint: THREE.Color, rockTint: THREE.Color) {
    this.surf = { uReg: { value: tex.reg }, uRegN: { value: tex.regN }, uRock: { value: tex.rock }, uRockN: { value: tex.rockN }, uTint: { value: tint }, uRockTint: { value: rockTint }, uShip: { value: this.ship } };
    const mat = airy(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), air, (s) => {
      Object.assign(s.uniforms, this.surf);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aBake; varying vec2 vBake; varying vec3 vGN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = aBake; vGN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBake; varying vec3 vGN;\n' + SURFACE_GLSL)
        .replace('#include <map_fragment>', /* glsl */ `
          vec3 N0 = normalize(vGN); float D = distance(cameraPosition, vWP); vec2 P = vWP.xz;
          // Three sizes of the same ground, swapped by distance, so no repeat is ever visible.
          float kMid = smoothstep(10., 60., D), kFar = smoothstep(150., 900., D);
          vec2 P2 = mat2(.8,.6,-.6,.8)*P;
          vec3 g1 = texture2D(uReg, P/5.2).rgb, g2 = texture2D(uReg, P2/19.).rgb, g3 = texture2D(uReg, P/140.).rgb;
          vec3 soil = mix(mix(g1, mix(g1, g2, .55), smoothstep(2., 14., D)), g2, kMid*.75);
          soil = mix(soil, g3, kFar*.85);
          vec3 nsoil = vec3(tn(uRegN, P/5.2).xy*(1.-kMid*.8) + (transpose(mat2(.8,.6,-.6,.8))*tn(uRegN, P2/19.).xy)*.8, 0.);
          nsoil.xy = mix(nsoil.xy, tn(uRegN, P/140.).xy*1.1, kFar);
          float rs = mix(9., 120., kFar);
          vec3 rk = rockCol(vWP, N0, rs), rk2 = rockCol(vWP*1.0+37., N0, 310.);
          rk = mix(rk, rk*rk2*9., .55*smoothstep(80.,500.,D));
          float slope = 1.-N0.y, breakup = dot(g2, vec3(.333))-.36;
          float isRock = smoothstep(.16, .34, slope + breakup*.5);
          vec3 ground = soil*uTint*vBake.y;
          diffuseColor.rgb = mix(ground, rk*uRockTint*(.75+.25*vBake.y), isRock);
          vec3 nS = normalize(N0 + vec3(nsoil.x, 0., nsoil.y)*.85);
          gN = normalize(mix(nS, rockNor(vWP, N0, rs, 1.1), isRock));
          // Scorched, swept ground and contact shade under the ship.
          float rs2 = length(P - uShip.xz);
          diffuseColor.rgb *= 1. - uShip.w*(.5*smoothstep(5.5, .5, rs2) + .12*smoothstep(16., 4., rs2));`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(gN, 0.)).xyz);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vBake.x; reflectedLight.directSpecular *= 0.;');
    }, 'ground');
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }

  /** Scenery height: the flight's own ground at z = 0, dunes around it, mountains far behind. */
  at(x: number, z: number) {
    const s = this.seed, away = Math.abs(z), near = Math.min(1, away / 45), dx = Math.abs(x - this.cx);
    // Beyond the landing plain the flight's own terrain no longer matters: ease it out.
    const line = this.height(this.cx + Math.max(-420, Math.min(420, x - this.cx)));
    let h = line * (1 - ramp(away, 60, 500)) + this.height(this.cx) * ramp(away, 60, 500);
    h += near * (fbm(x / 60, z / 60, s + 9, 4) * 1.5 + fbm(x / 13, z / 13, s + 3, 3) * 0.22);
    h += ramp(away, 50, 420) * fbm(x / 320, z / 320, s + 5, 5) * 26;
    if (z < 0) {
      const back = -z;
      h += ramp(back, 260, 1500) * Math.max(0, ridged(x / 900, z / 900, s + 40, 4) - 0.32) * 330;
      // Higher peaks to the right; a lower saddle to the left, where the sun sits.
      const side = 0.42 + 0.95 * ramp(x - this.cx, -2600, 1800);
      h += ramp(back, 1500, 5200) * Math.pow(ridged(x / 3600 + 3.3, z / 3600, s + 70, 5), 1.35) * 2100 * side;
    } else h -= z * 0.02;
    return h + ramp(dx, 900, 3000) * 60;
  }

  build(cx: number, sun: THREE.Vector3) {
    this.cx = cx;
    const C = this.low ? 170 : 300, B = this.low ? 130 : 250, F = this.low ? 26 : 44, R = B + F;
    const n = (C + 1) * (R + 1), pos = new Float32Array(n * 3), bake = new Float32Array(n * 2);
    // Coarse map of the land, to find which slopes the low sun can't reach.
    const MX = 200, MZ = 130, ex = 9500, map = new Float32Array(MX * MZ);
    for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) map[j * MX + i] = this.at(cx - ex + (2 * ex * i) / (MX - 1), 300 - ((DEPTH + 300) * j) / (MZ - 1));
    const look = (x: number, z: number) => {
      const u = ((x - cx + ex) / (2 * ex)) * (MX - 1), v = ((300 - z) / (DEPTH + 300)) * (MZ - 1);
      if (u < 0 || v < 0 || u >= MX - 1 || v >= MZ - 1) return -1e9;
      const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * MX + i;
      return (map[k] * (1 - f) + map[k + 1] * f) * (1 - g) + (map[k + MX] * (1 - f) + map[k + MX + 1] * f) * g;
    };
    const flat = Math.hypot(sun.x, sun.z), sx = sun.x / flat, sz = sun.z / flat, rise = sun.y / flat;
    for (let r = 0; r <= R; r++) {
      const z = r < F ? FRONT * Math.pow(1 - r / F, 2.1) : -DEPTH * Math.pow((r - F) / B, 2.35);
      const back = Math.max(0, -z), even = Math.min(1, back / 900), W = 620 + back * 1.15;
      for (let c = 0; c <= C; c++) {
        const u = (2 * c) / C - 1, a = Math.abs(u), x = cx + Math.sign(u) * (Math.pow(a, 2.6) * (1 - even) + a * even) * W;
        const i = r * (C + 1) + c, y = this.at(x, z);
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        let lit = 1;
        for (let d = 110; d < 5200; d *= 1.2) { const over = look(x + sx * d, z + sz * d) - (y + rise * d); lit = Math.min(lit, 1 - ramp(over, -d * 0.025, d * 0.02)); if (lit <= 0) break; }
        bake[i * 2] = back < 60 && z < 60 ? 1 : lit;
        bake[i * 2 + 1] = 0.86 + 0.28 * fbm(x / 85, z / 85, this.seed + 21, 3) + 0.22 * fbm(x / 700, z / 700, this.seed + 27, 3);
      }
    }
    const idx = new Uint32Array(C * R * 6); let k = 0;
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const a = r * (C + 1) + c, b = a + 1, d = a + C + 1, e = d + 1; 
      // Split each quad along its flatter diagonal, so crests run along edges and the skyline has no saw teeth.
      const Y = (q: number) => pos[q * 3 + 1];
      if (Math.abs(Y(a) - Y(e)) < Math.abs(Y(b) - Y(d))) { idx[k++] = a; idx[k++] = b; idx[k++] = e; idx[k++] = a; idx[k++] = e; idx[k++] = d; }
      else { idx[k++] = a; idx[k++] = b; idx[k++] = d; idx[k++] = b; idx[k++] = e; idx[k++] = d; }
    }
    const g = this.mesh.geometry; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aBake', new THREE.BufferAttribute(bake, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    this.scatter(cx);
  }

  private rockGeo(v: number) {
    const g = new THREE.IcosahedronGeometry(1, 3), p = g.getAttribute('position') as THREE.BufferAttribute, q = new THREE.Vector3();
    // Slice the ball with a few planes: flat broken faces, the way real stones look.
    const cuts = Array.from({ length: 9 }, (_, i) => ({ n: new THREE.Vector3(hash(i, v, 1), hash(i, v, 2), hash(i, v, 3)).normalize(), d: 0.5 + 0.32 * Math.abs(hash(i, v, 4)) }));
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i);
      for (const c of cuts) { const over = q.dot(c.n) - c.d; if (over > 0) q.addScaledVector(c.n, -over * 0.94); }
      q.multiplyScalar(1 + 0.05 * noise(q.x * 4 + 9, q.y * 4 + q.z * 5, v + 8));
      p.setXYZ(i, q.x, q.y * 0.74, q.z);
    }
    g.computeVertexNormals(); return g;
  }

  private scatter(cx: number) {
    this.rocks.clear();
    const mat = airy(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), this.air, (s) => {
      Object.assign(s.uniforms, this.surf);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRN; varying float vLow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRN = normalize(mat3(instanceMatrix)*normal); vLow = position.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRN; varying float vLow;\n' + SURFACE_GLSL)
        .replace('#include <map_fragment>', /* glsl */ `
          vec3 N0 = normalize(vRN); vec3 rk = rockCol(vWP, N0, 2.1);
          float dusty = smoothstep(.45, .95, N0.y)*.45;                      // dust settles on top
          diffuseColor.rgb = mix(rk*uRockTint*1.15, texture2D(uReg, vWP.xz/5.2).rgb*uTint, dusty);
          diffuseColor.rgb *= mix(.32, 1., smoothstep(-.42, .12, vLow));     // dark where it meets the ground
          gN = rockNor(vWP, N0, 2.1, .95);`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(gN, 0.)).xyz);');
    }, 'rock');
    let seed = this.seed * 7919 + 13; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const kinds = 5, per = Math.round((this.low ? 900 : 3600) / kinds), m = new THREE.Matrix4(), e = new THREE.Euler(), qn = new THREE.Quaternion();
    for (let k = 0; k < kinds; k++) {
      const near = new THREE.InstancedMesh(this.rockGeo(k), mat, per); let w = 0;
      const put = (x: number, z: number, s: number) => {
        e.set((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5);
        near.setMatrixAt(w++, m.compose(new THREE.Vector3(x, this.at(x, z) + s * 0.16, z), qn.setFromEuler(e), new THREE.Vector3(s * (0.8 + rnd() * 0.7), s * (0.65 + rnd() * 0.5), s)));
      };
      // A few boulders placed for the ground-level shot, then natural scatter in loose clumps.
      for (const [hx, hz, hs, hk] of HERO) if (hk === k) put(cx + hx, hz, hs);
      while (w < per) {
        const far = rnd() < 0.3, r = far ? 60 + 420 * Math.pow(rnd(), 1.2) : 5.5 + 75 * Math.pow(rnd(), 1.25), a = rnd() * 6.283;
        const x = cx + Math.cos(a) * r, z = Math.sin(a) * r;
        if (z > FRONT - 10 || noise(x / 11, z / 11, this.seed + 61) < rnd() * 1.5 - 0.95) continue;
        const roll = rnd(), s = far ? 0.25 + 2.2 * Math.pow(roll, 9) : 0.045 + 0.13 * roll + 0.75 * Math.pow(roll, 22);
        if (CLEAR.some(([ux, uz, ur]) => Math.hypot(x - cx - ux, z - uz) < ur + s)) continue;
        put(x, z, s);
      }
      near.castShadow = near.receiveShadow = true; near.frustumCulled = false; this.rocks.add(near);
    }
  }

  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.rocks.children.forEach((r) => { const im = r as THREE.InstancedMesh; im.geometry.dispose(); (im.material as THREE.Material).dispose(); im.dispose(); }); for (const k of ['uReg', 'uRegN', 'uRock', 'uRockN']) (this.surf[k].value as THREE.Texture).dispose(); }
}

/** x, z, size, shape: boulders framing the low shot and the last wide view. */
const HERO: [number, number, number, number][] = [
  [10.9, 14.6, 0.42, 0], [16.9, 14.2, 0.36, 1], [9.9, 14.9, 0.2, 2], [17.8, 15.2, 0.2, 3], [-15, -2, 1.0, 4], [-18, 1.5, 0.5, 1], [13, -14, 1.3, 2], [19, 17, 0.5, 3], [2, 19, 0.28, 0],
];
/** Keep the legs' footprints, cameras and the navigator clear: x, z, radius. */
const CLEAR: [number, number, number][] = [[0, 0, 5.2], [14.5, 17, 1.6], [5.5, 6.6, 1.4], [-6.6, 9.2, 1.4], [-0.6, 12.4, 1.4], [15, 28, 5]];
