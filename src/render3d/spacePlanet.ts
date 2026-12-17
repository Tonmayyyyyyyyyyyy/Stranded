// The stranded world seen from orbit. Only the cap under the ship is ever in view,
// so its relief, rock colours and clouds are drawn once into one detailed map;
// light, shadow and air are then worked out per pixel. Scenery: nothing here is a
// map of the world the player measures.
import * as THREE from 'three';

export const R = 9000; // planet radius in scene units (the ship is ~7 units tall)
const CAP = 0.47; // half-width of the mapped cap, as a fraction of the radius
const H = 52; // scale height of the air

const NOISE = /* glsl */ `
uvec3 pcg(uvec3 v){ v = v*1664525u+1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 h3(vec3 p){ return vec3(pcg(uvec3(ivec3(p)+32768)))/4294967295.; }
float gn(vec3 p){ vec3 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.); float r = 0.;
  for (int k=0;k<8;k++){ vec3 o = vec3(k&1, (k>>1)&1, (k>>2)&1); vec3 w = mix(1.-u, u, o); r += w.x*w.y*w.z*dot(h3(i+o)*2.-1., f-o); } return r*1.5; }
float gauss(float x){ return exp(-x*x); }
float fbm(vec3 p, int n){ float a = .5, s = 0.; for (int i=0;i<n;i++){ s += a*gn(p); p = p*2.03+vec3(3.1,1.7,5.3); a *= .5; } return s; }
float ridge(vec3 p, int n){ float a = .5, s = 0., w = 1.; for (int i=0;i<n;i++){ float v = 1.-abs(gn(p))*1.6; v = max(v,0.); v *= v*w; w = clamp(v*1.8,0.,1.); s += a*v; p = p*2.07+vec3(7.7,2.3,1.1); a *= .5; } return s; }
// Bowl, raised rim and a skirt of thrown-out rock.
float craters(vec3 p, float keep, out float fresh){ vec3 i = floor(p), f = fract(p); float s = 0.; fresh = 0.;
  for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){ vec3 o = vec3(x,y,z), r = h3(i+o); if (r.x > keep) continue;
    float R0 = .16+.30*r.y, d = length(o+.2+.6*h3(i+o+71.)-f)/R0; if (d > 2.2) continue;
    float bowl = d < 1. ? (d*d-1.)*.9 : 0., rim = exp(-(d-1.)*(d-1.)*20.)*.42, skirt = d > 1. ? .14*exp(-(d-1.)*3.) : 0.;
    float age = .35+.65*r.z; s += (bowl+rim+skirt)*R0*age; fresh += age*step(.72,r.z)*smoothstep(2.1,.9,d)*.6; } return s; }
`;

/** Air between two points: sunlight scattered into view (rgb) and how much still gets through (a). */
export const AIR = /* glsl */ `
uniform vec3 uSunDir, uCentre, uBR; uniform float uBM;
const float PR = ${R.toFixed(1)}, PH = ${H.toFixed(1)};
float sphere(vec3 o, vec3 d, float r, out float far){ float b = dot(o,d), c = dot(o,o)-r*r, q = b*b-c; far = -1.; if (q < 0.) return -1.; q = sqrt(q); far = -b+q; return -b-q; }
vec3 sunThrough(float h, float mu){ float airmass = 1./(max(mu,0.)+.055*exp(-max(mu,0.)*9.)+.012); float rho = exp(-max(h,0.)/PH); float dusk = smoothstep(-.055-.02*h/PH*.1, .015, mu+sqrt(max(h,0.)*2./PR)*.9); return exp(-(uBR+uBM*.9)*rho*airmass)*dusk; }
vec4 air(vec3 o, vec3 d, float tMax, float jit){ float f; float n = sphere(o, d, PR+PH*6., f); if (f < 0.) return vec4(0.,0.,0.,1.);
  float a = max(n, 0.), b = min(f, tMax); if (b <= a) return vec4(0.,0.,0.,1.); const int N = 14; float ds = (b-a)/float(N), od = 0.; vec3 sR = vec3(0.), sM = vec3(0.);
  for (int i=0;i<N;i++){ vec3 p = o+d*(a+(float(i)+.3+.4*jit)*ds); float l = length(p), h = l-PR, rho = exp(-max(h,0.)/PH)*ds/PH; od += rho*.5; vec3 T = exp(-(uBR+uBM)*od)*sunThrough(h, dot(p/l, uSunDir)); sR += T*rho; sM += T*rho; od += rho*.5; }
  float c = dot(d, uSunDir); vec3 L = sR*uBR*.0597*(1.+c*c) + sM*uBM*.0796*(1.-.58)/pow(1.58-1.52*c, 1.5)*vec3(1.,.86,.70); return vec4(L*13., exp(-(uBR.g+uBM)*od)); }
`;

