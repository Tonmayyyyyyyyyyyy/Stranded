// After touchdown the Kestrel's door swings open. Cold air meets warm: mist fills the
// light, and someone's shadow comes up behind it. The figure is never seen clearly,
// so it could be anyone; in the story it is the navigator, the only one awake.
// All coordinates are the ship model's own: the door faces +z, centred at (0, 2.45, 1.73).
import * as THREE from 'three';

export const DOOR = new THREE.Vector3(0, 2.445, 1.73);
const FLOOR = 1.13, LAMP = new THREE.Vector3(0.06, 2.62, -0.95), TALL = 1.84;

/** Cuts the doorway out of a hull material (add to its shader). */
export const cutDoorway = (fin: boolean) => (s: THREE.WebGLProgramParametersWithUniforms) => {
  const tip = fin ? ' vDoorP.z < 1.775 && vDoorP.y > 1.0 &&' : ''; // only the part of the fin buried inside the hull goes
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDoorP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDoorP = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDoorP;')
    .replace('void main() {', `void main() {\n  { vec2 q = abs(vDoorP.xy-vec2(0., 2.447))-vec2(.345,.53)+.09; if (vDoorP.z > 1.2 && vDoorP.z < 1.84 &&${tip}  length(max(q,0.))+min(max(q.x,q.y),0.)-.09 < 0.) discard; }`);
};

/** A person in a soft suit, standing, as a shadow: drawn as one continuous outline. */
function shadowTexture() {
  const W = 256, Hh = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const c = cv.getContext('2d')!;
  c.fillStyle = '#000'; c.fillRect(0, 0, W, Hh); c.fillStyle = '#fff'; c.filter = 'blur(1.5px)';
  const path = (pts: [number, number][]) => { // smooth closed curve through the points
    c.beginPath(); const n = pts.length, mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const s = mid(pts[n - 1], pts[0]); c.moveTo(s[0], s[1]); for (let i = 0; i < n; i++) { const m = mid(pts[i], pts[(i + 1) % n]); c.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); } c.closePath(); c.fill();
  };
  // Head (tilted a little), neck, then body with the weight on one leg and one hand reaching for the frame.
  c.save(); c.translate(131, 52); c.rotate(0.07); c.beginPath(); c.ellipse(0, 0, 27, 34, 0, 0, 7); c.fill(); c.restore();
  path([[118, 70], [146, 70], [148, 96], [164, 106], [116, 106], [114, 92]]);
  path([[112, 92], [150, 93], [172, 103], [183, 120], [178, 160], [170, 196], [168, 226], [174, 262], [160, 280], [100, 280], [90, 260], [96, 222], [92, 190], [84, 152], [78, 120], [90, 102]]);
  path([[172, 106], [189, 116], [196, 150], [199, 190], [197, 230], [200, 262], [195, 284], [184, 286], [180, 262], [180, 226], [176, 190], [168, 150]]);
  path([[92, 103], [76, 112], [66, 140], [58, 170], [44, 186], [28, 178], [18, 164], [8, 166], [12, 182], [26, 198], [46, 210], [66, 202], [78, 180], [92, 146]]);
  path([[94, 262], [134, 264], [134, 310], [128, 360], [126, 410], [128, 470], [130, 494], [96, 496], [98, 470], [98, 410], [94, 350], [90, 300]]);
  path([[130, 262], [172, 262], [176, 310], [172, 360], [174, 410], [178, 466], [188, 492], [152, 496], [150, 466], [146, 410], [140, 350], [132, 300]]);
  const t = new THREE.CanvasTexture(cv); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

