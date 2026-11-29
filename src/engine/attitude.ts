export type AttitudeHold = 'off' | 'kill-rotation' | 'level' | 'retrograde';
export type RetrogradeIssue = 'low-speed' | 'out-of-range';

export const DESCENT_TILT_LIMIT = Math.PI * 0.6;
export const MIN_RETROGRADE_SPEED = 5; // m/s relative to the ground
export const DEORBIT_RETROGRADE = -Math.PI / 2;

export function angleDifference(target: number, angle: number) {
  const error = target - angle;
  return Math.atan2(Math.sin(error), Math.cos(error));
}

/** The powered-descent nose points up at zero tilt and to the right at positive tilt. */
export function descentRetrograde(vx: number, vy: number): { angle: number; issue: null } | { angle: null; issue: RetrogradeIssue } {
  if (Math.hypot(vx, vy) < MIN_RETROGRADE_SPEED) return { angle: null, issue: 'low-speed' };
  const angle = Math.atan2(-vx, -vy);
  return Math.abs(angle) <= DESCENT_TILT_LIMIT ? { angle, issue: null } : { angle: null, issue: 'out-of-range' };
}

/** A normalized RCS command. A null angle target damps rotation alone. */
export function attitudeHoldTurn(hold: AttitudeHold, angle: number, spin: number, maxAcceleration: number, retrograde: number | null) {
  if (hold === 'off') return 0;
  const target = hold === 'level' ? 0 : hold === 'retrograde' ? retrograde : null;
  const error = target === null ? 0 : angleDifference(target, angle);
  return Math.max(-1, Math.min(1, (2.2 * error - 2.4 * spin) / maxAcceleration));
}
