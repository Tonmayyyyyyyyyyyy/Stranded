import './scienceVisual.css';
import { CHART_PALETTE, presentation } from '../../game/accessibility';
import { useRef, useState } from 'react';
import { CanvasView, canvasPoint } from './CanvasView';

export interface Pt {
  x: number;
  y: number;
}

export interface Series {
  pts: Pt[];
  label?: string;
  color: string;
  kind: 'dots' | 'line';
  meaning?: 'observations' | 'model' | 'forecast' | 'guide';
  faded?: (p: Pt) => boolean;
}

export interface Marker {
  x: number;
  color: string;
  label?: string;
}

/** Meaning remains legible without colour. Multiple candidates also differ. */
function linePattern(line: Series, index: number) {
  if (line.meaning === 'forecast') return index % 2 ? [2, 3] : [8, 3, 2, 3];
  if (line.meaning === 'model') return index % 2 ? [7, 4] : [12, 4];
  if (line.meaning === 'observations') return [];
  return index % 3 === 0 ? [] : index % 3 === 1 ? [7, 4] : [2, 3];
}
const patternName = (line: Series, index: number) => {
  const pattern = linePattern(line, index);
  return !pattern.length ? 'solid' : pattern.length > 2 ? 'dash-dot' : pattern[0] === 2 ? 'dotted' : 'dashed';
};

interface Props {
  series: Series[];
  ariaLabel?: string;
  markers?: Marker[];
  cursor?: number | null;
  onCursor?: (x: number) => void;
  xLabel: string;
  yLabel: string;
  xFmt?: (x: number) => string;
  /** Convert displayed input units when data coordinates are transformed. */
  xInput?: { toDisplay: (x: number) => number; fromDisplay: (value: number) => number };
  yFmt?: (y: number) => string;
  height?: number | string;
  /** Keep signed errors on an axis with a labelled zero midpoint. */
  symmetricY?: boolean;
  /** Optional selection band (data x). */
  band?: [number, number] | null;
  onBand?: (b: [number, number] | null) => void;
  brushMode?: 'zoom' | 'band';
  doubleTapReset?: boolean;
}

/**
 * Interactive scatter/line chart. Tap to place the cursor; drag to zoom into
 * a range (or select a band). Double-tap resets zoom.
 */
