import { DEG } from '../engine/constants';

/** Side-view coordinates: +x toward the star's azimuth, +y up. The control
 * describes the normal's elevation, not the panel plane's ground tilt. */
export function solarDiagramGeometry(normalElevation: number, starElevation: number) {
  const normal = { x: Math.cos(normalElevation), y: -Math.sin(normalElevation) };
  const tangent = { x: Math.sin(normalElevation), y: Math.cos(normalElevation) };
  const star = { x: Math.cos(starElevation), y: -Math.sin(starElevation) };
  return { normal, tangent, star, planeRotation: Math.PI / 2 - normalElevation,
    incidence: Math.abs(starElevation - normalElevation),
    intercepted: starElevation <= 0 ? 0 : Math.max(0, Math.cos(starElevation - normalElevation)) };
}

export function solarNormalAtPointer(x: number, y: number, pivotX: number, pivotY: number) {
  return Math.max(0, Math.min(90 * DEG, Math.atan2(pivotY - y, x - pivotX)));
}
