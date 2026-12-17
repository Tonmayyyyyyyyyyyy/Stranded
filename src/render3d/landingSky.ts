// The landing's sky. Sunlight is scattered through a thin, dusty atmosphere along
// each view ray (blue light scatters most, dust scatters forward), computed once
// into a texture. The haze over distant land is read from the same texture.
import * as THREE from 'three';

export interface Air { uniforms: Record<string, THREE.IUniform>; sky: THREE.WebGLRenderTarget }

export const AIR_GLSL = /* glsl */ `
uniform sampler2D uSky; uniform vec3 uSunDir, uDust, uDustSun; uniform float uStorm, uHaze, uGround;
vec2 skyUv(vec3 d){ return vec2(atan(d.z, d.x)/6.2831853+.5, asin(clamp(d.y,-1.,1.))/3.1415927+.5); }
vec3 skyAt(vec3 d, float lod){ return textureLod(uSky, skyUv(d), lod).rgb; }
vec3 stormAt(vec3 d){ float s = max(dot(d, uSunDir), 0.); return mix(uDust, uDust*.55, smoothstep(0.,.7,d.y)) + uDustSun*(.35*pow(s,3.)+.6*pow(s,24.)); }
vec3 throughAir(vec3 c, vec3 wp){
  vec3 v = wp - cameraPosition; float L = length(v); vec3 d = v/max(L,.001);
  float y0 = cameraPosition.y - uGround, dy = v.y/260.;
  float thin = exp(-max(y0,0.)/260.)*(abs(dy) < .01 ? 1. : (1.-exp(-dy))/dy);
  float haze = 1.-exp(-L*uHaze*(.35+.65*clamp(thin,0.,2.)));
  float dust = 1.-exp(-L*uStorm*uStorm*.011*(.25+.75*clamp(thin,0.,1.5)));
  vec3 far = skyAt(normalize(vec3(d.x, max(d.y,.0)+.035, d.z)), 3.);
  c = mix(c, far, haze);
  return mix(c, stormAt(d), dust);
}`;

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

const SCATTER = /* glsl */ `
varying vec2 vUv; uniform vec3 uSunDir;
const float PI = 3.14159265, Rg = 6371e3, Rt = 6441e3, Hr = 8200., Hm = 1500.;
const vec3 bR = vec3(5.8e-6, 13.5e-6, 33.1e-6)*.82; const vec3 bM = vec3(1.05e-5, .92e-5, .72e-5)*.8;
float hit(vec3 o, vec3 d, float R){ float b = dot(o,d), c = dot(o,o)-R*R, q = b*b-c; return q < 0. ? -1. : -b+sqrt(q); }
void main(){
  float az = (vUv.x-.5)*2.*PI, el = (vUv.y-.5)*PI; vec3 d = vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az));
  d.y = max(d.y, .004); d = normalize(d);
  vec3 o = vec3(0., Rg+300., 0.); float L = hit(o, d, Rt), ds = L/32.; vec2 od = vec2(0.); vec3 sR = vec3(0.), sM = vec3(0.);
  for (int i=0;i<32;i++){ vec3 p = o + d*(float(i)+.5)*ds; float h = length(p)-Rg; vec2 den = vec2(exp(-h/Hr), exp(-h/Hm))*ds; od += den;
    float Ls = hit(p, uSunDir, Rt)/8.; vec2 ol = vec2(0.);
    for (int j=0;j<8;j++){ float hl = length(p+uSunDir*(float(j)+.5)*Ls)-Rg; ol += vec2(exp(-hl/Hr), exp(-hl/Hm))*Ls; }
    vec3 T = exp(-(bR*(od.x+ol.x) + bM*1.1*(od.y+ol.y))); sR += T*den.x; sM += T*den.y; }
  float mu = dot(d, uSunDir), g = .74;
  float pR = 3./(16.*PI)*(1.+mu*mu), pM = 3./(8.*PI)*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu, 1.5));
  vec3 c = 21.*(sR*bR*pR*1.15 + sM*bM*pM*vec3(.74,.44,.22));
  c += vec3(.010,.014,.024);                      // light that bounced more than once
  gl_FragColor = vec4(c/(1.+c*.3), 1.);
}`;

export function makeAir(renderer: THREE.WebGLRenderer, sun: THREE.Vector3): Air {
  const sky = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  sky.texture.wrapS = THREE.RepeatWrapping;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uSunDir: { value: sun } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: SCATTER }));
  quad.frustumCulled = false; const s = new THREE.Scene(); s.add(quad);
  const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(sky); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null); renderer.toneMapping = tone;
  quad.geometry.dispose(); (quad.material as THREE.Material).dispose();
  return { sky, uniforms: {
    uSky: { value: sky.texture }, uSunDir: { value: sun }, uDust: { value: new THREE.Color(0.42, 0.235, 0.125) }, uDustSun: { value: new THREE.Color(1.5, 0.85, 0.42) },
    uStorm: { value: 0 }, uHaze: { value: 1 / 7500 }, uGround: { value: 0 },
  } };
}

/** The dome: scattered sky, the sun, high thin cloud and the passing dust. */
export function skyDome(air: Air) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...air.uniforms, uT: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: AIR_GLSL + /* glsl */ `
      varying vec3 vD; uniform float uT;
      float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ float a = .5, s = 0.; for (int i=0;i<6;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
      void main(){ vec3 d = normalize(vD); vec3 c = skyAt(d, 0.); float s = max(dot(d, uSunDir), 0.);
        // Cirrus, stretched by high wind, brighter toward the sun.
        vec2 q = d.xz/(d.y+.12); vec2 w = vec2(fb(q*1.1+3.), fb(q*1.1+9.));
        float cl = smoothstep(.52, .9, fb(vec2(q.x*.9+q.y*.5, q.y*2.6-q.x*1.1)+w*1.5 + uT*.002))*smoothstep(.02, .16, d.y);
        vec3 lit = mix(vec3(.50,.47,.50), vec3(1.5,.92,.55), pow(s, 2.5));
        c = mix(c, lit, cl*.55);
        float clear = 1.-smoothstep(.1,.9,uStorm);
        c += vec3(1.,.74,.46)*(smoothstep(.99985,.99993,s)*40. + pow(s, 2600.)*4. + pow(s, 160.)*.35)*clear;
        float band = .8+.4*fb(vec2(atan(d.z,d.x)*5.+uT*.12, d.y*7.-uT*.03));
        float k = 1.-exp(-uStorm*uStorm*(9.*exp(-max(d.y,0.)*2.2)+.6)*band);
        c = mix(c, stormAt(d)*mix(1.,band,.5), k);
        gl_FragColor = vec4(c, 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); m.frustumCulled = false; m.renderOrder = -10;
  return { mesh: m, mat };
}