export interface PlanetLook { tint: [string, string, string]; air: string; airStrength: number; seed: number; low: boolean }

export class SpacePlanet {
  readonly group = new THREE.Group();
  private map: THREE.WebGLRenderTarget; private clouds: THREE.WebGLRenderTarget;
  private mat: THREE.ShaderMaterial; private shell: THREE.ShaderMaterial; private body: THREE.Mesh; private spin = 0;
  readonly uniforms: Record<string, THREE.IUniform>;

  constructor(renderer: THREE.WebGLRenderer, look: PlanetLook, sun: THREE.Vector3) {
    const size = look.low ? 1024 : Math.min(2048, renderer.capabilities.maxTextureSize);
    const make = () => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: look.low ? 2 : 8 });
    this.map = make(); this.clouds = make();
    const seed = new THREE.Vector3((look.seed % 97) * 1.31, (look.seed % 53) * 2.17, (look.seed % 29) * 3.7);
    const bake = (target: THREE.WebGLRenderTarget, body: string) => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uSeed: { value: seed } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `varying vec2 vUv; uniform vec3 uSeed;\n${NOISE}\nvoid main(){ vec2 q = (vUv*2.-1.)*${CAP}; vec3 n = vec3(q.x, sqrt(max(1.-dot(q,q), .0)), q.y); vec3 p = n+uSeed;\n${body}\n}` }));
      q.frustumCulled = false; const s = new THREE.Scene(); s.add(q); const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(target); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null); renderer.toneMapping = tone; q.geometry.dispose(); (q.material as THREE.Material).dispose();
    };
    // r: height in scene units, g: rock kind (dark plains to pale highlands), b: fresh bright rock, a: rust
    bake(this.map, /* glsl */ `
      vec3 w = p+.10*vec3(fbm(p*5.,4), fbm(p*5.+9.,4), fbm(p*5.+17.,4));
      float land = fbm(w*4.5, 7)*1.6, high = smoothstep(-.12, .38, land);
      float m = ridge(w*13., 7)*high*smoothstep(-.1,.45,fbm(p*7.+40.,3)+.25);
      float f1, f2, f3, f4; float c = craters(p*11., .42, f1)*52. + craters(p*27.+5., .55, f2)*30. + craters(p*70.+11., .5, f3)*11. + craters(p*180.+23., .42, f4)*3.6;
      float rift = smoothstep(.035, .0, abs(fbm(w*5.2+60., 5)))*smoothstep(.0,.3,fbm(p*3.+80.,2)+.16);
      float h = land*24. + m*44. + c*(1.-.6*m) - rift*17. + fbm(w*90.,5)*3.4 + fbm(p*420.,3)*.8;
      gl_FragColor = vec4(h, high*.75+fbm(w*22.,5)*.5, clamp(f1*.5+f2*.6+f3*.5,0.,1.), smoothstep(-.1,.5,fbm(w*8.+120.,5)*1.5+rift*.6));`);
    // r: thin high cloud, g: the dust storm we fall into
    bake(this.clouds, /* glsl */ `
      vec2 eye = vec2(.15,-.055); vec2 e = q-eye; float r = length(e), tw = 2.6*exp(-r*r*70.); e = mat2(cos(tw),-sin(tw),sin(tw),cos(tw))*e; vec3 s = vec3(e.x, .9, e.y)*1.0+uSeed;
      vec3 w = s+.09*vec3(fbm(s*6.+3.,4), 0., fbm(s*6.+31.,4)); float lanes = fbm(vec3(w.x*7., w.y, w.z*19.), 7);
      float broad = smoothstep(-.18,.35,fbm(p*4.+55.,4)); float c = smoothstep(.16,.62,lanes*1.2+fbm(w*34.,6)*.75)*broad*smoothstep(.02,.16,r);
      float dust = smoothstep(.135,.015,r+.11*fbm(w*13.+200.,6))*smoothstep(-.35,.3,fbm(w*31.+210.,6)+lanes*.5+.12);
      gl_FragColor = vec4(c, dust, fbm(w*60.,4)*.5+.5, 1.);`);

    const air = new THREE.Color(look.air), k = look.airStrength;
    this.uniforms = { uSunDir: { value: sun }, uCentre: { value: new THREE.Vector3() }, uBR: { value: new THREE.Vector3(0.045 + 0.05 * air.r, 0.06 + 0.11 * air.g, 0.05 + 0.29 * air.b).multiplyScalar(k * 0.42) }, uBM: { value: 0.005 } };
    const lin = look.tint.map((c) => new THREE.Color(c));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uMap: { value: this.map.texture }, uCloud: { value: this.clouds.texture }, uA: { value: lin[0] }, uB: { value: lin[1] }, uC: { value: lin[2] }, uSunO: { value: new THREE.Vector3() }, uDrift: { value: 0 }, uDeep: { value: 0 } },
      vertexShader: 'varying vec3 vP, vW; void main(){ vP = normalize(position); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: AIR + /* glsl */ `
        varying vec3 vP, vW; uniform sampler2D uMap, uCloud; uniform vec3 uA, uB, uC, uSunO; uniform float uDrift, uDeep;
        const float CAP = ${CAP}, TX = ${(1 / size).toFixed(8)};
        vec2 at(vec3 n){ return n.xz/CAP*.5+.5; }
        vec2 drift(vec2 u){ float c = cos(uDrift), s = sin(uDrift); return mat2(c,-s,s,c)*(u-.5)+.5; }
        void main(){
          vec3 n = normalize(vP); vec2 u = at(n); vec3 ray = vW-cameraPosition; float L = length(ray); vec3 d = ray/L; vec3 o = cameraPosition-uCentre;
          vec4 m = texture2D(uMap, u); float unit = 2.*CAP*PR*TX; // scene units per map pixel
          vec2 g = vec2(texture2D(uMap, u+vec2(TX,0.)).r-texture2D(uMap, u-vec2(TX,0.)).r, texture2D(uMap, u+vec2(0.,TX)).r-texture2D(uMap, u-vec2(0.,TX)).r)/(2.*unit);
          vec3 N = normalize(n-vec3(g.x,0.,g.y)*2.3); float mu = dot(n, uSunO);
          // Walk toward the sun across the relief: crater walls and ranges throw long shadows.
          float lit = 1.; vec2 step2 = uSunO.xz/max(length(uSunO.xz),.001); float rise = mu/max(sqrt(1.-mu*mu),.05);
          for (int i=1;i<=${look.low ? 6 : 14};i++){ float s = unit*1.6*pow(float(i),1.75); float h = textureLod(uMap, u+step2*s/(PR*CAP*2.), log2(float(i))*.5).r; lit = min(lit, 1.-smoothstep(0., 1.4+s*.03, h-m.r-rise*s*.62)); }
          vec3 col = mix(uC*2.4, uB*1.15, smoothstep(.0,.45,m.g)); col = mix(col, uA*1.1, smoothstep(.4,.95,m.g)); col = mix(col, vec3(.36,.155,.075), m.a*.42); col = mix(col, vec3(.62,.54,.45), m.b*.38);
          col *= .82+.36*smoothstep(-6.,22.,m.r);
          vec2 cu = drift(u); vec4 c = texture2D(uCloud, cu); c.g = mix(c.g, smoothstep(.12,.62,c.b+.45*uDeep), uDeep*uDeep*.95); float shade = texture2D(uCloud, cu+step2*.0026).r*.6+texture2D(uCloud, cu+step2*.0016).g*.7;
          vec3 sun = sunThrough(0., mu)*6.2; float facing = max(dot(N, uSunO), 0.);
          col *= 1.35; vec3 light = sun*facing*lit*(1.-shade*.75) + vec3(.030,.045,.075)*.38*smoothstep(-.1,.3,mu);
          vec3 ground = col*light;
          // Cloud tops catch more light than flat ground does, and glow when the sun is behind them.
          vec2 cg = vec2(texture2D(uCloud, cu+step2*.0012).r-c.r, texture2D(uCloud, cu+step2*.0012).g-c.g); float back = pow(max(dot(d, uSunDir),0.), 6.);
          vec3 white = sunThrough(PH, mu)*(1.5*clamp(.42-cg.x*2.6,.06,1.4)+.8*back)+vec3(.02,.03,.05);
          vec3 tan1 = vec3(.95,.60,.33)*sunThrough(PH*.5, mu)*(1.35*clamp(.40-cg.y*2.6,.05,1.3)+.5*back);
          // Deep in the air the storm tops are close: billows with lit and shaded sides, in rust and ochre.
          float b1 = texture2D(uCloud, cu*3.1+.13).b, b2 = texture2D(uCloud, cu*3.1+.13+step2*.004).b, b3 = texture2D(uCloud, cu*9.7+.4).b, b4 = texture2D(uCloud, cu*9.7+.4+step2*.006).b;
          float billow = clamp(.5-(b2-b1)*3.2-(b4-b3)*1.6, .08, 1.15);
          tan1 *= mix(1., billow*(.45+.75*b1), uDeep*.9)*mix(vec3(1.), vec3(.72,.60,.50), uDeep);
          vec3 colr = mix(ground, tan1, c.g*.93); colr = mix(colr, white, c.r*.8);
          vec4 a = air(o, d, L, fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453));
          gl_FragColor = vec4(colr*a.a+a.rgb, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    // A finely divided cap: the horizon has to be a smooth curve.
    this.body = new THREE.Mesh(new THREE.SphereGeometry(R, 256, 96, 0, Math.PI * 2, 0, 0.56), this.mat);
    this.shell = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: AIR + `varying vec3 vW; void main(){ vec3 d = normalize(vW-cameraPosition); vec4 a = air(cameraPosition-uCentre, d, 1e6, fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453)); gl_FragColor = a; }` });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(R + H * 7, 128, 96), this.shell); sky.renderOrder = 1; this.body.frustumCulled = sky.frustumCulled = false;
    this.group.add(this.body, sky);
  }

  /** `deep` 0..1: how far into the air we are; the dust storm closes over the ground. */
  place(below: number, z: number, spin: number, drift: number, deep = 0) {
    this.mat.uniforms.uDeep.value = deep;
    this.group.position.set(0, -R - below, z); this.spin = spin; this.body.rotation.y = spin;
    (this.uniforms.uCentre.value as THREE.Vector3).copy(this.group.position);
    (this.mat.uniforms.uSunO.value as THREE.Vector3).copy(this.uniforms.uSunDir.value as THREE.Vector3).applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.spin);
    this.mat.uniforms.uDrift.value = drift;
  }
  dispose() { this.map.dispose(); this.clouds.dispose(); }
}