export function Chart({ series, ariaLabel, markers = [], cursor = null, onCursor, xLabel, yLabel, xFmt = (x) => x.toFixed(1), xInput, yFmt = (y) => y.toFixed(2), height = 220, symmetricY = false, band, onBand, brushMode = 'zoom', doubleTapReset = true }: Props) {
  const [zoom, setZoom] = useState<[number, number] | null>(null);
  const drag = useRef<null | { x0: number; x1: number; moved: boolean }>(null);
  const lastTap = useRef(0);
  const geom = useRef({ l: 0, r: 1, xmin: 0, xmax: 1, w: 1 });

  const [page, setPage] = useState(0);
  const [rangeStart, setRangeStart] = useState(''), [rangeEnd, setRangeEnd] = useState('');
  let xmin = Infinity, xmax = -Infinity;
  for (const line of series) for (const p of line.pts) { if (Number.isFinite(p.x)) { xmin = Math.min(xmin, p.x); xmax = Math.max(xmax, p.x); } }
  if (!Number.isFinite(xmin + xmax)) [xmin, xmax] = [0, 1];
  if (xmax - xmin < 1e-9) [xmin, xmax] = [xmin - 1, xmax + 1];
  const fullRange: [number, number] = [xmin, xmax];
  if (zoom) [xmin, xmax] = zoom;
  let ymin = Infinity, ymax = -Infinity;
  for (const line of series) for (const p of line.pts) if (p.x >= xmin && p.x <= xmax && Number.isFinite(p.y)) { ymin = Math.min(ymin, p.y); ymax = Math.max(ymax, p.y); }
  if (!Number.isFinite(ymin + ymax)) [ymin, ymax] = [0, 1];
  const total = series.reduce((n, line) => n + line.pts.length, 0);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(total / 50) - 1));
  let offset = 0;
  const rows: { series: string; point: Pt; index: number }[] = [];
  for (const [j, line] of series.entries()) {
    const start = Math.max(0, currentPage * 50 - offset), end = Math.min(line.pts.length, (currentPage + 1) * 50 - offset);
    for (let i = start; i < end; i++) rows.push({ series: line.label ?? `Series ${j + 1}`, point: line.pts[i], index: offset + i });
    offset += line.pts.length;
  }
  const inputValue = (x: number) => xInput ? xInput.toDisplay(x) : x;
  const dataValue = (x: number) => xInput ? xInput.fromDisplay(x) : x;
  const selectedRange: [number, number] = [rangeStart === '' ? xmin : dataValue(Number(rangeStart)), rangeEnd === '' ? xmax : dataValue(Number(rangeEnd))];
  const validRange = selectedRange.every(Number.isFinite) && selectedRange[1] > selectedRange[0];
  const selectedPoints = series.reduce((n,line)=>n+line.pts.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=selectedRange[0]&&p.x<=selectedRange[1]).length,0);
  if (symmetricY) {
    const extent = Math.max(Math.abs(ymin), Math.abs(ymax), 0.01);
    ymin = -extent;
    ymax = extent;
  }
  const pad = (ymax - ymin) * 0.12 || 1;
  ymin -= pad;
  ymax += pad;

  const toData = (px: number) => {
    const g = geom.current;
    return g.xmin + ((px - g.l) / (g.r - g.l)) * (g.xmax - g.xmin);
  };

  return (
    <div className="accessible-chart"><div className="science-chart-toolbar"><b>{yLabel}</b><span>{brushMode === 'band' && onBand ? 'Drag to select an interval' : onCursor ? 'Tap to place cursor · drag to zoom' : 'Drag to inspect a closer interval'}</span>{band && <span className="science-chart-selection">Selected {xFmt(band[0])}–{xFmt(band[1])} · {xLabel}</span>}</div><div style={{ position: 'relative', height }}>

      <CanvasView maxFps={15} cullWhenOffscreen
        role="img" aria-label={ariaLabel ?? `${yLabel} against ${xLabel}. Series legend and data follow.`}
        className="fill-canvas"
        style={{ borderRadius: 10, border: '1px solid var(--panel-border)' }}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture(e.pointerId);
          const x = toData(canvasPoint(e).x);
          drag.current = { x0: x, x1: x, moved: false };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const x = toData(canvasPoint(e).x);
          drag.current.x1 = x;
          if (Math.abs(x - drag.current.x0) > (xmax - xmin) * 0.02) drag.current.moved = true;
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (!d) return;
          if (d.moved) {
            const r: [number, number] = [Math.min(d.x0, d.x1), Math.max(d.x0, d.x1)];
            if (brushMode === 'band') onBand?.(r);
            else setZoom(r);
          } else {
            const now = performance.now();
            if (doubleTapReset && now - lastTap.current < 300) {
              setZoom(null);
              onBand?.(null);
            } else onCursor?.(d.x0);
            lastTap.current = now;
          }
        }}
        onPointerCancel={() => { drag.current = null; }}
        draw={({ ctx, w, h, dpr }) => {
          // Measure labels at the player's text size before reserving the plot.
          const font = 12 * presentation.textSize * dpr;
          ctx.font = `${font}px JetBrains Mono`;
          const labelWidth = Math.max(...Array.from({length:5},(_,i)=>ctx.measureText(yFmt(ymin+(ymax-ymin)*i/4)).width));
          const l = Math.min(w*.43, Math.max(54*dpr,labelWidth+font*2.4));
          const r = w - 12 * dpr;
          const t = 12 * dpr;
          const b = Math.max(t+35*dpr,h-font*4.1);
          geom.current = { l, r, xmin, xmax, w };
          const X = (x: number) => l + ((x - xmin) / (xmax - xmin)) * (r - l);
          const Y = (y: number) => b - ((y - ymin) / (ymax - ymin)) * (b - t);
          ctx.fillStyle = 'rgba(5,8,16,0.9)';
          ctx.fillRect(0, 0, w, h);
          ctx.font = `${font}px JetBrains Mono`;
          ctx.fillStyle = presentation.highContrast ? '#e4ecf4' : '#b6c4d4';
          ctx.strokeStyle = 'rgba(255,255,255,0.06)';
          ctx.lineWidth = dpr;
          ctx.textAlign = 'right';
          for (let i = 0; i <= 4; i++) {
            const y = ymin + ((ymax - ymin) * i) / 4;
            ctx.beginPath();
            ctx.moveTo(l, Y(y));
            ctx.lineTo(r, Y(y));
            ctx.stroke();
            ctx.fillText(yFmt(y), l - 6 * dpr, Y(y) + font * .32);
          }
          ctx.textAlign = 'center';
          const widestX = Math.max(ctx.measureText(xFmt(xmin)).width,ctx.measureText(xFmt(xmax)).width,font*3);
          const ticks = Math.max(1,Math.min(5,Math.floor((r-l)/(widestX+14*dpr))));
          for (let i = 0; i <= ticks; i++) {
            const x = xmin + ((xmax - xmin) * i) / ticks;
            ctx.textAlign=i===0?'left':i===ticks?'right':'center';
            ctx.fillText(xFmt(x), X(x), b + font * 1.4);
          }
          ctx.textAlign = 'center';
          const words=xLabel.split(' '), lines:string[]=[''];
          for(const word of words){const i=lines.length-1,next=lines[i] ? `${lines[i]} ${word}`:word;if(ctx.measureText(next).width>r-l&&lines[i])lines.push(word);else lines[i]=next;}
          lines.slice(0,2).forEach((line,i)=>ctx.fillText(line,(l+r)/2,b+font*(2.65+i)));
          ctx.save();
          ctx.translate(font, (t + b) / 2);
          ctx.rotate(-Math.PI / 2);
          if(ctx.measureText(yLabel).width<=b-t)ctx.fillText(yLabel,0,0);
          ctx.restore();

          if (band) {
            ctx.fillStyle = 'rgba(108,196,255,0.10)';
            ctx.fillRect(X(band[0]), t, X(band[1]) - X(band[0]), b - t);
          }
          if (drag.current?.moved) {
            ctx.fillStyle = 'rgba(255,196,107,0.12)';
            ctx.fillRect(X(drag.current.x0), t, X(drag.current.x1) - X(drag.current.x0), b - t);
          }
          ctx.save();
          ctx.beginPath();
          ctx.rect(l, t, r - l, b - t);
          ctx.clip();
          for (const [seriesIndex, s] of series.entries()) {
            const color = presentation.palette === 'distinct' ? CHART_PALETTE[seriesIndex % CHART_PALETTE.length] : s.color;
            if (s.kind === 'line') {
              ctx.strokeStyle = color;
              ctx.setLineDash(linePattern(s, seriesIndex).map(n => n * dpr));
              ctx.lineWidth = 1.5 * dpr;
              ctx.beginPath();
              let connected = false;
              for (const p of s.pts) {
                if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) { connected = false; continue; }
                if (connected) ctx.lineTo(X(p.x), Y(p.y)); else ctx.moveTo(X(p.x), Y(p.y));
                connected = true;
              }
              ctx.stroke();
              ctx.setLineDash([]);
            } else {
              for (const p of s.pts) {
                if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
                const excluded = !!s.faded?.(p);
                ctx.fillStyle = excluded ? '#8e9bad' : color;
                ctx.strokeStyle = '#8e9bad';
                ctx.beginPath();
                const r = 3 * dpr, x = X(p.x), y = Y(p.y);
                if (excluded) { ctx.moveTo(x-r,y-r);ctx.lineTo(x+r,y+r);ctx.moveTo(x+r,y-r);ctx.lineTo(x-r,y+r);ctx.stroke();continue; }
                if (seriesIndex % 3 === 0) ctx.arc(x, y, r, 0, Math.PI * 2);
                else if (seriesIndex % 3 === 1) ctx.rect(x - r, y - r, r * 2, r * 2);
                else { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.closePath(); }
                ctx.fill();
              }
            }
          }
          for (const m of markers) {
            ctx.strokeStyle = m.color;
            ctx.setLineDash([5 * dpr, 4 * dpr]);
            ctx.beginPath();
            ctx.moveTo(X(m.x), t);
            ctx.lineTo(X(m.x), b);
            ctx.stroke();
            ctx.setLineDash([]);
            if (m.label) {
              ctx.fillStyle = m.color;
              ctx.textAlign = 'left';
              ctx.fillText(m.label, X(m.x) + 4 * dpr, t + 12 * dpr);
            }
          }
          if (cursor !== null) {
            ctx.strokeStyle = '#ffc46b';
            ctx.lineWidth = 1.5 * dpr;
            ctx.beginPath();
            ctx.moveTo(X(cursor), t);
            ctx.lineTo(X(cursor), b);
            ctx.stroke();
          }
          ctx.restore();
        }}
      />
      {zoom && (
        <button className="btn small" style={{ position: 'absolute', right: 6, top: 6 }} onClick={() => setZoom(null)}>
          Reset zoom
        </button>
      )}
    </div>
    <div className="chart-legend">{series.map((line, i) => <span key={i}>{i + 1} · {line.label ?? `${line.meaning ?? (line.kind === 'dots' ? 'Points' : 'Line')} ${i + 1}`} · {line.kind === 'line' ? patternName(line,i) : ['circle', 'square', 'triangle'][i % 3]}{line.faded ? ' · excluded ×' : ''}</span>)}</div>
    <details className="chart-data"><summary>Data & keyboard controls</summary>
      <p className="faint">These are the values plotted above, including any labelled model series. No additional true values are calculated here.</p>
      {onCursor && <label className="field">Cursor · {xLabel}<input type="number" aria-label={`Chart cursor ${xLabel}`} step="any" value={inputValue(cursor ?? xmin)} onChange={e => { const value=dataValue(e.target.valueAsNumber); if (Number.isFinite(value)) onCursor(value); }} /></label>}
      <p className="faint">Range and cursor values use the same units as the data table.</p>
      <div className="row cruise-wrap"><label>Range start<input type="number" step="any" aria-label="Chart range start" value={rangeStart} placeholder={String(inputValue(xmin))} onChange={e => setRangeStart(e.target.value)} /></label><label>Range end<input type="number" step="any" aria-label="Chart range end" value={rangeEnd} placeholder={String(inputValue(xmax))} onChange={e => setRangeEnd(e.target.value)} /></label></div>
      <div className="row cruise-wrap"><button className="btn small" disabled={!validRange} onClick={() => setZoom(selectedRange)}>Zoom to range</button>{onBand && <button className="btn small" disabled={!validRange} onClick={() => onBand(selectedRange)}>Select range</button>}<button className="btn small" onClick={() => { setZoom(null); onBand?.(null); setRangeStart(''); setRangeEnd(''); }}>Reset range</button></div>
      {(rangeStart !== '' || rangeEnd !== '') && <p role="status" className="faint">{!validRange?'Enter a finite range with the end after the start.':selectedPoints===0?'This range contains no plotted points.':`${selectedPoints} plotted points in this range.`}</p>}
      <p className="faint">Full {xLabel} range: {xFmt(fullRange[0])} to {xFmt(fullRange[1])}. {markers.map(m => `${m.label ?? 'Marker'} at ${xFmt(m.x)}`).join(' · ')}</p>
      <div className="chart-table"><table className="log"><caption>{ariaLabel ?? `${yLabel} against ${xLabel}`} · plotted values at stored precision</caption><thead><tr><th>Series</th><th>{xLabel}</th><th>{yLabel}</th></tr></thead><tbody>{rows.map(r => <tr key={r.index}><td>{r.series}</td><td>{String(inputValue(r.point.x))}</td><td>{String(r.point.y)}</td></tr>)}</tbody></table></div>
      <div className="row cruise-wrap"><button className="btn small" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous data page</button><span>Page {currentPage + 1} of {Math.max(1, Math.ceil(total / 50))} · {total} points</span><button className="btn small" disabled={(currentPage + 1) * 50 >= total} onClick={() => setPage(currentPage + 1)}>Next data page</button></div>
    </details></div>
  );
}

export function unwrapDeg(vals: number[]) {
  const out: number[] = [];
  let off = 0;
  for (let i = 0; i < vals.length; i++) {
    if (i > 0) {
      const d = vals[i] + off - out[i - 1];
      if (d > 180) off -= 360;
      else if (d < -180) off += 360;
    }
    out.push(vals[i] + off);
  }
  return out;
}
