import { newAdventure, isCamera, isLander, isOrbital, type AdventureId } from '../../game/adventures';
import { drawAdventureCamera, drawAdventureField } from '../../render/adventure';
import { drawRover } from '../../render/rover';
import { drawStarship } from '../../render/ship';
import { drawEquipment, surfaceTexture } from '../../render/materials';
import { CanvasView } from './CanvasView';
/** Decorative covers use the same equipment/materials as the playable scene.
 * They are not observations or a source of campaign measurements. */
export function AdventureArtwork({id,index}:{id:AdventureId;index:number}) {
 return <CanvasView className="adventure-cover-art" maxFps={1} cullWhenOffscreen aria-label={`Field book cover ${index+1}`} draw={({ctx,w,h})=>{
  const s=newAdventure(id);
  if(isCamera(s)) {s.t=id==='dawn-vale'?145:150;s.elevation=id==='dawn-vale'?2.5:22;drawAdventureCamera(ctx,w,h,s,false);return;}
  if(isLander(s)){drawAdventureField(ctx,w,h,s,false);return;}
  ctx.fillStyle=isOrbital(s)?'#080e17':'#4a514c';ctx.fillRect(0,0,w,h);
  if(isOrbital(s)){drawStarship(ctx,w*.5,h*.45,.8,h*.65,{now:0,shield:false,shade:.2});return;}
  surfaceTexture(ctx,id==='blue-crossing'?'ice':id==='last-light'?'regolith':'rock',{x:0,y:0,width:w,height:h},w*.7,0,0,.95);
  if(id==='last-light'){const shadow=ctx.createLinearGradient(0,0,w,h*.5);shadow.addColorStop(0,'rgba(3,9,18,0)');shadow.addColorStop(1,'rgba(3,9,18,.85)');ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h);}
  if(id==='glass-garden')drawEquipment(ctx,'habitat',w*.46,h*.05,h*.85,h*.85,.12);
  if(id==='quiet-grid'){ctx.fillStyle='#24404b';ctx.fillRect(w*.2,h*.12,w*.5,h*.4);ctx.strokeStyle='#8a9da4';ctx.lineWidth=1;ctx.strokeRect(w*.2,h*.12,w*.5,h*.4);}
  drawRover(ctx,w*.48,h*.96,Math.min(w*.53,h*.75),{now:0,shade:id==='last-light'?.35:.08,lights:id==='last-light'});
 }}/>
}
