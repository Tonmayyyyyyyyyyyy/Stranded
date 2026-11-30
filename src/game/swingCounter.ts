/** Counts winding of the observed position/velocity trace; no gravity or period answer. */
export interface CycleCounter { last: number | null; angle: number; cycles: number }
export const cycleCounter = (): CycleCounter => ({ last: null, angle: 0, cycles: 0 });
export function observeCycle(c: CycleCounter, displacement: number, velocity: number) {
  if (!Number.isFinite(displacement + velocity) || Math.hypot(displacement, velocity) < 1e-7) return;
  const phase = Math.atan2(-velocity, displacement);
  if (c.last !== null) {
    const d = Math.atan2(Math.sin(phase - c.last), Math.cos(phase - c.last));
    c.angle += d;
    c.cycles = Math.max(0, Math.floor((c.angle + 1e-7) / (Math.PI * 2)));
  }
  c.last = phase;
}
