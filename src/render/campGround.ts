// The ground around camp, worked out per pixel: soil, stones and craters on a
// plane seen in true perspective, lit by the star where it really is, with the
// hills behind. Scenery only. The skyline comes straight from the landscape's own
// ridge profiles, so nothing here can move a horizon the player measures.
import soilUrl from '../assets/ground/regolith.webp';
import soilNUrl from '../assets/ground/regolith-normal.webp';
import rockUrl from '../assets/ground/rock.webp';
import rockNUrl from '../assets/ground/rock-normal.webp';
import { presentation } from '../game/accessibility';
import type { RGB } from './color';
import { AIR_LUT, AIR_READ, desertLight, getMorning } from './desertAir';
import type { SurfaceLighting } from './lighting';
import { dirFromAltAz, type Camera } from './projection';
import type { Station } from './stations';
import type { Landscape } from './terrain';

/** Height of the eye above the plain, m: it makes the ship about 10 m tall. */
const EYE = 4, PROFILE = 4096, MAX_STATIONS = 8;
/** Width of each station's shadow as a share of its height. The pendulum rig and solar array cast their own. */
const GIRTH: Partial<Record<Station['kind'], number>> = { ship: 0.17, observatory: 0.40, rover: 0.42, workshop: 0.48, probe: 0.2 };

const FRAG = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
out vec4 outC; uniform float uDesert; uniform vec3 uSunE, uSkyE; uniform vec2 uRes; uniform float uK; uniform vec3 uF, uR, uU, uSun; uniform float uDirect, uNight, uSeed, uFine; uniform vec3 uGround, uHorizon, uZenith, uKey;
uniform sampler2D uProfile, uSoil, uSoilN, uRock, uRockN; uniform vec4 uSt[${MAX_STATIONS}]; uniform int uCount; uniform vec3 uShip, uRover;
const float PI = 3.14159265, EYE = ${EYE.toFixed(1)};
${AIR_READ}
vec3 hash(vec2 p){ uvec3 v = uvec3(ivec3(ivec2(floor(p))+32768, int(uSeed))); v = v*1664525u+1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return vec3(v)/4294967295.; }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hash(i).x,hash(i+vec2(1,0)).x,f.x), mix(hash(i+vec2(0,1)).x,hash(i+vec2(1,1)).x,f.x), f.y); }
float fbm(vec2 p, int n){ float a = .5, s = 0.; for (int i=0;i<n;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p+3.7; a *= .5; } return s; }
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 profile(float az){ float x = fract(az/(2.*PI))*${PROFILE}.; int i = int(x); return mix(texelFetch(uProfile, ivec2(i%${PROFILE},0), 0).rgb, texelFetch(uProfile, ivec2((i+1)%${PROFILE},0), 0).rgb, fract(x)); }

// Is this spot where the stations stand? Nothing big may lie there or in front of them.
float camp(vec2 p){ float a = atan(p.x, p.y), d = length(p); return smoothstep(1.84, 1.94, a)*smoothstep(3.85, 3.70, a < 0. ? a+2.*PI : a)*smoothstep(14., 18., d)*smoothstep(135., 112., d); }
// A stone is a ball with flat faces cut off it. One per cell at most.
struct Stone { vec3 c; float r, flat_; vec2 id; bool on; };
Stone stone(vec2 cell, float size, float keep, float rmin, float rmax, float clear){ vec3 h = hash(cell+size*31.), g = hash(cell+size*57.+9.); Stone s; s.id = cell; s.r = mix(rmin, rmax, g.x*g.x*g.x)*size; vec2 at = (cell+.5+(h.yz-.5)*(1.-2.2*s.r/size))*size; s.flat_ = .55+.35*g.y; s.c = vec3(at, s.r*s.flat_*(.05+.30*g.z));
  float clump = smoothstep(.36, .62, vn(at/(size*7.)+size)); s.on = h.x < keep*(.25+1.2*clump) && camp(at)*clear < .02; return s; }
float hitStone(Stone s, vec3 o, vec3 d, out vec3 n){ vec3 q = vec3(1.,1.,1./s.flat_)/s.r; o = (o-s.c)*q; d = d*q; float A = dot(d,d), B = dot(o,d), C = dot(o,o)-1., D = B*B-A*C; n = vec3(0.,0.,1.); if (D < 0.) return -1.; D = sqrt(D); float a = (-B-D)/A, b = (-B+D)/A; n = o+d*a;
  for (int i=0;i<9;i++){ vec3 h = hash(s.id*3.+vec2(float(i)*17., 5.)); float z = -.25+1.15*h.x, t = 6.2832*(h.y+float(i)*.381); vec3 m = vec3(sqrt(max(0.,1.-z*z))*vec2(cos(t),sin(t)), z); float e = .60+.32*h.z-dot(o,m), v = dot(d,m);
    if (v < 0.) { float k = e/v; if (k > a) { a = k; n = m; } } else if (v > 0.) b = min(b, e/v); else if (e < 0.) return -1.; if (a > b) return -1.; }
  n = normalize(n*q); return a; }
