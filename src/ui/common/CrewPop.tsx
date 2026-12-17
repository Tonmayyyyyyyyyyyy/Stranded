import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CrewPortrait } from './CrewPortrait';

type Who = Parameters<typeof CrewPortrait>[0]['who'];

/** Distance from the window bottom that keeps a pop-up clear of the nav and of controls at the bottom of the scene. */
export function useAboveControls() {
  const [pos, setPos] = useState<{ bottom: number; left?: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      const h = window.innerHeight, nav = document.querySelector('.nav')?.getBoundingClientRect();
      let edge = nav && nav.height ? nav.top : h, left: number | undefined;
      if (window.innerWidth > 860) {
        const stage = document.querySelector('.tool-stage');
        const box = stage?.getBoundingClientRect();
        if (box && box.width > 0 && document.querySelector('.tool-side')) left = Math.round(box.left + box.width / 2);
        stage?.querySelectorAll<HTMLElement>('.panel, [role="group"], .btn').forEach((el) => {
          if (el.closest('.crew-pop, .echo')) return;
          const r = el.getBoundingClientRect();
          if (r.height > 0 && r.width > 0 && r.bottom > h * 0.55 && r.top > h * 0.35 && r.top < edge) edge = r.top;
        });
      }
      const next = { bottom: Math.round(h - edge + 12), left };
      setPos((p) => (p && p.bottom === next.bottom && p.left === next.left ? p : next));
    };
    measure();
    const timer = window.setInterval(measure, 700);
    window.addEventListener('resize', measure);
    return () => { window.clearInterval(timer); window.removeEventListener('resize', measure); };
  }, []);
  return pos;
}

/** A crew member speaking in a small pop-up at the bottom of the screen: main point first, then the buttons. */
export function CrewPop({ who = 'tomas', name, title, text, actions, onClose, done, alert, onClick }: {
  who?: Who; name: string; title?: string; text: ReactNode; actions?: ReactNode; onClose?: () => void; done?: boolean; alert?: boolean; onClick?: () => void;
}) {
  const pos = useAboveControls();
  return createPortal(<section className={`crew-pop panel${done ? ' done' : ''}${alert ? ' alert' : ''}`} role="status" aria-label={`${name}${title ? `: ${title}` : ''}`}
    style={pos === null ? undefined : { bottom: pos.bottom, left: pos.left ?? '50%', width: pos.left ? 'min(560px, calc(100% - 420px))' : undefined }} onClick={onClick}>
    <CrewPortrait who={who} size={44} />
    <div className="crew-pop-body">
      <div className="crew-pop-name">{name}</div>
      {title && <b className="crew-pop-title">{title}</b>}
      <div className="crew-pop-text">{text}</div>
      {actions && <div className="row cruise-wrap">{actions}</div>}
    </div>
    {onClose && <button className="btn small ghost crew-pop-x" aria-label="Hide" onClick={(e) => { e.stopPropagation(); onClose(); }}>✕</button>}
  </section>, document.body);
}
