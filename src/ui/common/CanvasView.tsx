import { canvasDpr } from '../../game/accessibility';
import { isPresentationPaused, presentationNow } from '../../game/presentationPause';
import { registerPhotoScene } from '../../game/photoScenes';
import { clock } from '../../game/clock';
import { useEffect, useRef } from 'react';

export interface DrawArgs {
  ctx: CanvasRenderingContext2D;
  w: number; // device pixels
  h: number;
  dpr: number;
  now: number; // presentationNow(): excludes framing/settings pauses
  dt: number; // seconds since last frame
  canvas: HTMLCanvasElement;
  photograph?: boolean;
}

interface Props {
  draw: (a: DrawArgs) => void;
  className?: string;
  onPointerDown?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerUp?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerCancel?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onWheel?: (e: React.WheelEvent<HTMLCanvasElement>) => void;
  style?: React.CSSProperties;
  tabIndex?: number;
  role?: React.AriaRole;
  'aria-label'?: string;
  'aria-disabled'?: boolean;
  maxFps?: number;
  whilePaused?: boolean;
  photoSource?: string;
  photoLocation?: string;
  photoConditions?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLCanvasElement>) => void;
}

/** Device-pixel-ratio aware canvas that redraws every animation frame. */
export function CanvasView({ draw, className = 'fill-canvas', maxFps = 60, whilePaused = false, photoSource, photoLocation = 'Current observing site', photoConditions = 'Visible conditions at exposure', ...rest }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const meta = useRef({ photoSource, photoLocation, photoConditions }); meta.current = { photoSource, photoLocation, photoConditions };
  const lastDraw = useRef<DrawArgs | null>(null);
  useEffect(() => {
    if (!photoSource) return;
    return registerPhotoScene(ref.current!, () => {
      const source = ref.current!, copy = document.createElement('canvas');
      copy.width = source.width; copy.height = source.height;
      const ctx = copy.getContext('2d')!;
      if (lastDraw.current) drawRef.current({ ...lastDraw.current, ctx, canvas: copy, dt: 0, photograph: true });
      else ctx.drawImage(source, 0, 0);
      return { canvas: copy, source: meta.current.photoSource!, location: meta.current.photoLocation, conditions: meta.current.photoConditions, at: clock.t };
    });
  }, [photoSource]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    let raf = 0;
    let last = presentationNow();
    let drawn = 0;
    let artDirty = false;
    const refreshArt = () => { artDirty = true; };
    window.addEventListener('stranded-art-ready', refreshArt);
    const loop = (wallNow: number) => {
      raf = requestAnimationFrame(loop);
      const frozen = isPresentationPaused() && !whilePaused;
      // A scene mounted under a reading dialog still needs its first static paint.
      if (document.hidden || (frozen && lastDraw.current && !artDirty)) { last = presentationNow(); return; }
      if (wallNow - drawn < 1000 / maxFps - 1) return;
      drawn = wallNow;
      artDirty = false;
      const now = presentationNow();
      const dpr = canvasDpr(window.devicePixelRatio || 1);
      const cw = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const ch = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      const dt = frozen ? 0 : Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      lastDraw.current = { ctx, w: cw, h: ch, dpr, now, dt, canvas };
      drawRef.current(lastDraw.current);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('stranded-art-ready', refreshArt); };
  }, [maxFps, whilePaused]);

  return <canvas data-photo-source={photoSource} ref={ref} className={className} {...rest} />;
}

/** Pointer position in canvas device pixels. */
export function canvasPoint(e: { clientX: number; clientY: number; currentTarget: Element }) {
  const r = e.currentTarget.getBoundingClientRect();
  const canvas = e.currentTarget as HTMLCanvasElement;
  return { x: (e.clientX - r.left) * canvas.width / Math.max(1, r.width), y: (e.clientY - r.top) * canvas.height / Math.max(1, r.height) };
}