// Walk the cells a ray crosses while it is low enough to meet a stone.
float walk(vec3 o, vec3 d, float size, float keep, float rmin, float rmax, float clear, int steps, float t0, float t1, out vec3 n, out vec2 id){ vec2 p = (o.xy+d.xy*t0)/size, c = floor(p), st = sign(d.xy), inv = size/max(abs(d.xy), vec2(1e-6)); vec2 nx = vec2(st.x > 0. ? c.x+1.-p.x : p.x-c.x, st.y > 0. ? c.y+1.-p.y : p.y-c.y)*inv+t0; float t = t0; n = vec3(0.,0.,1.); id = vec2(0.);
  for (int i=0;i<steps;i++){ Stone s = stone(c, size, keep, rmin, rmax, clear); if (s.on) { vec3 m; float k = hitStone(s, o, d, m); if (k > 0. && k < t1) { n = m; id = c; return k; } } if (nx.x < nx.y) { t = nx.x; nx.x += inv.x; c.x += st.x; } else { t = nx.y; nx.y += inv.y; c.y += st.y; } if (t > t1) break; }
  return -1.; }
vec3 A = vec3(1.1, .45, .22), B = vec3(4.6, .36, .26), C = vec3(26., .34, .30); // cell m, share filled, largest radius / cell
const vec3 SAND = vec3(.44,.252,.146), ROCK = vec3(.245,.152,.098);
float shade(vec3 p){ vec3 n; vec2 id; vec3 d = uSun; float up = max(d.z, .02); float s = 1.;
  if (walk(p, d, B.x, B.y, .03, B.z*.5, .0, 4, 0., B.x*.14/up*1.2, n, id) > 0.) s = 0.; else if (walk(p, d, C.x, C.y, .02, C.z*.28, 1., 3, 0., C.x*.08/up*1.2, n, id) > 0.) s = 0.; return s; }

