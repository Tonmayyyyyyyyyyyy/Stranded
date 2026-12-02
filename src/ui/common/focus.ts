/** Reveal a destination and move keyboard focus there, not just the viewport. */
export function focusAndReveal(element:Element|null) {
  if(!(element instanceof HTMLElement))return;
  if(!element.matches('button,input,select,textarea,a[href],[tabindex]'))element.tabIndex=-1;
  element.focus({preventScroll:true});element.scrollIntoView({block:'nearest'});
}