const COMMON = /* glsl */ `
uniform float uT, uOpen, uLight, uWho; uniform vec3 uFig; uniform sampler2D uShadow;
float h2(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
float fb(vec2 p){ float a = .5, s = 0.; for (int i=0;i<5;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p+3.7; a *= .5; } return s; }
float who(vec2 p, float lod){ vec2 u = vec2((p.x-uFig.x)/${(TALL / 2).toFixed(3)}+.5, (p.y-${FLOOR.toFixed(2)})/${TALL.toFixed(2)}+.02); if (u.x<0.||u.x>1.||u.y<0.||u.y>1.) return 0.; return textureLod(uShadow, u, lod).r; }
// The lit part of the doorway: the door's edge sweeps clear as it swings.
float doorway(vec2 p, float soft){ vec2 q = abs(p-vec2(0.,2.447))-vec2(.345,.53)+.09; float d = length(max(q,0.))+min(max(q.x,q.y),0.)-.09; float edge = .36-.74*smoothstep(0.,.62,uOpen); return smoothstep(soft, -soft, d)*smoothstep(edge-soft, edge+soft+.01, p.x); }
`;

export class LandingDoor {
  readonly group = new THREE.Group();
  private leaf = new THREE.Group(); private glow = new THREE.PointLight(0xdcebff, 0, 9, 1.7); private mats: THREE.ShaderMaterial[] = []; private tex = shadowTexture(); private u: Record<string, THREE.IUniform>;

