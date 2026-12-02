import { useLayoutEffect, useRef } from 'react';

/** Measure the wrapped toolbar, instructions and controls before placing live readouts. */
export function useFlightDeckLayout(mode: unknown) {
  const deck = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = deck.current;
    if (!root) return;
    const toolbar=root.querySelector<HTMLElement>('.flight-toolbar'), instructions=root.querySelector<HTMLElement>('.prologue-echo');
    const controls=root.querySelector<HTMLElement>('.prologue-controls'), skip=root.querySelector<HTMLElement>('.prologue-skip');
    const layout=()=>{
      const box=root.getBoundingClientRect(), instructionTop=(toolbar?.getBoundingClientRect().bottom??box.top+66)-box.top+12;
      const compact=box.height<=520&&box.width>=600;
      const top=compact?instructionTop:instructionTop+(instructions?.getBoundingClientRect().height??0)+12;
      const bottom=Math.min(controls?.getBoundingClientRect().top??box.bottom-100,skip?.getBoundingClientRect().top??box.bottom)-box.top;
      root.style.setProperty('--landing-instructions-top',`${instructionTop}px`);
      root.style.setProperty('--landing-readouts-top',`${top}px`);
      root.style.setProperty('--landing-readouts-height',`${Math.max(80,bottom-top-12)}px`);
    };
    const observer=new ResizeObserver(layout);
    [root,toolbar,instructions,controls,skip].forEach(el=>{if(el)observer.observe(el);});
    layout();return()=>observer.disconnect();
  },[mode]);
  return deck;
}
