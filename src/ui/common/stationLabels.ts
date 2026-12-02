export interface LabelBox { x:number; y:number; width:number; height:number }
export interface StationLabel { x:number; y:number; width:number; height:number }
const overlaps=(a:LabelBox,b:LabelBox)=>a.x < b.x+b.width+6 && a.x+a.width+6 > b.x && a.y < b.y+b.height+6 && a.y+a.height+6 > b.y;

/** Move labels, never the scientific scene or its station anchors. Omitted labels remain in the station list. */
export function placeStationLabels(labels:StationLabel[], bounds:LabelBox, obstacles:LabelBox[]=[]): (LabelBox|null)[] {
 const occupied=[...obstacles];
 return labels.map(label=>{
  if(label.width<=0||label.height<=0||label.width>bounds.width||label.height>bounds.height)return null;
  const clamp=(x:number,y:number):LabelBox=>({x:Math.max(bounds.x,Math.min(bounds.x+bounds.width-label.width,x)),y:Math.max(bounds.y,Math.min(bounds.y+bounds.height-label.height,y)),width:label.width,height:label.height});
  const desired={x:label.x-label.width/2,y:label.y-label.height-20};
  const candidates:LabelBox[]=[];
  for(let row=-5;row<=5;row++)for(let column=-2;column<=2;column++)candidates.push(clamp(desired.x+column*(label.width+12),desired.y+row*(label.height+10)));
  candidates.sort((a,b)=>Math.hypot(a.x-desired.x,a.y-desired.y)-Math.hypot(b.x-desired.x,b.y-desired.y));
  const best=candidates.find(a=>!occupied.some(b=>overlaps(a,b)))??null;
  if(best)occupied.push(best);
  return best;
 });
}
