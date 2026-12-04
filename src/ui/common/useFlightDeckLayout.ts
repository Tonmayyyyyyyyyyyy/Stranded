import { useLayoutEffect, useRef } from 'react';
import { flightSceneRect } from '../../game/flightViewport';

/** Convert the reserved CSS-pixel scene to the canvas backing-pixel space. */
export function readFlightScene(root: HTMLDivElement | null, width: number, height: number) {
  const sx = width / Math.max(1, root?.clientWidth ?? width), sy = height / Math.max(1, root?.clientHeight ?? height);
  const box = root?.dataset.flightScene?.split(',').map(Number);
  return box?.length === 4 && box.every(Number.isFinite)
    ? { x:box[0]*sx, y:box[1]*sy, width:box[2]*sx, height:box[3]*sy }
    : flightSceneRect(width,height,{top:height*.24,bottom:height*.22,left:width*.12,right:width*.12});
}

/** Measure the wrapped toolbar, instructions and controls before placing live readouts. */
export function useFlightDeckLayout(mode: unknown) {
  const deck = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = deck.current;
    if (!root) return;
    const toolbar=root.querySelector<HTMLElement>('.flight-toolbar'), instructions=root.querySelector<HTMLElement>('.prologue-echo');
    const controls=root.querySelector<HTMLElement>('.prologue-controls');
    const caption=root.querySelector<HTMLElement>('.flight-caption-slot');
    const primary=root.querySelector<HTMLElement>('.flight-primary-readouts'), attitude=root.querySelector<HTMLElement>('.flight-attitude');
    const hud=root.querySelector<HTMLElement>('.prologue-hud'), corridor=root.querySelector<HTMLElement>('.prologue-corridor');
    const layout=()=>{
      const box=root.getBoundingClientRect(), instructionTop=(toolbar?.getBoundingClientRect().bottom??box.top+66)-box.top+12;
      const compact=box.height<=520&&box.width>=600;
      const top=compact?instructionTop:instructionTop+(instructions?.getBoundingClientRect().height??0)+12;
      const bottom=(controls?.getBoundingClientRect().top??box.bottom-90)-box.top;
      root.style.setProperty('--landing-instructions-top',`${instructionTop}px`);
      root.style.setProperty('--landing-readouts-top',`${top}px`);
      root.style.setProperty('--landing-readouts-height',`${Math.max(80,bottom-top-12)}px`);
      const visible=(el:HTMLElement|null)=>!!el&&el.getBoundingClientRect().height>0&&getComputedStyle(el).display!=='none';
      const small=box.width<=760||box.height<=520;
      const primaryBottom=visible(primary)?primary!.getBoundingClientRect().bottom-box.top:top;
      const attitudeBottom=small&&visible(attitude)?attitude!.getBoundingClientRect().bottom-box.top:top;
      const left=!small&&visible(attitude)?attitude!.getBoundingClientRect().right-box.left+16:12;
      const right=!small&&visible(hud)?box.right-hud!.getBoundingClientRect().left+16:
        !small&&visible(corridor)?box.right-corridor!.getBoundingClientRect().left+16:12;
      const captionHeight=Math.max(small?38:48,caption?.getBoundingClientRect().height??0);
      const scene=flightSceneRect(box.width,box.height,{left,right,top:Math.max(top,primaryBottom,attitudeBottom)+10,bottom:box.height-bottom+captionHeight+12});
      const projection=[scene.x,scene.y,scene.width,scene.height].join(',');
      if(root.dataset.flightScene!==projection){
        root.dataset.flightScene=projection;
        // Invalidate the static canvas too when a paused caption or font resize changes its safe view.
        window.dispatchEvent(new Event('stranded-art-ready'));
      }
      root.style.setProperty('--flight-scene-top',`${scene.y}px`);
      root.style.setProperty('--flight-scene-left',`${scene.x}px`);
      root.style.setProperty('--flight-caption-top',`${bottom-captionHeight-6}px`);
      root.style.setProperty('--flight-controls-height',`${box.height-bottom}px`);
    };
    const observer=new ResizeObserver(layout);
    const captionAccess=()=>{if(caption)caption.tabIndex=caption.querySelector('.feedback-card,.speech-player')?0:-1;};
    const feedbackObserver=caption?new MutationObserver(captionAccess):null;
    if(caption)feedbackObserver?.observe(caption,{childList:true,subtree:true});
    captionAccess();
    [root,toolbar,instructions,controls,primary,attitude,hud,corridor,caption].forEach(el=>{if(el)observer.observe(el);});
    layout();return()=>{observer.disconnect();feedbackObserver?.disconnect();};
  },[mode]);
  return deck;
}