vec4 ground(float az, float alt, float rim, float px){
  float rise = (rim+.0058)*smoothstep(-.10, 0., alt), a = min(alt-rise, -.0030); vec3 d = vec3(cos(a)*sin(az), cos(a)*cos(az), sin(a)), o = vec3(0.,0.,EYE); float t = EYE/-d.z; vec3 p = o+d*t; vec2 g = p.xy; float w = t*px; // w: how much ground one pixel covers, across
  // Stones, biggest first.
  vec3 n = vec3(0.,0.,1.), m; vec2 id, hid = vec2(0.); float best = t, k; int what = 0;
  if (w < .5) { float h = C.x*.085; k = walk(o, d, C.x, C.y, .02, C.z*.28, 1., 8, max(0.,(EYE-h)/-d.z), best, m, id); if (k > 0.) { best = k; n = m; hid = id+7.; what = 2; } }
  if (w < .11) { float h = B.x*.14; k = walk(o, d, B.x, B.y, .03, B.z*.5, .0, 9, max(0.,(EYE-h)/-d.z), best, m, id); if (k > 0.) { best = k; n = m; hid = id+3.; what = 2; } }
  if (w < .025 && uFine > .5) { float h = A.x*.12; k = walk(o, d, A.x, A.y, .02, A.z*.5, .0, 7, max(0.,(EYE-h)/-d.z), best, m, id); if (k > 0.) { best = k; n = m; hid = id; what = 1; } }
  p = o+d*best;
  // Soil at three scales, turned against each other so the repeat never shows.
  vec2 g1 = g*.23, g2 = mat2(.8,.6,-.6,.8)*g*.061, g3 = mat2(.3,.954,-.954,.3)*g*.0132; vec3 s1 = texture(uSoil, g1).rgb, s2 = texture(uSoil, g2).rgb, s3 = texture(uSoil, g3).rgb;
  float tone = dot(s1, vec3(.33))*.50+dot(s2, vec3(.33))*.34+dot(s3, vec3(.33))*.16; float near = smoothstep(.10, .01, w);
  vec3 alb = vec3(tone/.36); alb = max(mix(vec3(1.), alb, 1.45), vec3(.35)); vec3 tint = s2/max(dot(s2,vec3(.33)),.02); alb *= mix(vec3(1.), tint, .18);
  float patch_ = fbm(g/46.+4., 4), dust = smoothstep(.42, .66, patch_), dark = smoothstep(.50, .34, fbm(g/19.+31., 4)); alb *= 1.+.26*dust-.24*dark;
  if (what > 0) { vec3 r = texture(uRock, (p.xy+p.zz*vec2(.7,-.4))*(what == 1 ? 1.3 : .33)+hid*.37).rgb; vec3 h = hash(hid+77.); alb = vec3(dot(r,vec3(.33))/.40)*mix(.72, 1.22, h.x)*mix(vec3(1.), vec3(1.06,.98,.90), h.y); vec2 b = texture(uRockN, (p.xy+p.zz*vec2(.7,-.4))*(what == 1 ? 1.3 : .42)+hid*.37).xy*2.-1.; n = normalize(n+vec3(b, b.x*b.y)*.55); alb = mix(alb, vec3(1.05), .35*smoothstep(.06, 0., p.z)); }
  else {
    vec2 b = (texture(uSoilN, g1).xy*2.-1.)*1.05*near+(texture(uSoilN, g2).xy*2.-1.)*.75+(texture(uSoilN, g3).xy*2.-1.)*.35; b.y = -b.y;
    // Low swells, and shallow old craters away from camp.
    float e = .9; vec2 q = g/17.; float h0 = vn(q), hx = vn(q+vec2(e/17.,0.)), hy = vn(q+vec2(0.,e/17.)); b += (h0-vec2(hx,hy))*2.1; q = g/71.; h0 = vn(q); hx = vn(q+vec2(4./71.,0.)); hy = vn(q+vec2(0.,4./71.)); b += (h0-vec2(hx,hy))*2.0;
    vec2 cc = floor(g/58.); for (int i=0;i<4;i++){ vec2 c = cc+vec2(i&1,i>>1)-step(fract(g/58.), vec2(.5)); vec3 h = hash(c+400.); if (h.x > .46) continue; vec2 at = (c+.25+.5*h.yz)*58.; if (camp(at) > .01) continue; vec2 v = g-at; float R = 3.+11.*hash(c+411.).x, x = length(v)/R; if (x < 1.9) { float s = x < 1. ? x*.55 : -.42*exp(-(x-1.)*4.); s *= smoothstep(1.9,1.4,x); b -= normalize(v+1e-4)*s; alb *= 1.+.10*exp(-(x-1.)*(x-1.)*16.)-.10*smoothstep(1.,.3,x); } }
    if (uDesert > .5) { // Sand: wind ripples, laid across the wind, with firmer ground showing between the sheets.
      vec2 wd = vec2(.83,.558); float al2 = dot(g,wd), sheet = smoothstep(.34,.60,fbm(g/37.+11.,3)); b *= mix(.75,.30,sheet); alb = mix(alb, vec3(1.10), .55*sheet);
      float p1 = (al2+vn(g*.11)*3.2+vn(g*.55)*.45)*6.2832/.46, p2 = (al2+vn(g*.035+5.)*17.)*6.2832/7.5; float f1 = smoothstep(.20,.04,w/.46*2.), c1 = cos(p1+.45*sin(p1)), c2 = cos(p2+.5*sin(p2));
      b += wd*(c1*.34*f1*sheet+c2*.13*smoothstep(3.,.6,w)); alb *= 1.+.07*sin(p1)*f1*sheet+.05*sin(p2)*sheet; b += (h0-vec2(hx,hy))*1.6; }
    // People have been here: swept ground under the ship, rover tracks, a trodden path.
    vec2 v = g-uShip.xy; float r = length(v); if (r < 16.) { float ray = fbm(vec2(atan(v.y,v.x)*5., r*.12), 3); alb *= 1.-.30*smoothstep(12.5, 3., r+ray*6.)+.14*smoothstep(5.,11.,r)*smoothstep(15.,11.,r)*ray; }
    vec2 ab = uRover.xy-uShip.xy; float L = length(ab); vec2 u = ab/L, side = vec2(-u.y,u.x); float al = dot(v,u), off = dot(v,side)+2.6*sin(al*.055)-1.2; if (al > 6. && al < L+1.) { float tr = min(abs(off-.95), abs(off+.95)); float in_ = smoothstep(.34+w, .22, tr); alb *= 1.-.24*in_; b += side*.35*in_*sin(al*8.5)*near; }
    for (int i=0;i<uCount;i++){ vec2 to = uSt[i].xy-uShip.xy; float l = length(to); if (l < 1.) continue; vec2 e1 = to/l; float s = dot(v,e1), y = dot(v,vec2(-e1.y,e1.x))+1.1*sin(s*.13+float(i)*2.); if (s > 4. && s < l) alb *= 1.-.10*exp(-y*y*1.6)*(.5+vn(g*1.9)); }
    b *= .8; n = normalize(vec3(b, 1.)); }
  // Contact darkening where stones meet the soil.
  float ao = 1.; if (what == 0) { Stone s = stone(floor(g/C.x), C.x, C.y, .02, C.z*.28, 1.); if (s.on) ao *= 1.-.55*exp(-pow(max(length(g-s.c.xy)/s.r-.8,0.)*2.6, 1.3)); s = stone(floor(g/B.x), B.x, B.y, .03, B.z*.5, .0); if (s.on && w < .2) ao *= 1.-.55*exp(-pow(max(length(g-s.c.xy)/s.r-.8,0.)*2.6, 1.3)); } else ao = mix(.55, 1., smoothstep(0., .5, p.z/(what == 1 ? .06 : .5)));
  float sun = 0.; if (uSun.z > .004 && uDirect > .01) { sun = max(dot(n, uSun), 0.)/max(uSun.z, .24); if (w < .3 && sun > 0.) sun *= shade(p+n*.02);
    // The stations' own shadows, lying the way the light falls.
    vec2 away = -uSun.xy/max(length(uSun.xy),1e-3); float len = length(uSun.xy)/max(uSun.z,.05);
    for (int i=0;i<uCount;i++){ vec4 s = uSt[i]; float l = min(len*s.z, 90.); vec2 v = p.xy-s.xy; float x = dot(v,away), y = abs(dot(v,vec2(-away.y,away.x))), f = clamp(x/max(l,.01),0.,1.); float wide = s.w*(1.-.60*f*f), soft = .12+.05*max(x,0.)+w; float q = smoothstep(wide+soft, wide-soft, y)*smoothstep(-s.w-soft, -s.w*.4, x)*smoothstep(l+soft, l-soft, x); sun *= 1.-.92*q*(1.-.35*f); } }
  if (uDesert > .5) { vec3 c = (what > 0 ? ROCK*mix(vec3(1.), SAND/ROCK, .45*smoothstep(.25,.95,n.z)) : SAND)*alb*(uSkyE*ao*(.45+.55*n.z)+uSunE*sun*max(uSun.z,.24)); c = toneMap(c)+uFloor*.22*alb;
    if (uNight > 0.) { vec3 lamp = vec3(uShip.xy*.90, 4.6)-p; float dd = length(lamp); float f = max(dot(n, lamp/dd)*.75+.14, 0.)/(1.+dd*dd*(1.+dd*dd*.0012)/34.); c += uNight*SAND*2.3*alb*ao*(vec3(1.,.52,.22)*f*.80+vec3(.0014,.0020,.0036)*(.5+.5*n.z)); vec3 l2 = vec3(uRover.xy,1.6)-p; dd = length(l2); c += uNight*SAND*2.*alb*vec3(.9,.95,1.)*max(dot(n,l2/dd),0.)/(1.+dd*dd/3.)*.12; }
    return vec4(mix(c, airAt(normalize(vec3(d.xy,.035))), (1.-exp(-best/1300.))*mix(1.,.55,uNight)), 1.); }
  vec3 key = uKey/max(dot(uKey,vec3(.3333)),.01), sky = uZenith/max(dot(uZenith,vec3(.3333)),.001); float amb = .36+.10*n.z;
  vec3 light = amb*ao*mix(vec3(1.), sky, .22*uDirect)+sun*.66*uDirect*mix(vec3(1.),key,.5)+(1.-uDirect)*.54*ao*(.55+.45*n.z);
  vec3 col = uGround*alb*light;
  // Night: the lamp on the ship's leg, and a little starlight so the plain isn't a hole.
  if (uNight > 0.) { vec3 lamp = vec3(uShip.xy*.90, 4.6)-p; float dd = length(lamp); float f = max(dot(n, lamp/dd)*.75+.14, 0.)/(1.+dd*dd*(1.+dd*dd*.0012)/34.); col += uNight*alb*ao*(vec3(1.,.60,.30)*f*1.05+vec3(.0030,.0040,.0068)*(.5+.5*n.z)); vec3 l2 = vec3(uRover.xy,1.6)-p; dd = length(l2); col += uNight*alb*vec3(.9,.95,1.)*max(dot(n,l2/dd),0.)/(1.+dd*dd/3.)*.16; }
  float far = 1.-exp(-best/820.); col = mix(col, uHorizon, far*.55); return vec4(col, 1.); }

