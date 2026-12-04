export interface FlightSceneRect { x: number; y: number; width: number; height: number }

/** Camera space excludes controls, captions and primary flight instruments.
 * Inputs and output use the same pixel coordinate system; never changes physics. */
export function flightSceneRect(width: number, height: number, insets: {
  top?: number; bottom?: number; left?: number; right?: number;
}): FlightSceneRect {
  const x = Math.min(width * .45, Math.max(0, insets.left ?? 12));
  const y = Math.min(height * .85, Math.max(0, insets.top ?? 12));
  const right = Math.max(x + 1, width - Math.max(0, insets.right ?? 12));
  const bottom = Math.max(y + 1, height - Math.max(0, insets.bottom ?? 12));
  return { x, y, width: Math.min(width - x, right - x), height: Math.min(height - y, bottom - y) };
}