  constructor() {
    this.u = { uT: { value: 0 }, uOpen: { value: 0 }, uLight: { value: 0 }, uWho: { value: 0 }, uFig: { value: new THREE.Vector3(0, 0, 0.2) }, uShadow: { value: this.tex } };
    // Airlock behind the door: a short lit room. The far wall is the lamp.
    const room = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.7, metalness: 0.3, side: THREE.BackSide, envMapIntensity: 0.12 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.95, 2.46), room); box.position.set(0, FLOOR + 0.975, 0.22); this.group.add(box);
    const mk = (frag: string, o: THREE.ShaderMaterialParameters) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 vP; void main(){ vP = (vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 vP;\n${COMMON}\n${frag}`, ...o }); this.mats.push(m); return m; };
    const wall = new THREE.PlaneGeometry(0.92, 1.95); wall.translate(0, FLOOR + 0.975, -0.98);
    const lamp = new THREE.Mesh(wall, mk(`void main(){ vec2 d = (vP.xy-vec2(${LAMP.x},${LAMP.y}))*vec2(1.25,1.); float g = exp(-dot(d,d)*2.6); float fog = .7+.5*fb(vP.xy*2.4+vec2(uT*.10,-uT*.05)); gl_FragColor = vec4(vec3(.80,.91,1.)*(g*1.55+.10)*fog*uLight, 1.); }`, { blending: THREE.NormalBlending })); lamp.renderOrder = 6; this.group.add(lamp);
    // The person, between the lamp and us.
    const fig = new THREE.PlaneGeometry(0.9, 2.0); fig.translate(0, FLOOR + 1.08, 0);
    const body = new THREE.Mesh(fig, mk(`void main(){ float a = who(vP.xy, mix(5.2, 1.6, uWho)); vec2 q = vP.xy*vec2(3.,2.)+vec2(uT*.16,-uT*.10); float veil = mix(.25, .97, uWho)*(1.-.35*smoothstep(.45,.75,fb(q))*(1.-uWho*.5)); gl_FragColor = vec4(vec3(.020,.026,.036), smoothstep(.12,.75,a)*veil*smoothstep(0.,.25,uWho)); }`, { blending: THREE.NormalBlending })); body.renderOrder = 7; body.name = 'who'; this.group.add(body);
    // Mist: slices of the air from the airlock out past the sill. Each one is lit by the lamp through
    // the doorway, so the person throws a real, widening shadow through it.
    const N = 30, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i < N; i++) { const z = -0.55 + (i / (N - 1)) * 4.6, w = z > 1.7 ? 1.1 + (z - 1.7) * 0.75 : 0.45, lo = z > 1.7 ? 2.447 - 1.15 - (z - 1.7) * 0.5 : FLOOR, hi = z > 1.7 ? 3.15 + (z - 1.7) * 0.45 : 3.04; const b = pos.length / 3; pos.push(-w, lo, z, w, lo, z, w, hi, z, -w, hi, z); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const mist = new THREE.Mesh(g, mk(/* glsl */ `void main(){
        const vec3 L = vec3(${LAMP.x}, ${LAMP.y}, ${LAMP.z}); float z = vP.z, out1 = max(z-1.73, 0.);
        vec2 atDoor = L.xy+(vP.xy-L.xy)*(1.73-L.z)/max(z-L.z, .2); float door = z > 1.7 ? doorway(atDoor, .025+.05*out1) : smoothstep(.45,.22,abs(vP.x))*smoothstep(3.04,2.8,vP.y);
        float shade = 0.; if (z > uFig.z+.05) { vec2 f = L.xy+(vP.xy-L.xy)*(uFig.z-L.z)/(z-L.z); shade = who(f, 2.2+1.1*(z-uFig.z))*uWho; }
        // Air rolls out along the beam and sinks as it goes.
        vec2 q = vec2(vP.x*1.5+z*.9, vP.y*1.3+z*.55)+vec2(-uT*.06, uT*.11); float d = fb(q+fb(q*1.7+uT*.05)*.9); d = smoothstep(.22,.82,d);
        float fall = exp(-out1*.5)/(1.+.10*(z-L.z)*(z-L.z));
        float lit = door*(1.-.93*smoothstep(.1,.8,shade))*fall*uLight;
        // Cold mist spilling over the sill, seen by daylight.
        float sill = vP.y-(1.95-out1*.55), pour = z > 1.75 ? smoothstep(.22,-.12,sill)*smoothstep(-1.1,-.15,sill)*exp(-vP.x*vP.x*4.5)*exp(-out1*1.5) : 0.; float run = fb(vec2(vP.x*3.2, vP.y*1.6+uT*.42+z)); pour *= smoothstep(.28,.7,run)*smoothstep(.12,.6,uOpen);
        vec3 c = vec3(.78,.90,1.)*lit*(.12+1.3*d)*(z > 1.7 ? .30 : .12) + vec3(.50,.47,.45)*pour*.34;
        vec2 e = abs(vP.xy-vec2(0.,2.35))/vec2(1.1+out1*.6,1.05+out1*.4); c *= z > 1.7 ? smoothstep(1.,.6,max(e.x,e.y)) : 1.; gl_FragColor = vec4(c, 1.); }`, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); mist.renderOrder = 8; mist.frustumCulled = false; this.group.add(mist);
    this.glow.position.set(0.1, 2.5, 2.15); this.group.add(this.glow); this.leaf.position.set(-0.37, 0, 1.72); this.group.add(this.leaf);
    this.group.visible = false;
  }

  /** Hang the model's own door panel on a hinge. */
  hang(door: THREE.Mesh, dark: THREE.Material) {
    door.removeFromParent(); door.position.set(0.37, 0, -1.72); this.leaf.add(door);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.03), dark); pane.position.set(0.37, 2.5, 0.055); pane.rotation.x = -0.09; this.leaf.add(pane);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.02, 0.05), dark); back.position.set(0.37, 2.445, -0.03); back.rotation.x = -0.09; back.castShadow = true; this.leaf.add(back);
  }

  /** `t`: seconds since the door shot began (negative before it). */
  step(t: number, now: number, still: boolean) {
    const s = (a: number, b: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
    const open = s(0.5, 4.6), who = s(2.9, 5.9); this.group.visible = true; this.leaf.rotation.y = -1.95 * open;
    const flick = t > 0.35 && t < 1.1 && !still ? 0.75 + 0.25 * Math.sign(Math.sin(now * 47)) : 1;
    this.u.uT.value = now; this.u.uOpen.value = open; this.u.uLight.value = s(0.3, 1.6) * flick * (0.42 + 0.4 * who); this.u.uWho.value = who; this.glow.intensity = 1.5 * open;
    // Two slow steps toward the door.
    const z = 0.02 + 0.72 * s(3.1, 6.2), sway = still ? 0 : 0.012 * Math.sin(now * 1.1) + 0.03 * Math.sin((t - 3.1) * 3.1) * (1 - s(5.4, 6.2)) * s(3.1, 3.6);
    (this.u.uFig.value as THREE.Vector3).set(0.03 + sway, 0, z); const w = this.group.getObjectByName('who'); if (w) w.position.z = z;
  }
  dispose() { this.tex.dispose(); }
}
