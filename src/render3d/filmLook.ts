// Shared by every opening scene: the final grade and the Kestrel's exhaust.
import * as THREE from 'three';

/** Film grade in display space: a gentle contrast curve, cool shade and warm light, soft corners, fine grain. */
export const GRADE = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(.2126,.7152,.0722));
      c = mix(c, c*c*(3.-2.*c), .38);
      c += vec3(-.012,.002,.022)*(1.-smoothstep(0.,.45,l)) + vec3(.022,.006,-.020)*smoothstep(.45,1.,l);
      c = mix(vec3(l), c, 1.1);
      vec2 q = vUv-.5; c *= 1.-.55*pow(dot(q,q)*1.7, 1.5)*(1.-smoothstep(.75,1.,l));
      c += (fract(sin(dot(gl_FragCoord.xy+fract(uT)*61., vec2(12.9898,78.233)))*43758.5453)-.5)*.022;
      gl_FragColor = vec4(c, 1.); }`,
};

/** The engine's exhaust: a bright blue-white core with shock cells, inside a soft orange sheath that splays near the ground. */
export function makePlume() {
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

