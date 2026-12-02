import { TAU } from '../engine/constants';
import { phaseIncidence, type PlanetPhase } from '../engine/planetPhase';

type Surface = 'blue' | 'giant';
const cache = new WeakMap<HTMLCanvasElement, Partial<Record<Surface, { bitmap: HTMLCanvasElement; key: string; time: number }>>>();
const surfaces = new Map<string, Uint8ClampedArray>();
function noise(x:number,y:number,z:number) {
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),f=(v:number)=>v*v*(3-2*v);
 const a=f(x-ix),b=f(y-iy),c=f(z-iz);let n=0;
 for(let i=0;i<2;i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++){let h=Math.imul(ix+i,374761393)^Math.imul(iy+j,668265263)^Math.imul(iz+k,2147483647);h=Math.imul(h^(h>>>13),1274126177);const v=((h^(h>>>16))>>>0)/4294967296;n+=v*(i?a:1-a)*(j?b:1-b)*(k?c:1-c);}
 return n;
}
/** Plausible illustrative albedo, not a recovered geographical map. Cached
 * separately from illumination, with no presentation-time rotation. */
function surface(size:number,style:Surface){
 const key=`${size}:${style}`,prior=surfaces.get(key);if(prior)return prior;
 const data=new Uint8ClampedArray(size*size*3);
 for(let row=0;row<size;row++)for(let col=0;col<size;col++){
  const u=(col+.5)*2/size-1,v=(row+.5)*2/size-1,r=u*u+v*v;if(r>=1)continue;const z=Math.sqrt(1-r),i=(row*size+col)*3;
  const n=noise(u*3+12,v*3+7,z*3+19),fine=noise(u*19+23,v*19+5,z*19+11);
  if(style==='giant'){const band=.5+.24*Math.sin(v*40+1.6*(n-.5))+.12*(fine-.5);data[i]=125+95*band;data[i+1]=101+83*band;data[i+2]=77+68*band;}
  else {const land=Math.max(0,Math.min(1,(n-.54)*18)),cloud=Math.max(0,Math.min(.9,(noise(u*9+21,v*9+6,z*9+15)*.72+fine*.28-.52)*5));
   data[i]=(24+land*55)*(1-cloud)+217*cloud;data[i+1]=(65+land*37)*(1-cloud)+225*cloud;data[i+2]=(105-land*42)*(1-cloud)+227*cloud;}
 }
 surfaces.set(key,data);return data;
}

/** Physical phase geometry with an illustrative, static material map. */
export function drawPlanetPhase(ctx: CanvasRenderingContext2D, phase: PlanetPhase, x: number, y: number,
  radius: number, blur: number, now: number, paused: boolean, style: Surface = 'blue') {
  // Do not stretch a small teaching thumbnail across a magnified instrument
  // field. Quantized buffers stay cached; seeing still limits visible detail.
  const size = radius > 128 ? 512 : radius > 64 ? 256 : 128;
  let entries = cache.get(ctx.canvas);
  if(!entries){entries={};cache.set(ctx.canvas,entries);}
  let entry = entries[style];
  if (!entry) {
    const bitmap = document.createElement('canvas');
    bitmap.width = bitmap.height = size;
    entry = { bitmap, key: '', time: -Infinity };
    entries[style] = entry;
  }
  const key = `${size}:` + [phase.cosine, phase.limbX, phase.limbY].map((value) => value.toFixed(4)).join(':');
  if (entry.key !== key && (paused || now - entry.time > 65)) {
    const target = entry.bitmap.getContext('2d')!;
    entry.bitmap.width = entry.bitmap.height = size;
    const frame = target.createImageData(size, size);
    const albedo=surface(size,style);
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      const u = (col + 0.5) * 2 / size - 1, v = (row + 0.5) * 2 / size - 1;
      const r = Math.hypot(u, v);
      if (r >= 1) continue;
      const light = phaseIncidence(phase, u, v);
      const gain = light ** 0.55;
      const i = (row * size + col) * 4, base=(row*size+col)*3;
      frame.data[i] = albedo[base]*gain;
      frame.data[i + 1] = albedo[base+1]*gain;
      frame.data[i + 2] = albedo[base+2]*gain;
      frame.data[i + 3] = 255 * Math.min(1, (1 - r) * size) * Math.min(1, gain * 5);
    }
    target.putImageData(frame, 0, 0);
    entry.key = key;
    entry.time = now;
  }
  ctx.save();
  if (blur >= 0.35) ctx.filter = `blur(${blur.toFixed(2)}px)`;
  ctx.drawImage(entry.bitmap, x - radius, y - radius, 2 * radius, 2 * radius);
  ctx.restore();
}

export function drawPhasePoint(ctx: CanvasRenderingContext2D, phase: PlanetPhase, x: number, y: number, radius: number, style: Surface = 'blue') {
  if (phase.flux < 0.0001) return;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.6);
  glow.addColorStop(0, `rgba(${style === 'giant' ? '244,220,186' : '194,226,255'},${Math.sqrt(phase.flux)})`);
  glow.addColorStop(1, style === 'giant' ? 'rgba(220,184,137,0)' : 'rgba(137,190,247,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, radius * 2.6, 0, TAU); ctx.fill();
}
