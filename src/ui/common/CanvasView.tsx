import { canvasDpr } from '../../game/accessibility';
import { isPresentationPaused, isPresentationPausedExcept, presentationNow } from '../../game/presentationPause';
import { registerPhotoScene } from '../../game/photoScenes';
import { clock } from '../../game/clock';
import { createContext, useContext, useEffect, useRef } from 'react';
import { activeDialog } from './dialogFocus';

/** Lesson activities have their own clock; the expedition stays paused. */
export const LessonCanvasContext = createContext<object | null>(null);

export interface DrawArgs {
  ctx: CanvasRenderingContext2D;
  w: number; // device pixels
  h: number;
  dpr: number;
  now: number; // presentation or private lesson time; excludes settings pauses
  dt: number; // seconds since last frame
  canvas: HTMLCanvasElement;
  photograph?: boolean;
}

interface Props {
  draw: (a: DrawArgs) => void;
  /** Keep an alpha channel so a layer underneath shows through. */
  transparent?: boolean;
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
  /** Only for pure views: a draw callback may otherwise advance an experiment. */
  cullWhenOffscreen?: boolean;
  whilePaused?: boolean;
  photoSource?: string;
  photoLocation?: string;
  photoConditions?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLCanvasElement>) => void;
}

/** Device-pixel-ratio aware canvas that redraws every animation frame. */
export function CanvasView({ draw, transparent = false, className = 'fill-canvas', maxFps = 60, cullWhenOffscreen = false, whilePaused = false, photoSource, photoLocation = 'Current observing site', photoConditions = 'Visible conditions at exposure', ...rest }: Props) {
  const lessonActivity = useContext(LessonCanvasContext);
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
    const ctx = canvas.getContext('2d', { alpha: !!transparent })!;
    let raf = 0;
    let last = lessonActivity ? 0 : presentationNow();
    let lastWall = performance.now();
    let lessonTime = 0;
    let ownedDialog = false;
    let drawn = 0;
    let artDirty = false;
    let inView = true;
    // Visibility is not a pause. Some draw callbacks integrate experiments or
    // flight, so only explicitly pure views may skip offscreen work. A private
    // lesson clock must keep advancing while its controls scroll the field away.
    const visibility = !cullWhenOffscreen || lessonActivity || typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      inView = entries.some(entry => entry.isIntersecting);
      if (inView) artDirty = true;
    });
    visibility?.observe(canvas);
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { artDirty = true; });
    resize?.observe(canvas);
    const refreshArt = () => { artDirty = true; };
    window.addEventListener('stranded-art-ready', refreshArt);
    const loop = (wallNow: number) => {
      raf = requestAnimationFrame(loop);
      const lessonDialog = lessonActivity ? canvas.closest('[aria-modal="true"]') : null;
      const ownsDialog = !!lessonDialog && activeDialog() === lessonDialog
        && !isPresentationPausedExcept(lessonActivity!);
      // A nested Access/settings dialog also releases held flight controls.
      if (lessonActivity && ownedDialog && !ownsDialog) window.dispatchEvent(new Event('stranded-pause'));
      ownedDialog = ownsDialog;
      if (lessonActivity && ownsDialog && !document.hidden) lessonTime += Math.max(0, wallNow - lastWall);
      lastWall = wallNow;
      const now = lessonActivity ? lessonTime : presentationNow();
      const frozen = lessonActivity ? !ownsDialog : isPresentationPaused() && !whilePaused;
      // A scene mounted under a reading dialog still needs its first static paint.
      if (document.hidden || !inView || (frozen && lastDraw.current && !artDirty)) { last = now; return; }
      if (wallNow - drawn < 1000 / maxFps - 1) return;
      drawn = wallNow;
      artDirty = false;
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
    return () => { cancelAnimationFrame(raf); visibility?.disconnect(); resize?.disconnect(); window.removeEventListener('stranded-art-ready', refreshArt); };
  }, [maxFps, cullWhenOffscreen, whilePaused, lessonActivity]);

  return <canvas data-photo-source={photoSource} ref={ref} className={className} {...rest} />;
}

/** Pointer position in canvas device pixels. */
export function canvasPoint(e: { clientX: number; clientY: number; currentTarget: Element }) {
  const r = e.currentTarget.getBoundingClientRect();
  const canvas = e.currentTarget as HTMLCanvasElement;
  return { x: (e.clientX - r.left) * canvas.width / Math.max(1, r.width), y: (e.clientY - r.top) * canvas.height / Math.max(1, r.height) };
}
