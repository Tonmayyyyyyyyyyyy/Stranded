import type { GameState } from './store';
import { recordMedal } from './expeditionRecords';
import type { ActivityMedal } from './expeditionRecord';
import { identityKey, identityOf } from './expeditionRecord';
export function handlingTier(quality:number):ActivityMedal['tier'] { return quality>=85?'gold':quality>=60?'silver':'bronze'; }
export function recordHandling(kind:ActivityMedal['kind'],id:string,quality:number,assisted:boolean,detail:string,next:string,conditions:unknown) {
 if(!Number.isFinite(quality))return;
 recordMedal({id,kind,quality:Math.max(0,Math.min(100,quality)),tier:handlingTier(quality),assisted,detail,next,context:`${kind}:${JSON.stringify(conditions)}`});
}
export function hopContext(s:GameState,at:number) {
 const h=s.hop;if(!h)return '';
 return `${identityKey(identityOf(s))}:${JSON.stringify({from:h.fromX??s.camp?.x??0,to:h.toX,load:h.fuelLoad??null,carriedRover:!!h.carriedRover,budget:h.budget??h.cost,at})}`;
}
export function landingQuality(vertical:number,horizontal:number,padError?:number) {
 if(![vertical,horizontal].every(Number.isFinite)||padError!==undefined&&!Number.isFinite(padError))return 0;
 return Math.max(0,100-8*Math.abs(vertical)-6*Math.abs(horizontal)-(padError===undefined?15:Math.min(50,padError/5)));
}
export function burnQuality(requested:readonly number[],delivered:readonly number[]) {
 const residual=Math.hypot(...requested.map((v,i)=>v-delivered[i]));
 const tolerance=Math.max(1,Math.hypot(...requested)*.03);
 return {residual,quality:Math.max(0,100-15*residual/tolerance)};
}
