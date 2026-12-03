// Pauses framing/settings without advancing independent instrument clocks.
let holds = 0;
let began = 0;
let suspended = 0;
const owners = new Map<object | undefined, number>();
export const isPresentationPaused = () => holds > 0;
/** An activity may ignore its own hold, but never settings/save/conflict holds. */
export const isPresentationPausedExcept = (owner: object) => holds > (owners.get(owner) ?? 0);
export const presentationNow = () => (holds ? began : performance.now()) - suspended;
export function holdPresentation(owner?: object) {
  owners.set(owner, (owners.get(owner) ?? 0) + 1);
  if (holds++ === 0) {
    began = performance.now();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('stranded-pause'));
  }
  let released = false;
  return () => { if (!released) {
    released = true;
    const remaining = (owners.get(owner) ?? 1) - 1;
    if (remaining) owners.set(owner, remaining); else owners.delete(owner);
    if (--holds === 0) suspended += performance.now() - began;
  } };
}
