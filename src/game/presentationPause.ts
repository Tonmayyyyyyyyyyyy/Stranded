// Pauses framing/settings without advancing independent instrument clocks.
let holds = 0;
let began = 0;
let suspended = 0;
export const isPresentationPaused = () => holds > 0;
export const presentationNow = () => (holds ? began : performance.now()) - suspended;
export function holdPresentation() {
  if (holds++ === 0) {
    began = performance.now();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('stranded-pause'));
  }
  let released = false;
  return () => { if (!released) { released = true; if (--holds === 0) suspended += performance.now() - began; } };
}