// A hillside a few km off: broad spurs with loose rock between them, softer with distance.
float slopeH(vec2 q, vec2 warp){ vec2 v = q+warp; return fbm(v*vec2(1.5,.55), 4)*1.15+fbm(v*vec2(4.2,1.9)+7., 4)*.36+fbm(v*vec2(13.,8.)+3., 3)*.085; }
vec3 hill(float az, float alt, float rim, float slope, float D, float haze, float px){
  vec2 q = vec2(az*D, alt*D*1.6)/mix(230., 620., haze); float down = (rim-alt)*D/260.; vec2 warp = (vec2(fbm(q*.9+uSeed*.01,3), fbm(q*.9+9.,3))-.5)*.7; float e = .02;
  float h = slopeH(q, warp); vec2 g = (vec2(h)-vec2(slopeH(q+vec2(e,0.), warp), slopeH(q+vec2(0.,e), warp)))/e*mix(.62,.40,haze); vec2 t = (texture(uRockN, q*vec2(.55,.8)).xy*2.-1.)*.50*(1.-.7*haze); g += vec2(t.x, -t.y);
  vec3 right = vec3(cos(az),-sin(az),0.), back = -vec3(sin(az),cos(az),0.), up = vec3(0.,0.,1.); vec3 n = normalize(back*.60+up*.74-right*clamp(slope*1.1,-.8,.8)*smoothstep(1.6,0.,down)+right*g.x+(up*.75-back*.5)*g.y);
  vec3 r = texture(uRock, q*vec2(.55,.8)).rgb; float tone = mix(1., dot(r,vec3(.33))/.40, .55*(1.-.8*haze)); tone *= .88+.24*fbm(vec2(q.x*.4, q.y*3.4)+warp*2., 3); tone *= mix(.90, 1.08, smoothstep(.55,1.05,h)); float scree = smoothstep(.25,1.6,down); tone = mix(tone, 1.14, .45*scree);
  float sun = uSun.z > .002 ? max(dot(n,uSun),0.)/max(uSun.z,.42) : 0.; vec3 key = uKey/max(dot(uKey,vec3(.3333)),.01), sky = uZenith/max(dot(uZenith,vec3(.3333)),.001);
  if (uDesert > .5) { vec3 c = mix(ROCK*1.15, SAND*.92, .25+.55*scree)*tone*(uSkyE*(.5+.5*n.z)+uSunE*sun*max(uSun.z,.42)); c = toneMap(c)+uFloor*.20*tone; return mix(c, airAt(normalize(vec3(sin(az),cos(az),.045))), mix(.20,.64,haze)*mix(1.,.8,uNight)); }
  vec3 light = (.42+.10*n.z)*mix(vec3(1.),sky,.14*uDirect)+min(sun,1.7)*.60*uDirect*mix(vec3(1.),key,.5)+(1.-uDirect)*.48*(.6+.4*n.z);
  vec3 col = uGround*1.12*tone*light; col += uNight*vec3(.0008,.0012,.0024)*tone; return mix(col, uHorizon, .06+.46*haze); }

