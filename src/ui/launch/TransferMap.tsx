import { useMemo } from 'react';
import { planetPos } from '../../engine/ephemeris';
import { heading, rotatePlanar } from '../../engine/cruiseNavigation';
import type { CruiseBurn } from '../../engine/launch';
import { mulberry32 } from '../../engine/rng';
import type { StarSystem } from '../../engine/types';
import { norm, type Vec3 } from '../../engine/vec';
import type { Outcome } from '../../game/store';
import { transferMap } from '../../game/transferMap';
import { CanvasView } from '../common/CanvasView';

export function TransferMap({ outcome, sys, at, flown = false, fullscreen = false, preview }: {
  outcome: Outcome; sys: StarSystem; at: number; flown?: boolean; fullscreen?: boolean; preview?: CruiseBurn;
}) {
  const data = useMemo(() => transferMap(outcome, sys, preview), [outcome, sys, preview]);
  const actual = useMemo(() => {
    if (!flown) return [];
    const t = outcome.navigation?.coast.at ?? outcome.plan.departTime;
    const angle = heading(planetPos(sys.home, t));
    return (outcome.result.path ?? []).filter(p => p?.every(Number.isFinite)).map(p => rotatePlanar(p, -angle));
  }, [outcome, sys, flown]);
  return <CanvasView className={fullscreen ? 'fill-canvas' : 'transfer-map'} role="img"
    aria-label={flown ? 'Transfer comparison with worksheet courses and the flown path' : 'Estimated transfer map based on the worksheet and available optical evidence'}
    draw={({ ctx, w, h, dpr }) => {
      ctx.fillStyle = '#080e19'; ctx.fillRect(0, 0, w, h);
      const rnd = mulberry32(622);
      for (let i = 0; i < 90; i++) { const x = rnd(), y = rnd(); ctx.fillStyle = `rgba(215,233,255,${0.13 + rnd() * .45})`; ctx.fillRect(x * w, y * h, dpr, dpr); }
      const paths = [...data.orbits.map(o => o.path), data.planned, data.revised, actual];
      const extent = Math.max(1, ...paths.flat().filter(p => p.every(Number.isFinite)).map(norm));
      const scale = Math.min(w, h) * .42 / extent;
      const x = (p: Vec3) => w / 2 + p[0] * scale;
      const y = (p: Vec3) => h / 2 - p[1] * scale;
      function draw(points: Vec3[], color: string, dash: number[], width: number) {
        const good = points.filter(p => p.every(Number.isFinite));
        if (!good.length) return;
        ctx.strokeStyle = color; ctx.lineWidth = width * dpr; ctx.setLineDash(dash.map(v => v * dpr));
        ctx.beginPath();
        good.forEach((p, i) => i ? ctx.lineTo(x(p), y(p)) : ctx.moveTo(x(p), y(p)));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      function dot(p: Vec3, color: string, radius: number) {
        if (!p.every(Number.isFinite)) return;
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x(p), y(p), radius * dpr, 0, 2 * Math.PI); ctx.fill();
      }
      data.orbits.forEach(orbit => { draw(orbit.path, orbit.color + '55', [], 1); dot(orbit.at(at), orbit.color, 3); });
      dot([0, 0, 0], '#fff3bc', 4);
      draw(data.planned, '#bc9ef2', [6, 4], 1.6);
      draw(data.revised, '#79c4ff', [2, 3], 2);
      draw(actual, '#ffc46b', [], 2);
      if (data.fix) dot(data.fix, '#c7e8ff', 2.5);
      if (!flown && data.shipAt) {
        const cursor = data.shipAt(Math.min(at, outcome.plan.departTime + outcome.plan.tof));
        if (cursor.every(Number.isFinite)) {
          const xo = x(cursor), yo = y(cursor);
          const halo = ctx.createRadialGradient(xo, yo, 0, xo, yo, 15 * dpr);
          halo.addColorStop(0, 'rgba(167,221,255,.69)');
          halo.addColorStop(1, 'rgba(167,221,255,0)');
          ctx.fillStyle = halo;
          ctx.fillRect(xo - 15 * dpr, yo - 15 * dpr, 30 * dpr, 30 * dpr);
          dot(cursor, '#ecf8ff', 3);
        }
      }
    }} />;
}

export function TransferKey({ outcome, flown = false, preview = false }: { outcome: Outcome; flown?: boolean; preview?: boolean }) {
  return <div className="cruise-key">
    <span className="cruise-prior">Dashed · {outcome.plan.flyby ? 'two planned legs' : 'worksheet course'}</span>
    {(preview || !!outcome.navigation?.observations.length || outcome.navigation?.burn) && <span className="cruise-target">Dotted · {preview ? 'forecast after proposed burn' : 'revised estimate'}</span>}
    {flown ? <span className="cruise-fit-key">Solid · flown path</span> : <span className="muted">Bright dot · ship estimate</span>}
  </div>;
}
