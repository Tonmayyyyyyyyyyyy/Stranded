import { describe, expect, it } from 'vitest';
import { flightSceneRect } from '../src/game/flightViewport';

describe('flight camera safe space',()=>{
  it.each([
    {width:390,height:844,left:12,right:12,top:320,bottom:245},
    {width:844,height:390,left:12,right:12,top:145,bottom:110},
    {width:1024,height:768,left:140,right:220,top:175,bottom:175},
    {width:1440,height:900,left:140,right:220,top:175,bottom:175},
    // Large text/caption: scene shrinks rather than placing the craft in a panel.
    {width:390,height:844,left:12,right:12,top:375,bottom:290},
  ])('keeps craft, route target and ground inside the remaining view: $width×$height',({width,height,...insets})=>{
    const scene=flightSceneRect(width,height,insets);
    const craft={x:scene.x+scene.width*.5,y:scene.y+scene.height*.48};
    const aim={x:scene.x+scene.width*.2,y:scene.y+scene.height*.48};
    const ground={x:craft.x,y:scene.y+scene.height*.88};
    for(const point of [craft,aim,ground]){
      expect(point.x).toBeGreaterThan(insets.left);expect(point.x).toBeLessThan(width-insets.right);
      expect(point.y).toBeGreaterThan(insets.top);expect(point.y).toBeLessThan(height-insets.bottom);
    }
    expect(scene.width).toBeGreaterThan(100);expect(scene.height).toBeGreaterThan(60);
  });
  it('bounds a zero-space transition inside the screen instead of producing negative or nonfinite projection dimensions',()=>{
    const scene=flightSceneRect(320,390,{left:300,right:300,top:800,bottom:800});
    expect(scene.width).toBeGreaterThan(0);expect(scene.height).toBeGreaterThan(0);
    expect(scene.x+scene.width).toBeLessThanOrEqual(320);expect(scene.y+scene.height).toBeLessThanOrEqual(390);
  });
});