void main(){ if (uDesert > .5) { A.y = .15; B.y = .12; C.y = .20; } vec2 f = vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y), xy = vec2(f.x-uRes.x*.5, uRes.y*.5-f.y)/(2.*uK); float r2 = dot(xy,xy), s = 2./(1.+r2); vec3 d = uF*((1.-r2)/(1.+r2))+(uR*xy.x+uU*xy.y)*s; float alt = asin(clamp(d.z,-1.,1.)), az = atan(d.x,d.y), px = s*.5/uK;
  vec3 P = profile(az); float e = .004; vec3 sl = (profile(az+e)-profile(az-e))/(2.*e); vec3 cover = clamp((P-alt)/px+.5, 0., 1.); float top = max(cover.x,max(cover.y,cover.z)); if (top <= 0.) { outC = vec4(0.); return; }
  vec3 c = vec3(0.); if (cover.x > 0. && cover.y < 1. && cover.z < 1.) c = hill(az, alt, P.x, sl.x, 11000., 1., px); if (cover.y > 0. && cover.z < 1.) c = mix(c, hill(az, alt, P.y, sl.y, 5200., .22, px), cover.x > 0. ? cover.y : 1.); if (cover.z > 0.) c = mix(c, ground(az, alt, P.z, px).rgb, max(cover.x,cover.y) > 0. ? cover.z : 1.);
  c = pow(max(c, 0.), vec3(1./2.2)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453)-.5)/200.; outC = vec4(clamp(c,0.,1.)*top, top); }`;

// The sky itself, above the ground picture in the same canvas.
const SKY = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2D; out vec4 outC; uniform vec2 uRes, uOff; uniform float uK, uMilky, uT; uniform vec3 uF, uR, uU, uSun, uHigh; uniform mat3 uGal;
${AIR_READ}
float h1(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p, int n){ float a = .5, s = 0.; for (int i=0;i<n;i++){ s += a*vn(p); p = p.yzx*2.03+vec3(1.7,9.2,4.4); a *= .52; } return s; }
void main(){ vec2 fc = gl_FragCoord.xy-uOff, f = vec2(fc.x, uRes.y-fc.y), xy = vec2(f.x-uRes.x*.5, uRes.y*.5-f.y)/(2.*uK); float r2 = dot(xy,xy), s = 2./(1.+r2); vec3 d = normalize(uF*((1.-r2)/(1.+r2))+(uR*xy.x+uU*xy.y)*s); float px = s*.5/uK;
  vec3 raw = airRaw(d)*uEye; float mu = max(dot(d,uSun),0.);
  // Thin, high streaks of ice and dust, combed out by the wind. They catch the light long after the ground has lost it.
  float up = max(d.z,0.); vec2 q = d.xy/(up+.10); q = mat2(.83,-.558,.558,.83)*q; float T = uT*.004; vec2 w = vec2(fb(vec3(q*.55,T),4), fb(vec3(q*.55+7.,T),4))-.5;
  float body = fb(vec3(q.x*.34+w.x*1.3, q.y*1.5+w.y*1.6, T+2.), 6), fine = fb(vec3(q.x*1.3+w.x*2.6, q.y*8.+w.y*4., T+5.), 5); float cl = smoothstep(.50,.80,body)*smoothstep(.22,.72,fine)*smoothstep(.015,.16,up)*smoothstep(1.,.55,up);
  vec3 lit = uHigh*(.30+.55*pow(mu,6.)+.5*pow(mu,60.))+raw*.55; raw = mix(raw, lit, cl*.62);
  vec3 c = skyTone(raw)+uFloor;
  if (uMilky > 0.) { vec3 g = normalize(uGal*d); float l = atan(g.y,g.x), b = asin(clamp(g.z,-1.,1.)), core = exp(-l*l/1.1), arm = .55+.45*cos(l*.5);
    float warp = (fb(g*3.1+4.,4)-.5)*.10; float bb = b+warp*(1.-.5*core), wide = .085+.085*core; float band = exp(-bb*bb/(wide*wide)), thin = exp(-bb*bb/(.055*.055)); float cloud = fb(g*7.+1.,6), knots = fb(g*19.+8.,5);
    float glow = band*(.28+.95*smoothstep(.30,.72,cloud))*(.42+.95*core)*(.75+.5*knots)*arm+.10*exp(-b*b/.16)*core;
    float rift = smoothstep(.40,.66,fb(vec3(g.xy*8.5,g.z*15.)+13.,6)+.16*thin-.04)*exp(-bb*bb/(.085*.085))*(.45+.55*core); glow *= 1.-.82*rift;
    // Unresolved stars: far fainter than anything in the catalogue.
    vec2 lb = vec2(l*cos(b), b)/.0052, id = floor(lb); float h = h1(vec3(id,3.)), hb = h1(vec3(id,9.)); vec2 o = vec2(h1(vec3(id,5.)), h1(vec3(id,7.)))-.5; float rr = length(fract(lb)-.5-o*.6)*.0052/max(px*.75,.0005); float grain = step(1.-.55*band*(1.-.7*rift)-.05, h)*exp(-rr*rr)*hb*hb;
    float air = smoothstep(.0,.30,up); vec3 tint = mix(vec3(.62,.74,1.), vec3(1.,.76,.52), clamp(core*1.1*(1.-.35*knots),0.,1.)); tint = mix(tint, vec3(1.,.62,.46), .35*rift);
    c += uMilky*air*(tint*glow*glow*.16+vec3(.85,.9,1.)*grain*.20)*(1.-.5*cl); }
  c = pow(max(c,0.), vec3(1./2.2)); float n = fract(52.9829189*fract(dot(fc,vec2(.06711056,.00583715)))), n2 = fract(sin(dot(fc,vec2(12.9898,78.233)))*43758.5453); outC = vec4(clamp(c+(n+n2-1.)/255.,0.,1.),1.); }`;