/** Night side of everything: the galaxy's band with its dust lanes, lined up with the game's own Milky Way. */
export function galaxySky(milky: Float32Array, seed: number) {
  // The band's plane is the direction its points avoid; its bright end is where they are brightest.
  const c = [0, 0, 0, 0, 0, 0], core = new THREE.Vector3();
  for (let i = 0; i < milky.length; i += 4) { const x = milky[i], y = milky[i + 2], z = -milky[i + 1], b = milky[i + 3]; c[0] += x * x; c[1] += y * y; c[2] += z * z; c[3] += x * y; c[4] += y * z; c[5] += x * z; core.add(new THREE.Vector3(x, y, z).multiplyScalar(b * b)); }
  const tr = c[0] + c[1] + c[2], m = new THREE.Matrix3().set(tr - c[0], -c[3], -c[5], -c[3], tr - c[1], -c[4], -c[5], -c[4], tr - c[2]); const axis = new THREE.Vector3(0.3, 0.9, 0.2);
  for (let i = 0; i < 60; i++) axis.applyMatrix3(m).normalize();
  core.addScaledVector(axis, -core.dot(axis)).normalize();
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { uAxis: { value: axis }, uCore: { value: core }, uSeed: { value: new THREE.Vector3(seed % 31, seed % 17, seed % 11) }, uFade: { value: 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: NOISE + /* glsl */ `varying vec3 vD; uniform vec3 uAxis, uCore, uSeed; uniform float uFade;
      void main(){ vec3 d = normalize(vD), p = d+uSeed; float lat = dot(d,uAxis), tow = .5+.5*dot(d,uCore); float warp = fbm(p*3.,4)*.16;
        float band = gauss((lat+warp*.5)/(.10+.13*tow*tow)), thin = gauss((lat+warp*.35)/.055);
        float clump = .55+.9*(fbm(p*7.,6)+.35); float dark = smoothstep(.02,.34,fbm(p*9.+20.,6)+.10)*thin*(.4+.7*tow);
        vec3 col = mix(vec3(.40,.52,.95), vec3(1.,.80,.58), tow*tow)*band*clump*(.22+.95*pow(tow,3.)); col *= 1.-.88*dark; col += vec3(.9,.22,.35)*band*smoothstep(.30,.55,fbm(p*15.+50.,5))*.25;
        vec3 g = h3(floor(d*900.)); float dust = step(.9955-.012*band, g.x)*(.3+.7*g.y); col += vec3(.85,.9,1.)*dust*(.05+.5*band);
        gl_FragColor = vec4(max(col,0.)*.46*uFade+vec3(.0016,.0022,.0046), 1.); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); mesh.frustumCulled = false; mesh.renderOrder = -20; return { mesh, mat };
}
