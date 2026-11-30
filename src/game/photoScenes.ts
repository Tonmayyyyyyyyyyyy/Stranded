export interface PhotoFrame { canvas: HTMLCanvasElement; source: string; at: number; location: string; conditions: string }
const scenes = new Map<HTMLCanvasElement, () => PhotoFrame>();
export function registerPhotoScene(canvas: HTMLCanvasElement, capture: () => PhotoFrame) { scenes.set(canvas, capture); return () => { scenes.delete(canvas); }; }
export function capturePhotoScene(): PhotoFrame | null {
  const available = [...scenes].filter(([canvas]) => canvas.isConnected && canvas.getClientRects().length);
  const candidate = available.sort((a, b) => b[0].width * b[0].height - a[0].width * a[0].height)[0];
  return candidate ? candidate[1]() : null;
}