// Sand on the move: thin sheets sliding over the plain at a few heights, drawn only while it blows.
export const WIND = [0.83, 0.558] as const; // the way it blows (east, north); the ripples lie across it
const DUST = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2D; out vec4 outC; uniform vec2 uRes, uOff; uniform float uK, uT, uBlow, uNight; uniform vec3 uF, uR, uU, uSun, uSunE, uSkyE, uShip; ${AIR_READ}
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.5+vn(p*2.1+3.7)*.28+vn(p*4.3+9.1)*.15+vn(p*8.9+1.3)*.07; }
void main(){ vec2 fc = gl_FragCoord.xy-uOff, f = vec2(fc.x, uRes.y-fc.y), xy = vec2(f.x-uRes.x*.5, uRes.y*.5-f.y)/(2.*uK); float r2 = dot(xy,xy), s = 2./(1.+r2); vec3 d = normalize(uF*((1.-r2)/(1.+r2))+(uR*xy.x+uU*xy.y)*s); vec2 wd = vec2(${WIND.join(',')}), sd = vec2(-wd.y,wd.x);
  float clear = 1.; vec3 col = vec3(0.); float far = 0.;
  for (int i=0;i<4;i++){ float H = i == 0 ? .06 : i == 1 ? .40 : i == 2 ? 1.1 : 2.2, drop = max(-d.z, .004), t = (${EYE.toFixed(1)}-H)/drop; vec2 g = d.xy*t; float al = dot(g,wd), ac = dot(g,sd), v = i == 0 ? 9. : 11.+float(i)*2., big = fb(vec2((al-uT*v*.8)/60., ac/34.)+float(i)*7.);
    ac += (vn(vec2((al-uT*v)/9., ac/6.)+float(i)*3.)-.5)*3.; float n = mix(fb(vec2((al-uT*v)/(i == 0 ? 5.5 : 14.), ac/(i == 0 ? .42 : 2.6))+float(i)*13.), .5, i == 0 ? 0. : smoothstep(60., 260., t)); /* far off, the streaks melt into a haze */ float edge = i == 0 ? .47 : .38;
    float a = smoothstep(edge, edge+.30, n)*smoothstep(.70-.45*uBlow, 1.0-.45*uBlow, big+.25)*uBlow; a *= (i == 0 ? .75 : .62/(1.+float(i)*.28))*min(1., .50+.016*t); a *= smoothstep(6., 16., t)*exp(-t/(i == 0 ? 60. : 420.))*smoothstep(.002, -.004, d.z); col += clear*a*vec3(1.); clear *= 1.-a; far += a*t; }
  float a = 1.-clear; if (a < .003) { outC = vec4(0.); return; }
  float mu = max(dot(d,uSun),0.); vec3 lit = vec3(.74,.50,.33)*(uSkyE*1.35+uSunE*(.30+1.3*pow(mu,5.))); vec3 c = mix(toneMap(lit), airAt(normalize(vec3(d.xy,.035))), .30);
  if (uNight > 0.) { vec2 g = d.xy*(${EYE.toFixed(1)}/max(-d.z,.004)); float r = length(g-uShip.xy*.9); c += uNight*vec3(1.,.52,.22)*.26/(1.+r*r*.010)+uNight*vec3(.010,.011,.014); }
  c = pow(max(c,0.), vec3(1./2.2)); outC = vec4(clamp(c,0.,1.)*a, a); }`;

interface Part { prog: WebGLProgram; loc: (n: string) => WebGLUniformLocation | null }
interface Layer { gl: WebGL2RenderingContext; canvas: HTMLCanvasElement; ground: Part; sky: Part | null; dust: Part | null; lut: Part | null; fbo: WebGLFramebuffer | null; loaded: number; land: Landscape | null; key: string; skyKey: string; airKey: string }
let layer: Layer | null | undefined;
/** Share of full detail. It steps down if the view can't keep up while it is moving. */
let detail = 1, lastDraw = 0, slow = 0;

function build(): Layer | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const part = (src: string, name: string): Part | null => {
    const sh = (type: number, text: string) => { const q = gl.createShader(type)!; gl.shaderSource(q, text); gl.compileShader(q); return q; }, prog = gl.createProgram()!, fs = sh(gl.FRAGMENT_SHADER, src);
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1., 0., 1.); }')); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(`Camp ${name} shader:`, gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(prog)); return null; }
    const seen = new Map<string, WebGLUniformLocation | null>(); return { prog, loc: (n) => { if (!seen.has(n)) seen.set(n, gl.getUniformLocation(prog, n)); return seen.get(n)!; } };
  };
  const ground = part(FRAG, 'ground'); if (!ground) return null;
  gl.bindVertexArray(gl.createVertexArray());
  // The scattered sky is kept in a small floating-point texture. Without support for that, the plain sky stays.
  let sky: Part | null = null, dust: Part | null = null, lut: Part | null = null, fbo: WebGLFramebuffer | null = null;
  if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) {
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 256, 128, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (ok) { lut = part(AIR_LUT, 'air'); sky = part(SKY, 'sky'); if (!lut) sky = null; if (sky) dust = part(DUST, 'dust'); }
  }
  if (sky) { gl.useProgram(sky.prog); gl.uniform1i(sky.loc('uAir'), 5); }
  if (dust) { gl.useProgram(dust.prog); gl.uniform1i(dust.loc('uAir'), 5); }
  gl.useProgram(ground.prog); gl.uniform1i(ground.loc('uAir'), 5);
  const made: Layer = { gl, canvas, ground, sky, dust, lut, fbo, loaded: 0, land: null, key: '', skyKey: '', airKey: '' };
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  [['uSoil', soilUrl], ['uSoilN', soilNUrl], ['uRock', rockUrl], ['uRockN', rockNUrl]].forEach(([name, url], i) => {
    gl.uniform1i(ground.loc(name), i + 1); const tex = gl.createTexture(), img = new Image();
    img.onload = () => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); made.loaded++; made.key = made.skyKey = ''; };
    img.src = url; });
  gl.uniform1i(ground.loc('uProfile'), 0);
  canvas.addEventListener('webglcontextlost', () => { layer = null; });
  return made;
}

export interface CampLook { ground: RGB; horizon: RGB; zenith: RGB }

const ready = (cam: Camera): Layer | null => {
  if (presentation.quality === 'low') return null;
  if (layer === undefined) { try { layer = build(); } catch { layer = null; } }
  return !layer || layer.loaded < 4 || cam.w < 2 || cam.h < 2 ? null : layer;
};
/** Picture size: full detail up to about 2 million pixels; above that it is drawn smaller and stretched. The canvas holds the blowing sand (at half size), the sky and the ground. */
function fit(L: Layer, cam: Camera) {
  const most = presentation.quality === 'high' ? 3.6e6 : window.matchMedia('(pointer: coarse)').matches ? 0.9e6 : 2.1e6, s = Math.min(1, Math.sqrt(most / (cam.w * cam.h))) * detail, w = Math.max(1, Math.round(cam.w * s)), h = Math.max(1, Math.round(cam.h * s));
  if (L.canvas.width !== w || L.canvas.height !== h * 2 + (h >> 1)) { L.canvas.width = w; L.canvas.height = h * 2 + (h >> 1); L.key = L.skyKey = ''; }
  return { s, w, h };
}
function setView(L: Layer, part: Part, cam: Camera, k: number, w: number, h: number, sun: readonly number[]) {
  const { gl } = L, v3 = (n: string, v: ArrayLike<number>) => gl.uniform3f(part.loc(n), v[0], v[1], v[2]), f = dirFromAltAz(cam.alt, cam.az), n = Math.hypot(f[0], f[1]) || 1, r = [f[1] / n, -f[0] / n, 0];
  v3('uF', f); v3('uR', r); v3('uU', [r[1] * f[2], -r[0] * f[2], r[0] * f[1] - r[1] * f[0]]); gl.uniform2f(part.loc('uRes'), w, h); gl.uniform1f(part.loc('uK'), k); v3('uSun', sun); return v3;
}
const steps = (v: readonly number[], n: number) => v.map((x) => Math.round(x * n)).join('/');

/** Draws the desert sky behind the stars. Returns false when it can't, so the plain gradient is used.
 * `milky`: the Milky Way's axes in the local sky, and how clearly it shows tonight. */
export function drawDesertSky(ctx: CanvasRenderingContext2D, cam: Camera, scale: number, sun: readonly number[], sunAltDeg: number, star: RGB, milky: { axes: readonly (readonly number[])[]; show: number }, now: number): boolean {
  const L = ready(cam); if (!L?.sky || !L.lut) return false;
  const { gl, canvas } = L, { s, w, h } = fit(L, cam), light = desertLight(sunAltDeg, star), airKey = `${getMorning()}|${sunAltDeg.toFixed(2)}|${star.map(Math.round)}`;
  if (airKey !== L.airKey) { L.airKey = airKey; L.skyKey = L.key = ''; gl.useProgram(L.lut.prog); gl.bindFramebuffer(gl.FRAMEBUFFER, L.fbo); gl.viewport(0, 0, 256, 128); gl.uniform1f(L.lut.loc('uAlt'), (sunAltDeg * Math.PI) / 180); gl.uniform1f(L.lut.loc('uDawn'), getMorning()); const c = star.map((v) => (v / 255) ** 2.2), m = Math.max(...c, 0.01); gl.uniform3f(L.lut.loc('uStar'), c[0] / m, c[1] / m, c[2] / m); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  const key = [cam.az.toFixed(5), cam.alt.toFixed(4), cam.fov.toFixed(4), steps(sun, 400), milky.show.toFixed(2), milky.show > 0 ? steps(milky.axes[0], 1500) + steps(milky.axes[2], 1500) : '', presentation.reducedMotion ? 0 : Math.floor(now / 250)].join();
  if (key !== L.skyKey) {
    L.skyKey = key; gl.useProgram(L.sky.prog); gl.viewport(0, h, w, h); const v3 = setView(L, L.sky, cam, scale * s, w, h, sun); gl.uniform2f(L.sky.loc('uOff'), 0, h);
    gl.uniform1f(L.sky.loc('uEye'), light.eye); v3('uFloor', light.floor); v3('uHigh', light.high); gl.uniform1f(L.sky.loc('uMilky'), milky.show); gl.uniform1f(L.sky.loc('uT'), presentation.reducedMotion ? 0 : now / 1000);
    const a = milky.axes; gl.uniformMatrix3fv(L.sky.loc('uGal'), false, [a[0][0], a[1][0], a[2][0], a[0][1], a[1][1], a[2][1], a[0][2], a[1][2], a[2][2]]); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  ctx.drawImage(canvas, 0, h >> 1, w, h, 0, 0, cam.w, cam.h);
  return true;
}

/** Draws the ground and hills over the sky. Returns false when it can't, so the plain 2D ground is used.
 * `desert`: the star's colour, when the land should take its light from the desert sky. */
export function drawCampGround(ctx: CanvasRenderingContext2D, cam: Camera, scale: number, land: Landscape, look: CampLook, lighting: SurfaceLighting, sunAltDeg: number, stations: readonly Station[], desert?: RGB): boolean {
  const L = ready(cam); if (!L) return false;
  const { gl, canvas } = L, { s, w, h } = fit(L, cam), sun = lighting.sun, sand = !!desert && !!L.sky;
  // Only drawn again when the view or the light has changed enough to see.
  const key = [cam.az.toFixed(5), cam.alt.toFixed(4), cam.fov.toFixed(4), steps(sun, 400), look.ground.map((v) => v.toFixed(1)), look.horizon.map(Math.round), stations.length, sand].join();
  if (key !== L.key || land !== L.land) {
    const at = performance.now(), gap = at - lastDraw; lastDraw = at;
    if (gap < 400) { slow = Math.max(0, slow + (gap > 34 ? 1 : -1)); if (slow > 24 && detail > 0.5) { detail *= 0.75; slow = 0; } }
    L.key = key; const G = L.ground; gl.useProgram(G.prog); gl.viewport(0, 0, w, h);
    if (land !== L.land) {
      L.land = land; const d = new Float32Array(PROFILE * 4); for (let i = 0; i < PROFILE; i++) { const az = (i / PROFILE) * Math.PI * 2; for (let k = 0; k < 3; k++) d[i * 4 + k] = land.ridges[k]?.alt(az) ?? -1; }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, PROFILE, 1, 0, gl.RGBA, gl.FLOAT, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    const v3 = setView(L, G, cam, scale * s, w, h, sun), f1 = (n: string, v: number) => gl.uniform1f(G.loc(n), v), lin = (c: RGB) => c.map((v) => (Math.max(0, v) / 255) ** 2.2);
    f1('uDirect', Math.max(0, Math.min(1, (sunAltDeg + 0.5) / 5))); f1('uNight', Math.max(0, Math.min(1, (-3 - sunAltDeg) / 6))); f1('uSeed', (land.seed ?? 0) % 997); f1('uFine', w * h > 5e5 || s === 1 ? 1 : 0); f1('uDesert', sand ? 1 : 0);
    if (sand) { const q = desertLight(sunAltDeg, desert!); f1('uEye', q.eye); v3('uFloor', q.floor); v3('uSunE', q.sun); v3('uSkyE', q.sky); }
    v3('uGround', lin(look.ground)); v3('uHorizon', lin(look.horizon)); v3('uZenith', lin(look.zenith)); v3('uKey', lin(lighting.keyColor));
    const spot = (q?: Station) => { if (!q) return [0, 20, 0]; const d = EYE / Math.tan(Math.max(0.01, -q.alt)); return [d * Math.sin(q.az), d * Math.cos(q.az), d]; };
    const solid = stations.filter((q) => GIRTH[q.kind]).slice(0, MAX_STATIONS), data = new Float32Array(MAX_STATIONS * 4);
    solid.forEach((q, i) => { const [x, y, d] = spot(q), tall = q.size * d; data.set([x, y, tall, tall * GIRTH[q.kind]!], i * 4); });
    gl.uniform4fv(G.loc('uSt[0]'), data); gl.uniform1i(G.loc('uCount'), solid.length); v3('uShip', spot(stations.find((q) => q.kind === 'ship'))); v3('uRover', spot(stations.find((q) => q.kind === 'rover')));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  ctx.drawImage(canvas, 0, h + (h >> 1), w, h, 0, 0, cam.w, cam.h);
  return true;
}

/** Sand blowing low over the plain. `blow`: 0 to 1. Draw it between the ground and the stations. */
export function drawBlowingSand(ctx: CanvasRenderingContext2D, cam: Camera, scale: number, sun: readonly number[], sunAltDeg: number, star: RGB, ship: Station | undefined, blow: number, now: number) {
  if (blow < 0.01 || presentation.reducedMotion) return;
  const L = ready(cam); if (!L?.dust) return;
  const { gl, canvas } = L, { s, w, h } = fit(L, cam), hw = w >> 1, hh = h >> 1, light = desertLight(sunAltDeg, star), D = L.dust; if (hw < 1 || hh < 1) return;
  gl.useProgram(D.prog); gl.viewport(0, 2 * h, hw, hh); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 2 * h, hw, hh);
  const v3 = setView(L, D, cam, scale * s * (hw / w), hw, hh, sun), f1 = (n: string, v: number) => gl.uniform1f(D.loc(n), v), far = ship ? EYE / Math.tan(Math.max(0.01, -ship.alt)) : 0;
  gl.uniform2f(D.loc('uOff'), 0, 2 * h); f1('uEye', light.eye); v3('uFloor', light.floor); v3('uSunE', light.sun); v3('uSkyE', light.sky); v3('uShip', ship ? [far * Math.sin(ship.az), far * Math.cos(ship.az), 0] : [0, 1e4, 0]);
  f1('uNight', Math.max(0, Math.min(1, (-3 - sunAltDeg) / 6))); f1('uBlow', blow); f1('uT', (now / 1000) % 3600); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  ctx.drawImage(canvas, 0, 0, hw, hh, 0, 0, cam.w, cam.h);
}
