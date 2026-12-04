/** Cached, deterministic construction material; never a measured surface. */
let timber: HTMLCanvasElement | undefined;
export function drawFieldBeam(ctx:CanvasRenderingContext2D,x1:number,y1:number,x2:number,y2:number,width:number,dpr:number) {
  if(!timber){timber=document.createElement('canvas');timber.width=512;timber.height=64;const c=timber.getContext('2d')!,p=c.createImageData(512,64);for(let y=0;y<64;y++)for(let x=0;x<512;x++){const fibre=Math.sin(y*.9+Math.sin(x*.018)*.7)*.5+Math.sin(y*2.6+Math.sin(x*.035)*1.6)*.2,pores=Math.sin(x*1.93+y*7.11)*Math.sin(x*.83-y*3.17)*.12,gain=1+fibre*.17+pores,at=(y*512+x)*4;p.data[at]=111*gain;p.data[at+1]=85*gain;p.data[at+2]=61*gain;p.data[at+3]=255;}c.putImageData(p,0,0);}
  const length=Math.hypot(x2-x1,y2-y1);ctx.save();ctx.translate(x1,y1);ctx.rotate(Math.atan2(y2-y1,x2-x1));
  ctx.drawImage(timber,0,-width/2,length,width);
  const edge=ctx.createLinearGradient(0,-width/2,0,width/2);edge.addColorStop(0,'rgba(215,194,161,.3)');edge.addColorStop(.15,'rgba(0,0,0,0)');edge.addColorStop(.8,'rgba(0,0,0,.08)');edge.addColorStop(1,'rgba(13,18,22,.5)');ctx.fillStyle=edge;ctx.fillRect(0,-width/2,length,width);
  ctx.strokeStyle='rgba(31,28,23,.8)';ctx.lineWidth=.7*dpr;ctx.strokeRect(0,-width/2,length,width);ctx.restore();
}
